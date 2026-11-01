import { compareDates, isValidDate } from "./dates.js";
import { buildOsmChange } from "./osmchange.js";

// Suggested values for event=*. Other lowercase values are also accepted.
export const EVENT_TYPES = ["founding", "construction", "fire", "flood", "battle", "sack", "destruction", "restoration", "other"];
export const EVENT_FIELDS = ["event", "name", "start_date", "end_date", "description", "wikidata", "source", "source:name", "source:url", "source:date"];
export const ELEMENT_TYPES = ["node", "way", "relation"];

export class ValidationError extends Error {
  constructor(errors) {
    super("Invalid event: " + Object.keys(errors).join(", "));
    this.name = "ValidationError";
    this.errors = errors;
  }
}

// Returns an object { field: errorCode }. Empty object means valid.
export function validateEvent(tags) {
  const errors = {};
  if (!tags.event) errors.event = "required";
  else if (!/^[a-z][a-z0-9_]*$/.test(tags.event)) errors.event = "invalid";
  if (!tags.name?.trim()) errors.name = "required";
  if (!tags.start_date) errors.start_date = "required";
  else if (!isValidDate(tags.start_date)) errors.start_date = "invalid_date";
  if (tags.end_date) {
    if (!isValidDate(tags.end_date)) errors.end_date = "invalid_date";
    else if (!errors.start_date && compareDates(tags.end_date, tags.start_date) < 0) errors.end_date = "before_start";
  }
  if (tags.wikidata && !/^Q[1-9]\d*$/.test(tags.wikidata)) errors.wikidata = "invalid";
  return errors;
}

const clone = value => JSON.parse(JSON.stringify(value));
const OBJECT = "object";

export class EventsEditor {
  // element: { type: "node"|"way"|"relation", id: number }
  // data.object: the element itself as returned by the API (optional)
  // data.relations: relations that contain the element
  constructor(element, data = {}, options = {}) {
    if (!ELEMENT_TYPES.includes(element?.type)) throw new Error(`Unknown element type: ${element?.type}`);
    this.element = { type: element.type, id: Number(element.id) };
    this.apiUrl = options.apiUrl ?? "/api/0.6";
    this.fetch = options.fetch ?? globalThis.fetch?.bind(globalThis);
    this._nextId = -1;
    this._entries = new Map();
    this._object = data.object
      ? { original: clone(data.object), current: clone(data.object), status: "unchanged" }
      : null;
    for (const r of data.relations ?? []) {
      if (r.type === "relation" && r.tags?.type === "event") {
        this._entries.set(r.id, { original: clone(r), current: clone(r), status: "unchanged" });
      }
    }
  }

  static async load(element, options = {}) {
    const editor = new EventsEditor(element, {}, options);
    await editor.reload();
    return editor;
  }

