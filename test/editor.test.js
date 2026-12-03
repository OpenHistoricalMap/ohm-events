import { test } from "node:test";
import assert from "node:assert/strict";
import { EventsEditor, ValidationError, validateEvent } from "../src/editor.js";
import { fakeFetch, relationsJson, wayJson } from "./helpers.js";

const load = () => EventsEditor.load({ type: "way", id: 5 }, {
  fetch: fakeFetch({
    "GET /api/0.6/way/5.json": [200, wayJson],
    "GET /api/0.6/way/5/relations.json": [200, relationsJson]
  })
});

test("load keeps only event relations sorted by start_date", async () => {
  const ed = await load();
  assert.deepEqual(ed.events.map(e => e.id), [11, 10]);
  assert.deepEqual(ed.eventIds, [10, 11]);
  assert.equal(ed.hasChanges, false);
});

test("load works for node, way and relation", async () => {
  for (const type of ["node", "way", "relation"]) {
    const fetch = fakeFetch({
      [`GET /api/0.6/${type}/1.json`]: [200, { elements: [{ type, id: 1, version: 1, tags: {} }] }],
      [`GET /api/0.6/${type}/1/relations.json`]: [200, { elements: [] }]
    });
    const ed = await EventsEditor.load({ type, id: 1 }, { fetch });
    assert.deepEqual(ed.events, []);
  }
  assert.throws(() => new EventsEditor({ type: "changeset", id: 1 }));
});

test("add creates a relation with the element as location", async () => {
  const ed = await load();
  const id = ed.add({ event: "battle", name: " Siege ", start_date: "1800", wikidata: "" });
  assert.equal(id, -1);
  const [created] = ed.changes().create;
  assert.deepEqual(created.tags, { type: "event", event: "battle", name: "Siege", start_date: "1800" });
  assert.deepEqual(created.members, [{ type: "way", ref: 5, role: "" }]);
  assert.equal(ed.events[0].id, -1);
  assert.equal(ed.defaultComment(), "Add event: Siege");
});

test("add validates the event", async () => {
  const ed = await load();
  assert.throws(() => ed.add({ event: "Big Party", name: "", start_date: "18-1" }), err => {
    assert.ok(err instanceof ValidationError);
    assert.deepEqual(err.errors, { event: "invalid", name: "required", start_date: "invalid_date" });
    return true;
  });
  assert.equal(ed.hasChanges, false);
});

test("validateEvent checks end_date and wikidata", () => {
  const base = { event: "fire", name: "x", start_date: "1900" };
  assert.deepEqual(validateEvent({ ...base, end_date: "1899" }), { end_date: "before_start" });
  assert.deepEqual(validateEvent({ ...base, wikidata: "123" }), { wikidata: "invalid" });
  assert.deepEqual(validateEvent({ ...base, end_date: "1900-05", wikidata: "Q42" }), {});
});

test("update changes tags and keeps version and members", async () => {
  const ed = await load();
  ed.update(10, { end_date: "1871-10-10", name: "Great Chicago fire" });
  const [modified] = ed.changes().modify;
  assert.equal(modified.version, 3);
  assert.equal(modified.tags.end_date, "1871-10-10");
  assert.equal(modified.tags.type, "event");
  assert.deepEqual(modified.members, [{ type: "way", ref: 5, role: "location" }]);
});

test("update with empty value removes the tag, and back to original is no change", async () => {
  const ed = await load();
  ed.update(10, { end_date: "1871-10-10" });
  ed.update(10, { end_date: "" });
  assert.equal(ed.hasChanges, false);
});

test("remove deletes event when element is the only member", async () => {
  const ed = await load();
  assert.equal(ed.remove(10), "deleted");
  assert.deepEqual(ed.changes().delete.map(r => r.id), [10]);
  assert.equal(ed.get(10), undefined);
});

test("remove only unlinks element when other members exist", async () => {
  const ed = await load();
  assert.equal(ed.remove(11), "unlinked");
  const [modified] = ed.changes().modify;
  assert.deepEqual(modified.members, [{ type: "node", ref: 7, role: "memorial" }]);
});

test("remove of a new event drops it", async () => {
  const ed = await load();
  const id = ed.add({ event: "other", name: "x", start_date: "1900" });
  assert.equal(ed.remove(id), "dropped");
  assert.equal(ed.hasChanges, false);
});

test("revert undoes a change", async () => {
  const ed = await load();
  ed.remove(10);
  ed.revert(10);
  assert.equal(ed.hasChanges, false);
  assert.equal(ed.get(10).tags.name, "Great fire");
});

test("toOsmChange builds create, modify and delete blocks", async () => {
  const ed = await load();
  ed.add({ event: "other", name: "A & <B>", start_date: "1900" });
  ed.update(11, { source: "book" });
  ed.remove(10);
  const xml = ed.toOsmChange(99);
  assert.match(xml, /^<osmChange version="0.6" generator="ohm-events">/);
  assert.match(xml, /<create><relation id="-1" changeset="99"><member type="way" ref="5" role=""\/>/);
  assert.match(xml, /<tag k="name" v="A &amp; &lt;B&gt;"\/>/);
  assert.match(xml, /<modify><relation id="11" changeset="99" version="1">.*<tag k="source" v="book"\/>/);
  assert.match(xml, /<delete><relation id="10" changeset="99" version="3"\/><\/delete>/);
  assert.equal(ed.defaultComment(), "Edit events of way 5");
});

