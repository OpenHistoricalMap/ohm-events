// src/dates.js
var DATE_RE = /^(-?\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
function parseDate(value) {
  if (typeof value !== "string") return null;
  const match = DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = match[2] ? parseInt(match[2], 10) : null;
  const day = match[3] ? parseInt(match[3], 10) : null;
  if (month !== null && (month < 1 || month > 12)) return null;
  if (day !== null) {
    const lastDay = new Date(Date.UTC(2e3, month, 0)).getUTCDate();
    const maxDay = month === 2 && !isLeapYear(year) ? 28 : lastDay;
    if (day < 1 || day > maxDay) return null;
  }
  return { year, month, day };
}
function isValidDate(value) {
  return parseDate(value) !== null;
}
function compareDates(a, b) {
  const pa = parseDate(a);
  const pb = parseDate(b);
  if (!pa && !pb) return 0;
  if (!pa) return 1;
  if (!pb) return -1;
  return pa.year - pb.year || (pa.month ?? 1) - (pb.month ?? 1) || (pa.day ?? 1) - (pb.day ?? 1);
}
function toFullDate(value) {
  const date = parseDate(value);
  if (!date) return null;
  const sign = date.year < 0 ? "-" : "";
  const year = String(Math.abs(date.year)).padStart(4, "0");
  const month = String(date.month ?? 1).padStart(2, "0");
  const day = String(date.day ?? 1).padStart(2, "0");
  return `${sign}${year}-${month}-${day}`;
}
function isLeapYear(year) {
  return year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
}

// src/osmchange.js
function escapeXml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/\n/g, "&#10;").replace(/\r/g, "&#13;").replace(/\t/g, "&#9;");
}
function tagsXml(tags = {}) {
  return Object.entries(tags).map(([k, v]) => `<tag k="${escapeXml(k)}" v="${escapeXml(v)}"/>`).join("");
}
function elementXml(element, changesetId, withBody = true) {
  const { type } = element;
  const attrs = [`id="${element.id}"`, `changeset="${changesetId}"`];
  if (element.version !== void 0) attrs.push(`version="${element.version}"`);
  if (type === "node" && withBody) attrs.push(`lat="${element.lat}"`, `lon="${element.lon}"`);
  if (!withBody) return `<${type} ${attrs.join(" ")}/>`;
  let body = "";
  if (type === "way") body = (element.nodes ?? []).map((ref) => `<nd ref="${ref}"/>`).join("");
  if (type === "relation") {
    body = (element.members ?? []).map((m) => `<member type="${escapeXml(m.type)}" ref="${m.ref}" role="${escapeXml(m.role ?? "")}"/>`).join("");
  }
  return `<${type} ${attrs.join(" ")}>${body}${tagsXml(element.tags)}</${type}>`;
}
function buildOsmChange({ create = [], modify = [], delete: remove = [] }, changesetId, generator = "ohm-events") {
  let xml = `<osmChange version="0.6" generator="${escapeXml(generator)}">`;
  if (create.length) xml += `<create>${create.map((e) => elementXml(e, changesetId)).join("")}</create>`;
  if (modify.length) xml += `<modify>${modify.map((e) => elementXml(e, changesetId)).join("")}</modify>`;
  if (remove.length) xml += `<delete>${remove.map((e) => elementXml(e, changesetId, false)).join("")}</delete>`;
  return xml + "</osmChange>";
}
function buildChangeset(tags) {
  return `<osm><changeset>${tagsXml(tags)}</changeset></osm>`;
}