  // Fetch the element and its events again and drop local changes
  async reload() {
    const { type, id } = this.element;
    const get = async path => {
      const response = await this.fetch(`${this.apiUrl}/${path}`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Failed to load ${path}: HTTP ${response.status}`);
      return response.json();
    };
    const [objectData, relationsData] = await Promise.all([get(`${type}/${id}.json`), get(`${type}/${id}/relations.json`)]);
    const fresh = new EventsEditor(this.element, {
      object: objectData.elements?.[0],
      relations: relationsData.elements
    }, this);
    this._entries = fresh._entries;
    this._object = fresh._object;
    this._nextId = -1;
    return this;
  }

  get object() {
    return this._object?.current;
  }

  // Event relations in their current (edited) state, sorted by start_date
  get events() {
    return [...this._entries.values()]
      .filter(e => e.status !== "deleted")
      .map(e => e.current)
      .sort((a, b) => compareDates(a.tags.start_date, b.tags.start_date) || a.id - b.id);
  }

  // start_event / end_event of the object. Each one explains the
  // object's own start_date / end_date.
  get objectEvents() {
    const tags = this.object?.tags ?? {};
    const items = [];
    for (const kind of ["start", "end"]) {
      // Show the start and end of the object even without start_event / end_event
      if (!tags[`${kind}_date`] && !tags[`${kind}_event`]) continue;
      items.push({
        kind,
        date: tags[`${kind}_date`],
        text: tags[`${kind}_event`],
        wikidata: tags[`${kind}_event:wikidata`]
      });
    }
    return items;
  }

  // Object events and event relations in one list, sorted by date
  get timeline() {
    const items = [
      ...this.objectEvents.map(e => ({ source: "object", date: e.date, ...e })),
      ...this.events.map(r => ({ source: "relation", date: r.tags.start_date, relation: r }))
    ];
    return items.sort((a, b) => compareDates(a.date, b.date));
  }

  get(id) {
    const entry = this._entries.get(Number(id));
    return entry && entry.status !== "deleted" ? entry.current : undefined;
  }

  // Ids of relations that are events (useful to hide them from other lists)
  get eventIds() {
    return [...this._entries.keys()].filter(id => id > 0);
  }

  get hasChanges() {
    return this._object?.status === "modified" ||
      [...this._entries.values()].some(e => e.status !== "unchanged");
  }

  // options.role: member role of the element ("" by default)
  // options.startsObject / options.endsObject: also set the object's
  // start_date+start_event or end_date+end_event from this event
  add(tags, options = {}) {
    const clean = this._cleanTags(tags);
    this._assertValid(clean);
    const id = this._nextId--;
    const relation = {
      type: "relation",
      id,
      tags: { type: "event", ...clean },
      members: [{ type: this.element.type, ref: this.element.id, role: options.role ?? "" }]
    };
    this._entries.set(id, { original: null, current: relation, status: "created" });
    // Keep the date the object already has, only add the reason (start_event / end_event)
    const objectTags = this._object?.current.tags ?? {};
    if (options.startsObject) {
      this.setObjectEvent("start", objectTags.start_date ?? clean.start_date, clean.name, clean.wikidata);
    }
    if (options.endsObject) {
      this.setObjectEvent("end", objectTags.end_date ?? clean.end_date ?? clean.start_date, clean.name, clean.wikidata);
    }
    return id;
  }

  // Set start_date+start_event (kind "start") or end_date+end_event
  // (kind "end") on the object itself
  setObjectEvent(kind, date, text, wikidata) {
    if (!this._object) throw new Error("Object not loaded");
    if (!["start", "end"].includes(kind)) throw new Error(`Unknown kind: ${kind}`);
    if (!isValidDate(date)) throw new ValidationError({ [`${kind}_date`]: "invalid_date" });
    const tags = { ...this._object.current.tags, [`${kind}_date`]: date, [`${kind}_event`]: text };
    if (wikidata) tags[`${kind}_event:wikidata`] = wikidata;
    else delete tags[`${kind}_event:wikidata`];
    this._object.current = { ...this._object.current, tags };
    this._object.status = "modified";
    this._resetIfSame(this._object);
  }

  // Change event tags. Empty strings, null or undefined remove a tag.
  // Tags not listed in `tags` are kept.
  update(id, tags) {
    const entry = this._entry(id);
    const next = { ...entry.current.tags };
    for (const [k, v] of Object.entries(tags)) {
      if (k === "type") continue;
      if (v === undefined || v === null || String(v).trim() === "") delete next[k];
      else next[k] = String(v).trim();
    }
    this._assertValid(next);
    entry.current = { ...entry.current, tags: next };
    if (entry.status === "unchanged") entry.status = "modified";
    this._resetIfSame(entry);
    return entry.current;
  }

  // Remove the element from an event. If no other member is left the
  // event relation is deleted, otherwise only the membership is removed.
  remove(id) {
    const entry = this._entry(id);
    if (entry.status === "created") {
      this._entries.delete(Number(id));
      return "dropped";
    }
    const { type, id: ref } = this.element;
    const others = entry.current.members.filter(m => !(m.type === type && m.ref === ref));
    if (others.length === 0) {
      entry.status = "deleted";
      return "deleted";
    }
    entry.current = { ...entry.current, members: others };
    entry.status = "modified";
    return "unlinked";
  }

  // Undo local changes of one event, or of the object with "object"
  revert(id) {
    if (id === OBJECT) {
      if (this._object) Object.assign(this._object, { current: clone(this._object.original), status: "unchanged" });
      return;
    }
    const entry = this._entries.get(Number(id));
    if (!entry) return;
    if (entry.status === "created") this._entries.delete(Number(id));
    else {
      entry.current = clone(entry.original);
      entry.status = "unchanged";
    }
  }

  revertAll() {
    for (const id of [...this._entries.keys()]) this.revert(id);
    this.revert(OBJECT);
  }

  changes() {
    const result = { create: [], modify: [], delete: [] };
    for (const e of this._entries.values()) {
      if (e.status === "created") result.create.push(e.current);
      else if (e.status === "modified") result.modify.push(e.current);
      else if (e.status === "deleted") result.delete.push(e.original);
    }
    if (this._object?.status === "modified") result.modify.unshift(this._object.current);
    return result;
  }

  toOsmChange(changesetId, generator) {
    return buildOsmChange(this.changes(), changesetId, generator);
  }

  // Short changeset comment that describes the pending changes
  defaultComment() {
    const { create, modify, delete: remove } = this.changes();
    const relations = list => list.filter(r => r.type === "relation" && r.tags?.type === "event");
    const [created, modified, removed] = [relations(create), relations(modify), relations(remove)];
    if (created.length + modified.length + removed.length === 1) {
      if (created.length) return `Add event: ${created[0].tags.name}`;
      if (modified.length) return `Update event: ${modified[0].tags.name}`;
      return `Remove event: ${removed[0].tags.name}`;
    }
    return `Edit events of ${this.element.type} ${this.element.id}`;
  }

  _entry(id) {
    const entry = this._entries.get(Number(id));
    if (!entry || entry.status === "deleted") throw new Error(`Event ${id} not found`);
    return entry;
  }

  _cleanTags(tags) {
    const clean = {};
    for (const [k, v] of Object.entries(tags ?? {})) {
      if (k === "type" || v === undefined || v === null) continue;
      const value = String(v).trim();
      if (value) clean[k] = value;
    }
    return clean;
  }

  _assertValid(tags) {
    const errors = validateEvent(tags);
    if (Object.keys(errors).length) throw new ValidationError(errors);
  }

  _resetIfSame(entry) {
    if (entry.status === "modified" && JSON.stringify(entry.current) === JSON.stringify(entry.original)) {
      entry.status = "unchanged";
    }
  }
}