test("objectEvents reads start_event and end_event with the object dates", async () => {
  const ed = await load();
  assert.deepEqual(ed.objectEvents, [
    { kind: "start", date: "1832", text: "Construction finished", wikidata: undefined },
    { kind: "end", date: "1945-03-10", text: "Destroyed during RAF bombing", wikidata: undefined }
  ]);
  assert.deepEqual(ed.timeline.map(i => i.source === "object" ? i.kind : i.relation.id), [11, "start", 10, "end"]);
});

test("add accepts any lowercase event value and a custom role", async () => {
  const ed = await load();
  const id = ed.add({ event: "sack", name: "Sack", start_date: "1258" }, { role: "location" });
  assert.equal(ed.get(id).members[0].role, "location");
});

test("endsObject sets end_date and end_event on the object", async () => {
  const ed = await load();
  ed.add({ event: "flood", name: "Great flood", start_date: "1900-06-01", wikidata: "Q42" }, { endsObject: true });
  const [object] = ed.changes().modify;
  assert.equal(object.type, "way");
  assert.equal(object.tags.end_date, "1945-03-10"); // the object already had an end_date
  assert.equal(object.tags.end_event, "Great flood");
  assert.equal(object.tags["end_event:wikidata"], "Q42");
  const xml = ed.toOsmChange(7);
  assert.match(xml, /<modify><way id="5" changeset="7" version="4"><nd ref="1"\/><nd ref="2"\/><nd ref="3"\/>.*<tag k="end_event" v="Great flood"\/>/);
  assert.equal(ed.defaultComment(), "Add event: Great flood");
});

test("startsObject uses the event start_date and revertAll undoes everything", async () => {
  const ed = await load();
  ed.add({ event: "founding", name: "Founded", start_date: "1830" }, { startsObject: true });
  assert.equal(ed.object.tags.start_date, "1832"); // the object already had a start_date
  assert.equal(ed.object.tags.start_event, "Founded");
  ed.revertAll();
  assert.equal(ed.hasChanges, false);
  assert.equal(ed.object.tags.start_date, "1832");
});

test("node osmChange keeps lat and lon", async () => {
  const fetch = fakeFetch({
    "GET /api/0.6/node/9.json": [200, { elements: [{ type: "node", id: 9, version: 2, lat: 1.5, lon: -2.25, tags: {} }] }],
    "GET /api/0.6/node/9/relations.json": [200, { elements: [] }]
  });
  const ed = await EventsEditor.load({ type: "node", id: 9 }, { fetch });
  ed.add({ event: "fire", name: "Fire", start_date: "1900" }, { endsObject: true });
  assert.match(ed.toOsmChange(1), /<node id="9" changeset="1" version="2" lat="1.5" lon="-2.25">/);
});

test("objectEvents shows object dates without start_event or end_event", async () => {
  const fetch = fakeFetch({
    "GET /api/0.6/way/8.json": [200, { elements: [{ type: "way", id: 8, version: 1, nodes: [], tags: { start_date: "1900", end_date: "1950" } }] }],
    "GET /api/0.6/way/8/relations.json": [200, { elements: [] }]
  });
  const ed = await EventsEditor.load({ type: "way", id: 8 }, { fetch });
  assert.deepEqual(ed.objectEvents.map(e => [e.kind, e.date, e.text]), [["start", "1900", undefined], ["end", "1950", undefined]]);
});

test("startsObject uses the event date when the object has no start_date", async () => {
  const fetch = fakeFetch({
    "GET /api/0.6/way/8.json": [200, { elements: [{ type: "way", id: 8, version: 1, nodes: [], tags: {} }] }],
    "GET /api/0.6/way/8/relations.json": [200, { elements: [] }]
  });
  const ed = await EventsEditor.load({ type: "way", id: 8 }, { fetch });
  ed.add({ event: "founding", name: "Founded", start_date: "1830" }, { startsObject: true });
  assert.equal(ed.object.tags.start_date, "1830");
});

test("join adds the element to an existing event", async () => {
  const ed = await load();
  const other = {
    type: "relation", id: 30, version: 2,
    tags: { type: "event", event: "bombing", name: "Bombing", start_date: "1955-06-16" },
    members: [{ type: "node", ref: 99, role: "" }]
  };
  ed.join(other);
  const [modified] = ed.changes().modify;
  assert.equal(modified.id, 30);
  assert.equal(modified.version, 2);
  assert.deepEqual(modified.members, [{ type: "node", ref: 99, role: "" }, { type: "way", ref: 5, role: "" }]);
  assert.equal(ed.defaultComment(), "Add way 5 to event: Bombing");
  assert.ok(ed.events.some(e => e.id === 30));
  ed.revertAll();
  assert.equal(ed.hasChanges, false);
  assert.ok(!ed.events.some(e => e.id === 30));
});

test("nearbyEvents finds events around a node that it is not part of", async () => {
  const fetch = fakeFetch({
    "GET /api/0.6/node/9.json": [200, { elements: [{ type: "node", id: 9, version: 1, lat: 1, lon: 2, tags: {} }] }],
    "GET /api/0.6/node/9/relations.json": [200, { elements: [] }],
    "GET /api/0.6/map.json?bbox=1.998000,0.998000,2.002000,1.002000": [200, { elements: [
      { type: "relation", id: 40, tags: { type: "event", name: "B", start_date: "1955" }, members: [] },
      { type: "relation", id: 41, tags: { type: "multipolygon" }, members: [] },
      { type: "relation", id: 42, tags: { type: "event", name: "A", start_date: "1810" }, members: [] }
    ] }]
  });
  const ed = await EventsEditor.load({ type: "node", id: 9 }, { fetch });
  assert.deepEqual((await ed.nearbyEvents()).map(r => r.id), [42, 40]);
});
