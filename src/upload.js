import { buildChangeset } from "./osmchange.js";

export class UploadError extends Error {
  constructor(step, status, message) {
    super(`${step} failed (HTTP ${status}): ${message}`);
    this.name = "UploadError";
    this.step = step;
    this.status = status;
  }
}

// Upload the pending changes of an EventsEditor in one changeset:
// create changeset -> upload osmChange -> close changeset.
// The changeset is always closed, also when the upload fails.
export async function upload(editor, options = {}) {
  if (!editor.hasChanges) return null;

  const apiUrl = options.apiUrl ?? editor.apiUrl;
  const fetchFn = options.fetch ?? editor.fetch;
  const headers = { "Content-Type": "text/xml" };
  if (options.authorization) headers.Authorization = options.authorization;

  const request = async (step, method, path, body) => {
    const response = await fetchFn(`${apiUrl}${path}`, { method, headers, body });
    const text = await response.text();
    if (!response.ok) throw new UploadError(step, response.status, text);
    return text;
  };

  const changesetTags = {
    created_by: options.createdBy ?? "ohm-events",
    comment: options.comment ?? editor.defaultComment(),
    ...(options.changesetTags ?? {})
  };

  const changesetId = (await request("changeset/create", "PUT", "/changeset/create", buildChangeset(changesetTags))).trim();

  let diffResult;
  try {
    diffResult = await request("changeset/upload", "POST", `/changeset/${changesetId}/upload`, editor.toOsmChange(changesetId));
  } finally {
    await request("changeset/close", "PUT", `/changeset/${changesetId}/close`).catch(() => {});
  }

  // The changeset is saved; a failed reload must not look like a failed upload
  if (options.reload !== false) await editor.reload().catch(error => console.warn("ohm-events: reload failed", error));
  return { changesetId: Number(changesetId), diffResult };
}