// src/editor.js
var EVENT_TYPES = ["founding", "construction", "fire", "flood", "battle", "sack", "destruction", "restoration", "other"];
var EVENT_FIELDS = ["event", "name", "start_date", "end_date", "description", "wikidata", "source"];
var ELEMENT_TYPES = ["node", "way", "relation"];
var ValidationError = class extends Error {
  constructor(errors) {
    super("Invalid event: " + Object.keys(errors).join(", "));
    this.name = "ValidationError";
    this.errors = errors;
  }
};
function validateEvent(tags) {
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
var clone = (value) => JSON.parse(JSON.stringify(value));
var OBJECT = "object";
var EventsEditor = class _EventsEditor {
  // element: { type: "node"|"way"|"relation", id: number }
  // data.object: the element itself as returned by the API (optional)
  // data.relations: relations that contain the element
  constructor(element, data = {}, options = {}) {
    if (!ELEMENT_TYPES.includes(element?.type)) throw new Error(`Unknown element type: ${element?.type}`);
    this.element = { type: element.type, id: Number(element.id) };
    this.apiUrl = options.apiUrl ?? "/api/0.6";
    this.fetch = options.fetch ?? globalThis.fetch?.bind(globalThis);
    this._nextId = -1;
    this._entries = /* @__PURE__ */ new Map();
    this._object = data.object ? { original: clone(data.object), current: clone(data.object), status: "unchanged" } : null;
    for (const r of data.relations ?? []) {
      if (r.type === "relation" && r.tags?.type === "event") {
        this._entries.set(r.id, { original: clone(r), current: clone(r), status: "unchanged" });
      }
    }
  }
  static async load(element, options = {}) {
    const editor = new _EventsEditor(element, {}, options);
    await editor.reload();
    return editor;
  }
  // Fetch the element and its events again and drop local changes
  async reload() {
    const { type, id } = this.element;
    const get = async (path) => {
      const response = await this.fetch(`${this.apiUrl}/${path}`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Failed to load ${path}: HTTP ${response.status}`);
      return response.json();
    };
    const [objectData, relationsData] = await Promise.all([get(`${type}/${id}.json`), get(`${type}/${id}/relations.json`)]);
    const fresh = new _EventsEditor(this.element, {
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
    return [...this._entries.values()].filter((e) => e.status !== "deleted").map((e) => e.current).sort((a, b) => compareDates(a.tags.start_date, b.tags.start_date) || a.id - b.id);
  }
  // start_event / end_event of the object. Each one explains the
  // object's own start_date / end_date.
  get objectEvents() {
    const tags = this.object?.tags ?? {};
    const items = [];
    for (const kind of ["start", "end"]) {
      if (!tags[`${kind}_event`]) continue;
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
      ...this.objectEvents.map((e) => ({ source: "object", date: e.date, ...e })),
      ...this.events.map((r) => ({ source: "relation", date: r.tags.start_date, relation: r }))
    ];
    return items.sort((a, b) => compareDates(a.date, b.date));
  }
  get(id) {
    const entry = this._entries.get(Number(id));
    return entry && entry.status !== "deleted" ? entry.current : void 0;
  }
  // Ids of relations that are events (useful to hide them from other lists)
  get eventIds() {
    return [...this._entries.keys()].filter((id) => id > 0);
  }
  get hasChanges() {
    return this._object?.status === "modified" || [...this._entries.values()].some((e) => e.status !== "unchanged");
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
    if (options.startsObject) this.setObjectEvent("start", clean.start_date, clean.name, clean.wikidata);
    if (options.endsObject) this.setObjectEvent("end", clean.end_date ?? clean.start_date, clean.name, clean.wikidata);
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
      if (v === void 0 || v === null || String(v).trim() === "") delete next[k];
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
    const others = entry.current.members.filter((m) => !(m.type === type && m.ref === ref));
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
    const relations = (list) => list.filter((r) => r.type === "relation" && r.tags?.type === "event");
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
      if (k === "type" || v === void 0 || v === null) continue;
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
};

// src/upload.js
var UploadError = class extends Error {
  constructor(step, status, message) {
    super(`${step} failed (HTTP ${status}): ${message}`);
    this.name = "UploadError";
    this.step = step;
    this.status = status;
  }
};
async function upload(editor, options = {}) {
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
    ...options.changesetTags ?? {}
  };
  const changesetId = (await request("changeset/create", "PUT", "/changeset/create", buildChangeset(changesetTags))).trim();
  let diffResult;
  try {
    diffResult = await request("changeset/upload", "POST", `/changeset/${changesetId}/upload`, editor.toOsmChange(changesetId));
  } finally {
    await request("changeset/close", "PUT", `/changeset/${changesetId}/close`).catch(() => {
    });
  }
  if (options.reload !== false) await editor.reload().catch((error) => console.warn("ohm-events: reload failed", error));
  return { changesetId: Number(changesetId), diffResult };
}

// src/i18n.js
var translations = {
  en: {
    title: "Events",
    no_events: "No events",
    add: "Add event",
    edit: "Edit event",
    save: "Save",
    cancel: "Cancel",
    remove: "Remove event",
    saving: "Saving\u2026",
    go_to_date: "Move the time slider to this date",
    start_of_object: "Start",
    end_of_object: "End",
    replaces: "Replaces: {value}",
    starts_object: "This event started the object (sets its start_date and start_event)",
    ends_object: "This event ended the object (sets its end_date and end_event)",
    fields: {
      event: "Type",
      name: "Name",
      start_date: "Start date",
      end_date: "End date",
      description: "Description",
      wikidata: "Wikidata",
      source: "Source"
    },
    date_hint: "YYYY, YYYY-MM or YYYY-MM-DD",
    errors: {
      required: "This field is required.",
      invalid: "Use lowercase letters, numbers or _ (e.g. fire).",
      invalid_date: "Use YYYY, YYYY-MM or YYYY-MM-DD.",
      before_start: "End date is before the start date.",
      upload: "Could not save the event: {message}"
    },
    types: {
      founding: "Founding",
      construction: "Construction",
      fire: "Fire",
      flood: "Flood",
      sack: "Sack",
      destruction: "Destruction",
      restoration: "Restoration",
      battle: "Battle",
      other: "Other"
    }
  },
  es: {
    title: "Eventos",
    no_events: "Sin eventos",
    add: "Agregar evento",
    edit: "Editar evento",
    save: "Guardar",
    cancel: "Cancelar",
    remove: "Quitar evento",
    saving: "Guardando\u2026",
    go_to_date: "Mover el control de tiempo a esta fecha",
    start_of_object: "Inicio",
    end_of_object: "Fin",
    replaces: "Reemplaza: {value}",
    starts_object: "Este evento cre\xF3 el objeto (cambia su start_date y start_event)",
    ends_object: "Este evento termin\xF3 el objeto (cambia su end_date y end_event)",
    fields: {
      event: "Tipo",
      name: "Nombre",
      start_date: "Fecha de inicio",
      end_date: "Fecha de fin",
      description: "Descripci\xF3n",
      wikidata: "Wikidata",
      source: "Fuente"
    },
    date_hint: "AAAA, AAAA-MM o AAAA-MM-DD",
    errors: {
      required: "Este campo es obligatorio.",
      invalid: "Usa min\xFAsculas, n\xFAmeros o _ (ej. fire).",
      invalid_date: "Usa AAAA, AAAA-MM o AAAA-MM-DD.",
      before_start: "La fecha de fin es anterior a la de inicio.",
      upload: "No se pudo guardar el evento: {message}"
    },
    types: {
      founding: "Fundaci\xF3n",
      construction: "Construcci\xF3n",
      fire: "Incendio",
      flood: "Inundaci\xF3n",
      sack: "Saqueo",
      destruction: "Destrucci\xF3n",
      restoration: "Restauraci\xF3n",
      battle: "Batalla",
      other: "Otro"
    }
  }
};
function translator(locale) {
  const lang = String(locale ?? "en").toLowerCase().split("-")[0];
  const dict = translations[lang] ?? translations.en;
  return function t(key, vars = {}, fallback = key) {
    const lookup = (d) => key.split(".").reduce((o, k) => o?.[k], d);
    const value = lookup(dict) ?? lookup(translations.en) ?? fallback;
    return value.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
  };
}

// src/ui.js
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === void 0 || v === null || v === false) continue;
    if (k === "text") node.textContent = v;
    else if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const child of [].concat(children)) {
    if (child) node.append(child);
  }
  return node;
}
function mountPanel(container, options) {
  const { editor } = options;
  const t = translator(options.locale ?? globalThis.document?.documentElement.lang);
  const relationUrl = options.relationUrl ?? ((id) => `/relation/${id}`);
  const save = options.uploadFn ?? upload;
  let modal = null;
  const section = el("div", { class: "ohm-events mb-3" });
  container.replaceChildren(section);
  function dateNode(date, endDate, item) {
    const text = endDate ? `${date} \u2013 ${endDate}` : date ?? "?";
    if (!options.onDateClick || !date) return el("span", { class: "ohm-events-date text-nowrap", text });
    return el("a", {
      href: "#",
      class: "ohm-events-date text-nowrap",
      title: t("go_to_date"),
      text,
      onclick: (e) => {
        e.preventDefault();
        options.onDateClick(date, item);
      }
    });
  }
  function renderItem(item) {
    if (item.source === "object") {
      return el("li", { class: "d-flex gap-2 align-items-baseline mb-1", "data-object-event": item.kind }, [
        dateNode(item.date, null, item),
        el("span", { class: "badge text-bg-light border", text: t(`${item.kind}_of_object`) }),
        el("span", { class: "flex-grow-1", text: item.text })
      ]);
    }
    const event = item.relation;
    const { start_date: start, end_date: end, name, event: kind } = event.tags;
    return el("li", { class: "d-flex gap-2 align-items-baseline mb-1", "data-event-id": event.id }, [
      dateNode(start, end, item),
      el("span", { class: "badge text-bg-secondary", text: t(`types.${kind}`, {}, kind) }),
      event.id > 0 ? el("a", { href: relationUrl(event.id), class: "flex-grow-1", text: name ?? `#${event.id}` }) : el("span", { class: "flex-grow-1 fst-italic", text: name }),
      options.canEdit && el("button", {
        type: "button",
        class: "btn btn-sm btn-link p-0 ohm-events-edit",
        title: t("edit"),
        "aria-label": t("edit"),
        onclick: () => openForm(event)
      }, el("i", { class: "bi bi-pencil" }))
    ]);
  }
  function render() {
    const items = editor.timeline.map(renderItem);
    section.replaceChildren(...[
      el("h4", { text: t("title") }),
      items.length ? el("ul", { class: "list-unstyled mb-2" }, items) : el("p", { class: "text-body-secondary mb-2", text: t("no_events") }),
      options.canEdit && el("button", {
        type: "button",
        class: "btn btn-sm btn-outline-primary ohm-events-add",
        onclick: () => openForm(null),
        text: `+ ${t("add")}`
      })
    ].filter(Boolean));
  }
  function field(name, value) {
    const id = `ohm-events-${name}`;
    const attrs = { class: "form-control", id, name };
    let input;
    if (name === "description") input = el("textarea", attrs);
    else if (name === "event") {
      input = el("input", { ...attrs, type: "text", list: `${id}-list`, autocomplete: "off" });
    } else {
      input = el("input", { ...attrs, type: "text", placeholder: name.endsWith("_date") ? t("date_hint") : null });
    }
    input.value = value ?? "";
    return el("div", { class: "mb-2" }, [
      el("label", { class: "form-label", for: id, text: t(`fields.${name}`) }),
      input,
      name === "event" && el(
        "datalist",
        { id: `${id}-list` },
        EVENT_TYPES.map((k) => el("option", { value: k, text: t(`types.${k}`) }))
      ),
      el("div", { class: "invalid-feedback" })
    ]);
  }
  function checkbox(name) {
    const id = `ohm-events-${name}`;
    const kind = name === "starts_object" ? "start" : "end";
    const tags = editor.object?.tags ?? {};
    const current = [tags[`${kind}_date`], tags[`${kind}_event`]].filter(Boolean).join(" \u2014 ");
    return el("div", { class: "form-check" }, [
      el("input", { class: "form-check-input", type: "checkbox", id, name }),
      el("label", { class: "form-check-label", for: id, text: t(name) }),
      current && el("div", { class: "form-text text-warning-emphasis", text: t("replaces", { value: current }) })
    ]);
  }
  function openForm(event) {
    closeModal();
    const tags = event?.tags ?? {};
    const alert = el("div", { class: "alert alert-danger d-none", role: "alert" });
    const form = el("form", { id: "ohm-events-form", novalidate: true }, [
      alert,
      ...EVENT_FIELDS.map((name) => field(name, tags[name])),
      !event && editor.object && el("div", { class: "mt-3" }, [checkbox("starts_object"), checkbox("ends_object")])
    ]);
    const saveButton = el("button", { type: "submit", class: "btn btn-primary", form: "ohm-events-form", text: t("save") });
    const footer = el("div", { class: "modal-footer" }, [
      event && el("button", {
        type: "button",
        class: "btn btn-outline-danger me-auto",
        text: t("remove"),
        onclick: () => submit(() => editor.remove(event.id))
      }),
      el("button", { type: "button", class: "btn btn-secondary", "data-bs-dismiss": "modal", text: t("cancel") }),
      saveButton
    ]);
    const root = el(
      "div",
      { class: "modal fade", tabindex: "-1", "aria-hidden": "true" },
      el(
        "div",
        { class: "modal-dialog" },
        el("div", { class: "modal-content" }, [
          el("div", { class: "modal-header" }, [
            el("h5", { class: "modal-title", text: event ? t("edit") : t("add") }),
            el("button", { type: "button", class: "btn-close", "data-bs-dismiss": "modal", "aria-label": t("cancel") })
          ]),
          el("div", { class: "modal-body" }, form),
          footer
        ])
      )
    );
    function showErrors(errors, message) {
      form.querySelectorAll(".is-invalid").forEach((n) => n.classList.remove("is-invalid"));
      for (const [name, code] of Object.entries(errors)) {
        const input = form.elements[name];
        if (!input) continue;
        input.classList.add("is-invalid");
        input.parentElement.querySelector(".invalid-feedback").textContent = t(`errors.${code}`);
      }
      alert.textContent = message ?? "";
      alert.classList.toggle("d-none", !message);
    }
    function setBusy(busy) {
      footer.querySelectorAll("button").forEach((b) => {
        b.disabled = busy;
      });
      saveButton.textContent = busy ? t("saving") : t("save");
    }
    async function submit(change) {
      showErrors({});
      try {
        change();
      } catch (error) {
        if (error instanceof ValidationError) return showErrors(error.errors);
        throw error;
      }
      setBusy(true);
      try {
        const result = await save(editor, options.uploadOptions);
        closeModal();
        render();
        options.onChange?.(result);
      } catch (error) {
        editor.revertAll();
        showErrors({}, t("errors.upload", { message: error.message }));
        setBusy(false);
      }
    }
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const values = Object.fromEntries(EVENT_FIELDS.map((name) => [name, form.elements[name].value]));
      submit(() => {
        if (event) editor.update(event.id, values);
        else {
          editor.add(values, {
            startsObject: form.elements.starts_object?.checked,
            endsObject: form.elements.ends_object?.checked
          });
        }
      });
    });
    document.body.append(root);
    root.addEventListener("hidden.bs.modal", () => root.remove());
    modal = new globalThis.bootstrap.Modal(root);
    modal.show();
  }
  function closeModal() {
    modal?.hide();
    modal = null;
  }
  render();
  return {
    render,
    destroy() {
      closeModal();
      section.remove();
    }
  };
}
function timesliderDateClick(map) {
  return (date) => {
    const full = toFullDate(date);
    if (full && map?.timeslider) map.timeslider.setDate(full);
  };
}

