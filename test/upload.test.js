import { test } from "node:test";
import assert from "node:assert/strict";
import { EventsEditor } from "../src/editor.js";
import { upload, UploadError } from "../src/upload.js";
import { fakeFetch, relationsJson, wayJson } from "./helpers.js";

function setup(uploadStatus = 200) {
  const fetch = fakeFetch({
    "GET /api/0.6/way/5.json": [200, wayJson],
    "GET /api/0.6/way/5/relations.json": [200, relationsJson],
    "PUT /api/0.6/changeset/create": [200, "42"],
    "POST /api/0.6/changeset/42/upload": [uploadStatus, uploadStatus === 200 ? "<diffResult/>" : "Precondition failed"],
    "PUT /api/0.6/changeset/42/close": [200, ""]
  });
  return { fetch, load: () => EventsEditor.load({ type: "way", id: 5 }, { fetch }) };
}

test("upload creates, uploads and closes a changeset", async () => {
  const { fetch, load } = setup();
  const ed = await load();
  ed.add({ event: "fire", name: "Fire", start_date: "1900" });
  const result = await upload(ed, { authorization: "Bearer abc", createdBy: "OHM events panel" });

  assert.deepEqual(result, { changesetId: 42, diffResult: "<diffResult/>" });
  const steps = fetch.calls.map(c => `${c.method} ${c.url}`);
  assert.deepEqual(steps.slice(2), [
    "PUT /api/0.6/changeset/create",
    "POST /api/0.6/changeset/42/upload",
    "PUT /api/0.6/changeset/42/close",
    "GET /api/0.6/way/5.json",
    "GET /api/0.6/way/5/relations.json"
  ]);
  const create = fetch.calls[2];
  assert.equal(create.headers.Authorization, "Bearer abc");
  assert.match(create.body, /<tag k="created_by" v="OHM events panel"\/>/);
  assert.match(create.body, /<tag k="comment" v="Add event: Fire"\/>/);
  assert.match(fetch.calls[3].body, /changeset="42"/);
});

test("upload closes the changeset when the upload fails", async () => {
  const { fetch, load } = setup(412);
  const ed = await load();
  ed.remove(10);
  await assert.rejects(upload(ed), err => err instanceof UploadError && err.status === 412 && err.step === "changeset/upload");
  assert.ok(fetch.calls.some(c => c.url === "/api/0.6/changeset/42/close"));
  assert.equal(ed.hasChanges, true);
});

test("upload does nothing without changes", async () => {
  const { fetch, load } = setup();
  const ed = await load();
  assert.equal(await upload(ed), null);
  assert.equal(fetch.calls.length, 2);
});