// src/ohm-website.js
var HOST_CLASS = "ohm-events-host";
async function mountOhmWebsite({ map, type, id, sidebar, locale, apiUrl = "/api/0.6" }) {
  sidebar ?? (sidebar = document.getElementById("sidebar_content"));
  if (!sidebar) return null;
  sidebar.querySelectorAll(`.${HOST_CLASS}`).forEach((n) => n.remove());
  const host = document.createElement("div");
  host.className = HOST_CLASS;
  insertHost(sidebar, host);
  const editor = await EventsEditor.load({ type, id }, { apiUrl });
  if (!host.isConnected) return null;
  const authorization = globalThis.OSM?.oauth?.authorization;
  const panel = mountPanel(host, {
    editor,
    locale: locale ?? globalThis.OSM?.i18n?.locale ?? document.documentElement.lang,
    canEdit: Boolean(authorization),
    uploadOptions: { authorization, createdBy: "OHM events panel" },
    onDateClick: timesliderDateClick(map),
    onChange: () => hideEventsFromPartOf(sidebar, editor.eventIds)
  });
  hideEventsFromPartOf(sidebar, editor.eventIds);
  return { editor, panel };
}
function insertHost(sidebar, host) {
  const tags = sidebar.querySelector(".browse-tag-list")?.parentElement;
  const details = sidebar.querySelector(".border-bottom > .mb-3");
  const anchor = tags ?? details;
  if (anchor) anchor.after(host);
  else sidebar.prepend(host);
}
function hideEventsFromPartOf(sidebar, eventIds) {
  const ids = new Set(eventIds.map(String));
  for (const list of sidebar.querySelectorAll("details > ul.browse-element-list")) {
    const items = [...list.children];
    let changed = false;
    for (const li of items) {
      const link = li.querySelector("a[href*='/relation/']");
      const relId = link?.getAttribute("href").match(/\/relation\/(\d+)$/)?.[1];
      if (relId && ids.has(relId) && !li.hidden) {
        li.hidden = true;
        changed = true;
      }
    }
    if (!changed) continue;
    const details = list.parentElement;
    const visible = items.filter((li) => !li.hidden).length;
    if (visible === 0) {
      details.hidden = true;
      if (details.previousElementSibling?.tagName === "H4") details.previousElementSibling.hidden = true;
    } else {
      const summary = details.querySelector("summary");
      if (summary) summary.textContent = summary.textContent.replace(/\d[\d,.\s]*/, `${visible} `).replace(/\s+$/, "");
    }
  }
}
export {
  EVENT_FIELDS,
  EVENT_TYPES,
  EventsEditor,
  UploadError,
  ValidationError,
  buildChangeset,
  buildOsmChange,
  compareDates,
  hideEventsFromPartOf,
  isValidDate,
  mountOhmWebsite,
  mountPanel,
  parseDate,
  timesliderDateClick,
  toFullDate,
  translations,
  translator,
  upload,
  validateEvent
};
