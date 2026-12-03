import { EVENT_TYPES, ValidationError } from "./editor.js";
import { parseDate, toFullDate } from "./dates.js";
import { translator } from "./i18n.js";
import { upload } from "./upload.js";
import { ID_CSS, ID_SPRITE } from "./id-assets.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// Small DOM helper. Text is always set with textContent to avoid XSS.
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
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

// iD sprite icon, e.g. icon("iD-icon-inspect")
function icon(id, cls = "") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", `icon ${cls}`.trim());
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
}

// Fit the iD sidebar markup inside a Bootstrap modal
const MODAL_CSS = `
.ohm-events-modal .modal-dialog { max-width: 420px; }
.ohm-events-modal .modal-content { border: 0; border-radius: 8px; overflow: hidden; background: transparent; }
.ohm-events-modal .ideditor { height: auto; overflow: visible; }
.ohm-events-modal .ideditor .sidebar { float: none; width: 100%; height: auto; max-height: calc(100vh - 3.5rem); display: flex; flex-direction: column; border-right-width: 0; }
.ohm-events-modal .ideditor .inspector-body { height: auto; flex: 1 1 auto; overflow-y: auto; }
.ohm-events-modal .ideditor .save-section { border-bottom: 0; border-top: 1px solid var(--border-color); padding: 10px 20px; }
.ohm-events-modal .ideditor .field-warning { flex: 1 1 100%; margin-top: 0; border-radius: 0 0 4px 4px; }
.ohm-events-modal .ideditor .ohm-join-empty { display: block; padding: 5px 10px; color: var(--passive-text-color); }
.ohm-events-modal .ideditor .ohm-join-date { color: var(--passive-text-color); }
.ohm-events-modal .ideditor .section-join-event .changeset-list { margin-bottom: 10px; }
.ohm-events-modal .ideditor .ohm-replaces { display: block; color: var(--passive-text-color); font-weight: normal; }
.ohm-events-modal .ideditor .header h2 { display: flex; align-items: center; gap: 8px; }
.ohm-events-modal .ideditor .header .ohm-header-icon { width: 20px; height: 20px; fill: currentColor; }
.ohm-events-modal .ideditor .header .ohm-header-info { position: absolute; left: 0; top: 0; height: 100%; }
.ohm-events-modal .ideditor .header .ohm-header-info .icon { opacity: .5; fill: var(--text-color); }
.ohm-events-modal .ideditor .inspector-body > .tag-reference-body.expanded { padding: 0 0 10px; }
`;

function injectIdAssets() {
  if (document.getElementById("ohm-events-id-css")) return;
  document.head.append(el("style", { id: "ohm-events-id-css", text: ID_CSS + MODAL_CSS }));
  const holder = el("div", { id: "ohm-events-id-sprite", hidden: true });
  holder.innerHTML = ID_SPRITE; // build-time constant copied from iD
  document.body.append(holder);
}

// Follow the site theme, like iD does inside the editor
function idThemeClass() {
  const theme = document.documentElement.getAttribute("data-bs-theme");
  if (theme === "dark") return "theme-dark";
  if (theme === "light") return "theme-light";
  return "";
}

// Month and era names, the same way iD builds them with Intl
function dateNames(locale) {
  const locales = [locale, "en"].filter(Boolean);
  const monthFormat = new Intl.DateTimeFormat(locales, { month: "long", timeZone: "UTC" });
  const months = Array.from({ length: 12 }, (_, i) => monthFormat.format(new Date(Date.UTC(2000, i, 1))));
  const eraName = year => {
    const date = new Date(Date.UTC(0, 0, 1));
    date.setUTCFullYear(year);
    return new Intl.DateTimeFormat(locales, { era: "short", timeZone: "UTC" })
      .formatToParts(date).find(p => p.type === "era")?.value;
  };
  return { months, bce: eraName(0) ?? "BCE", ce: eraName(1) ?? "CE" };
}

// Date parts -> tag value. Same rules as the OHM date field in iD:
// year N BCE is saved as -(N-1), e.g. 500 BCE -> -0499.
export function composeDate({ month = "", day = "", year = "", era = "" }, names) {
  [month, day, year, era] = [month, day, year, era].map(v => String(v).trim());
  if (!month && !day && !year) return "";
  if (!/^\d{1,4}$/.test(year)) return "invalid";
  const y = parseInt(year, 10);
  const isBce = era && era.toLowerCase() === names.bce.toLowerCase();
  if (isBce && y < 1) return "invalid";
  let value = isBce ? "-" + String(y - 1).padStart(4, "0") : String(y).padStart(4, "0");
  if (!month) return day ? "invalid" : value;
  let m = names.months.findIndex(name => name.toLowerCase() === month.toLowerCase()) + 1;
  if (!m && /^\d{1,2}$/.test(month)) m = parseInt(month, 10);
  if (m < 1 || m > 12) return "invalid";
  value += "-" + String(m).padStart(2, "0");
  if (day) {
    if (!/^\d{1,2}$/.test(day)) return "invalid";
    value += "-" + day.padStart(2, "0");
  }
  return value;
}

// Tag value -> date parts for the form
export function splitDate(value, names) {
  const date = parseDate(value);
  if (!date) return { month: "", day: "", year: value ?? "", era: "" };
  const isBce = date.year <= 0;
  return {
    month: date.month ? names.months[date.month - 1] : "",
    day: date.day ? String(date.day) : "",
    year: String(isBce ? 1 - date.year : date.year),
    era: isBce ? names.bce : ""
  };
}

// Render the events of an element into `container`.
// options:
//   editor          EventsEditor instance (already loaded)
//   canEdit         show the add and edit buttons
//   uploadOptions   passed to upload() (authorization, createdBy...)
//   uploadFn        (editor, uploadOptions) => Promise, replaces upload() (e.g. dry run)
//   locale          "en", "es"...
//   relationUrl     (id) => link to a relation page
//   onDateClick     (date, item) => void, e.g. move a time slider
//   onChange        (result) => void after a successful upload
const PANEL_CSS = `
.ohm-timeline { position: relative; margin-left: .4rem; padding-left: 1rem; border-left: 2px solid var(--bs-border-color); }
.ohm-tl-item { position: relative; display: flex; align-items: flex-start; gap: .5rem; padding-bottom: .6rem; }
.ohm-tl-item:last-child { padding-bottom: 0; }
.ohm-tl-item::before { content: ""; position: absolute; left: calc(-1rem - 6px); top: .45rem; width: 10px; height: 10px; border-radius: 50%; background: var(--bs-primary); box-shadow: 0 0 0 2px var(--bs-body-bg); }
.ohm-tl-object::before { background: var(--bs-body-bg); border: 2px solid var(--bs-secondary-color); }
.ohm-tl-main { flex: 1 1 auto; min-width: 0; }
.ohm-tl-title { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
.ohm-tl-title .badge { font-size: .7em; font-weight: 500; }
.ohm-tl-name { font-weight: 600; overflow-wrap: anywhere; }
.ohm-tl-meta { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; font-size: .8em; color: var(--bs-secondary-color); opacity: .85; }
.ohm-tl-meta .ohm-events-date { color: inherit; text-decoration: none; }
.ohm-tl-meta a.ohm-events-date:hover { color: var(--bs-body-color); text-decoration: underline; }
`;

function injectPanelStyle() {
  if (document.getElementById("ohm-events-panel-css")) return;
  document.head.append(el("style", { id: "ohm-events-panel-css", text: PANEL_CSS }));
}

export function mountPanel(container, options) {
  injectPanelStyle();
  const { editor } = options;
  const locale = options.locale ?? globalThis.document?.documentElement.lang;
  const t = translator(locale);
  const relationUrl = options.relationUrl ?? (id => `/relation/${id}`);
  const save = options.uploadFn ?? upload;
  let modal = null;

  const section = el("div", { class: "ohm-events mb-3" });
  container.replaceChildren(section);

  function dateNode(date, endDate, item) {
    const text = endDate ? `${date} – ${endDate}` : (date ?? "?");
    if (!options.onDateClick || !date) return el("span", { class: "ohm-events-date text-nowrap", text });
    return el("a", {
      href: "#",
      class: "ohm-events-date text-nowrap",
      title: t("go_to_date"),
      text,
      onclick: e => {
        e.preventDefault();
        options.onDateClick(date, item);
      }
    });
  }

  // One timeline item: name on the first line, date and type below, edit button on the right
  function renderItem(item) {
    if (item.source === "object") {
      return el("li", { class: `ohm-tl-item ohm-tl-object`, "data-object-event": item.kind }, [
        el("div", { class: "ohm-tl-main" }, [
          el("div", { class: "ohm-tl-title" }, [
            item.text
              ? el("span", { class: "ohm-tl-name", text: item.text })
              : el("span", { class: "ohm-tl-name text-body-secondary fst-italic", text: t(`object_${item.kind}_default`) }),
            el("span", { class: "badge rounded-pill text-bg-light border", text: t(`${item.kind}_of_object`) })
          ]),
          el("div", { class: "ohm-tl-meta" }, dateNode(item.date, null, item))
        ])
      ]);
    }
    const event = item.relation;
    const { start_date: start, end_date: end, name, event: kind } = event.tags;
    return el("li", { class: "ohm-tl-item", "data-event-id": event.id }, [
      el("div", { class: "ohm-tl-main" }, [
        el("div", { class: "ohm-tl-title" }, [
          event.id > 0
            ? el("a", { class: "ohm-tl-name", href: relationUrl(event.id), text: name ?? `#${event.id}` })
            : el("span", { class: "ohm-tl-name fst-italic", text: name }),
          kind && el("span", { class: "badge rounded-pill text-bg-secondary", text: t(`types.${kind}`, {}, kind) })
        ]),
        el("div", { class: "ohm-tl-meta" }, dateNode(start, end, item))
      ]),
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
    const rows = editor.timeline.map(renderItem);
    const info = el("div", { class: "alert alert-info small py-2 mb-2", hidden: true }, [
      el("p", { class: "mb-1", text: t("info.relations") }),
      el("p", { class: "mb-1", text: t("info.object") }),
      el("a", {
        href: "https://wiki.openstreetmap.org/wiki/OpenHistoricalMap/Tags/Events",
        target: "_blank",
        rel: "noopener",
        text: t("info.link")
      })
    ]);
    section.replaceChildren(...[
      el("h4", { class: "d-flex align-items-center gap-2" }, [
        el("span", { text: t("title") }),
        el("button", {
          type: "button",
          class: "btn btn-sm btn-link p-0 ohm-events-info",
          title: t("info.title"),
          "aria-label": t("info.title"),
          onclick: () => { info.hidden = !info.hidden; }
        }, el("i", { class: "bi bi-info-circle" }))
      ]),
      info,
      // Vertical timeline sorted by date
      rows.length
        ? el("ul", { class: "list-unstyled mb-2 ohm-timeline" }, rows)
        : el("p", { class: "text-body-secondary mb-2", text: t("no_events") }),
      options.canEdit && el("button", {
        type: "button",
        class: "btn btn-sm btn-outline-primary ohm-events-add",
        onclick: () => openForm(null),
        text: `+ ${t("add")}`
      })
    ].filter(Boolean));
  }

  // The form copies the iD inspector: same markup and iD's own stylesheet.
  // Step 1 edits the event, step 2 is the upload screen with the changeset comment.
  function openForm(event) {
    closeModal();
    injectIdAssets();
    const tags = event?.tags ?? {};
    const names = dateNames(locale);
    const warnings = {};
    let pending = false; // true while a local change waits in the upload step
    let uid = 0;
    const nextId = () => `ohm-events-field-${++uid}`;

    // One iD form field: label row with the info button, input, help text and warning
    function formField(key, label, wrap, inputId) {
      const reference = el("div", { class: "tag-reference-body" },
        el("p", { class: "tag-reference-description", text: t(`help.${key}`) }));
      const warning = el("div", { class: "field-warning" });
      warnings[key] = warning;
      return el("div", { class: `wrap-form-field wrap-form-field-${key}` },
        el("div", { class: `form-field form-field-${key}` }, [
          el("label", { class: "field-label", for: inputId }, [
            el("span", { class: "label-text" }, [
              el("span", { class: "label-textvalue" }, el("span", { class: "localized-text", text: label })),
              el("span", { class: "label-textannotation" })
            ]),
            el("button", {
              type: "button",
              class: "tag-reference-button",
              title: t("info_button"),
              "aria-label": t("info_button"),
              onclick: e => {
                e.preventDefault();
                reference.classList.toggle("expanded");
              }
            }, icon("iD-icon-inspect"))
          ]),
          wrap,
          reference,
          warning
        ]));
    }

    function textField(key, type = "text") {
      const id = nextId();
      const input = el(type === "textarea" ? "textarea" : "input", {
        id,
        type: type === "textarea" ? null : "text",
        placeholder: t(`placeholders.${key}`, {}, ""),
        autocomplete: "off"
      });
      input.value = tags[key] ?? "";
      const node = formField(key, t(`fields.${key}`),
        el("div", { class: `form-field-input-wrap form-field-input-${type === "textarea" ? "textarea" : "text"}` }, input), id);
      return { node, value: () => input.value };
    }

    function comboField(key, values) {
      const id = nextId();
      const listId = `${id}-list`;
      const input = el("input", {
        id,
        type: "text",
        class: "combobox-input",
        list: listId,
        placeholder: t(`placeholders.${key}`, {}, ""),
        autocomplete: "off"
      });
      input.value = tags[key] ?? "";
      const node = formField(key, t(`fields.${key}`), el("div", { class: "form-field-input-wrap form-field-input-combo" }, [
        input,
        el("div", { class: "combobox-caret" }),
        el("datalist", { id: listId }, values.map(v => el("option", { value: v, text: t(`types.${v}`, {}, v) })))
      ]), id);
      return { node, value: () => input.value };
    }

    function dateField(key) {
      const id = nextId();
      const parts = splitDate(tags[key], names);
      const monthList = `${id}-months`;
      const eraList = `${id}-eras`;
      const month = el("input", { type: "text", class: "date-main date-month combobox-input", list: monthList, placeholder: t("date.month"), autocomplete: "off" });
      const day = el("input", { type: "number", class: "date-main date-day", min: 1, max: 31, placeholder: t("date.day") });
      const year = el("input", { type: "number", class: "date-main date-year", id, min: 1, placeholder: t("date.year") });
      const era = el("input", { type: "text", class: "date-main date-era combobox-input", list: eraList, placeholder: t("date.era"), autocomplete: "off" });
      [month.value, day.value, year.value, era.value] = [parts.month, parts.day, parts.year, parts.era];
      const node = formField(key, t(`fields.${key}`), el("div", { class: "form-field-input-wrap form-field-input-date" }, [
        month, el("div", { class: "combobox-caret" }),
        day, year,
        era, el("div", { class: "combobox-caret" }),
        el("datalist", { id: monthList }, names.months.map(m => el("option", { value: m }))),
        el("datalist", { id: eraList }, [names.bce, names.ce].map(e => el("option", { value: e })))
      ]), id);
      return {
        node,
        value: () => composeDate({ month: month.value, day: day.value, year: year.value, era: era.value }, names)
      };
    }

    // OHM source field: description plus name, URL and date, like iD's Sources field
    function sourceField() {
      const id = nextId();
      const keys = ["source:name", "source:url", "source:date"];
      const main = el("input", { id, type: "text", class: "main-value", placeholder: t("placeholders.source"), autocomplete: "off" });
      main.value = tags.source ?? "";
      const rows = keys.map(k => {
        const input = el("input", { type: "text", class: "value", placeholder: t(`placeholders.${k}`), autocomplete: "off" });
        input.value = tags[k] ?? "";
        return { key: k, input };
      });
      const node = formField("source", t("fields.source"), el("div", { class: "form-field-input-wrap form-field-input-source" }, [
        main,
        el("ul", { class: "rows" }, rows.map(r => el("li", { class: "labeled-input-source" }, r.input)))
      ]), id);
      return {
        node,
        values: () => Object.fromEntries([["source", main.value], ...rows.map(r => [r.key, r.input.value])])
      };
    }

    // Two iD check fields to also set the start or end of the feature
    function objectField() {
      const objectTags = editor.object?.tags ?? {};
      const check = (name, kind) => {
        const input = el("input", { type: "checkbox" });
        const date = objectTags[`${kind}_date`];
        const reason = objectTags[`${kind}_event`];
        const current = date
          ? t(reason ? "keeps_date_replaces" : "keeps_date", { date, value: reason })
          : t("uses_event_date");
        const node = el("label", { class: "form-field-input-wrap form-field-input-check" }, [
          input,
          el("span", { class: "value" }, [
            t(name),
            el("small", { class: "ohm-replaces", text: current })
          ])
        ]);
        return { node, input };
      };
      const starts = check("starts_object", "start");
      const ends = check("ends_object", "end");
      const node = formField("object", t("object_section"), el("div", { class: "ohm-checks" }, [starts.node, ends.node]));
      return { node, starts: () => starts.input.checked, ends: () => ends.input.checked };
    }

    function disclosure(cls, title, content) {
      return el("div", { class: `section ${cls}` }, el("details", { class: "disclosure-wrap", open: true }, [
        el("summary", { class: "hide-toggle expanded" }, [
          icon("iD-icon-down", "pre-text"),
          el("span", { class: "hide-toggle-text", text: title })
        ]),
        el("div", { class: "disclosure-content" }, content)
      ]));
    }

    function header(titleText, reference) {
      return el("div", { class: "header fillL" }, [
        reference && el("button", {
          type: "button",
          class: "ohm-header-info",
          title: t("info_button"),
          "aria-label": t("info_button"),
          onclick: () => reference.classList.toggle("expanded")
        }, icon("iD-icon-inspect")),
        el("h2", {}, reference ? [icon("fas-calendar-days", "ohm-header-icon"), titleText] : titleText),
        el("button", { type: "button", class: "close", title: t("close"), "aria-label": t("close"), "data-bs-dismiss": "modal" },
          icon("iD-icon-close"))
      ]);
    }

    function buttons(list) {
      return el("div", { class: "modal-section save-section fillL" }, el("div", { class: "buttons" }, list));
    }

    // Step 1: fields. The header shows the Event icon and an info button.
    const presetReference = el("div", { class: "tag-reference-body" }, [
      el("p", { class: "tag-reference-description", text: t("help.preset") }),
      el("a", {
        href: "https://wiki.openstreetmap.org/wiki/OpenHistoricalMap/Tags/Events",
        target: "_blank",
        rel: "noopener",
        text: t("info.link")
      })
    ]);
    const fields = {
      name: textField("name"),
      event: comboField("event", EVENT_TYPES),
      start_date: dateField("start_date"),
      end_date: dateField("end_date"),
      wikidata: textField("wikidata"),
      description: textField("description", "textarea")
    };
    const sources = sourceField();
    const object = !event && editor.object ? objectField() : null;
    const formError = el("div", { class: "field-warning" });

    const fieldsSection = disclosure("section-preset-fields", t("fields_section"),
      el("div", { class: "form-fields-container grouped-items-area" }, [
        ...Object.values(fields).map(f => f.node),
        sources.node,
        object?.node
      ]));

    // Join an existing event: events of the features around, or a relation id
    function joinSection() {
      const list = el("ul", { class: "changeset-list" },
        el("li", {}, el("span", { class: "ohm-join-empty", text: t("join.loading") })));
      const join = relation => goToUpload(() => editor.join(relation));
      const item = relation => el("li", { class: "change-item" }, el("button", {
        type: "button",
        onclick: () => join(relation)
      }, [
        icon("fas-calendar-days", "pre-text"),
        el("strong", { text: relation.tags.name ?? `#${relation.id}` }),
        el("span", { class: "ohm-join-date", text: ` ${relation.tags.start_date ?? ""}` })
      ]));
      editor.nearbyEvents()
        .then(relations => list.replaceChildren(...(relations.length
          ? relations.map(item)
          : [el("li", {}, el("span", { class: "ohm-join-empty", text: t("join.none") }))])))
        .catch(() => list.replaceChildren(el("li", {}, el("span", { class: "ohm-join-empty", text: t("join.none") }))));

      const idInput = el("input", { id: nextId(), type: "text", inputmode: "numeric", placeholder: t("join.id_placeholder"), autocomplete: "off" });
      const addById = async () => {
        showErrors({});
        try {
          join(await editor.loadEvent(idInput.value.replace(/\D/g, "")));
        } catch (error) {
          showErrors({ join_id: "not_event" });
        }
      };
      idInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addById(); } });
      const idField = formField("join_id", t("join.id_label"), el("div", { class: "form-field-input-wrap form-field-input-text" }, [
        idInput,
        el("button", { type: "button", class: "form-field-button", title: t("join.add"), "aria-label": t("join.add"), onclick: addById },
          icon("iD-icon-plus"))
      ]), idInput.id);

      return disclosure("section-join-event", t("join.title"), [list, el("div", { class: "form-fields-container" }, idField)]);
    }

    const formTitle = el("span", { class: "localized-text", text: event ? t("edit_title") : t("add_title") });
    const formBody = el("div", { class: "inspector-body entity-editor" },
      [presetReference, formError, !event && joinSection(), fieldsSection]);
    const formButtons = buttons([
      event
        ? el("button", { type: "button", class: "secondary-action button", onclick: () => goToUpload(() => editor.remove(event.id)) },
          el("span", { class: "label", text: t("remove") }))
        : el("button", { type: "button", class: "secondary-action button", "data-bs-dismiss": "modal" },
          el("span", { class: "label", text: t("cancel") })),
      el("button", { type: "button", class: "action button", onclick: submitForm }, el("span", { class: "label", text: t("next") }))
    ]);

    // Step 2: changeset comment, buttons and list of changes, like iD's upload screen
    const commentId = nextId();
    const comment = el("textarea", { id: commentId, class: "combobox-input", placeholder: t("placeholders.changeset_comment") });
    const commentField = formField("changeset_comment", t("fields.changeset_comment"),
      el("div", { class: "form-field-input-wrap form-field-input-textarea" }, comment), commentId);
    const uploadError = el("div", { class: "field-warning" });
    const changesTitle = el("h3", {});
    const changesList = el("ul", { class: "changeset-list" });
    const uploadLabel = el("span", { class: "label", text: t("upload") });
    const uploadButton = el("button", { type: "button", class: "action button save-button", onclick: submitUpload }, uploadLabel);
    const backButton = el("button", { type: "button", class: "secondary-action button cancel-button", onclick: backToForm },
      el("span", { class: "label", text: t("back") }));
    const uploadTitle = el("span", { class: "localized-text", text: t("upload_title") });
    const uploadBody = el("div", { class: "inspector-body" }, [
      el("div", { class: "modal-section changeset-editor" }, [
        el("div", { class: "form-fields-container" }, commentField),
        uploadError
      ]),
      el("div", { class: "modal-section save-section fillL" }, [
        el("p", { class: "commit-info", text: t("commit_info") }),
        el("div", { class: "buttons" }, [backButton, uploadButton])
      ]),
      el("div", { class: "modal-section commit-changes-section" }, [
        changesTitle,
        el("div", { class: "commit-section" }, changesList)
      ])
    ]);

    const sidebar = el("div", { class: "sidebar" });
    const root = el("div", { class: "modal fade ohm-events-modal", tabindex: "-1", "aria-hidden": "true" },
      el("div", { class: "modal-dialog modal-dialog-centered" },
        el("div", { class: "modal-content" },
          el("div", { class: `ideditor ${idThemeClass()}`.trim(), dir: document.documentElement.dir || "ltr" }, sidebar))));

    function showStep(step) {
      if (step === "form") sidebar.replaceChildren(header(formTitle, presetReference), formBody, formButtons);
      else sidebar.replaceChildren(header(uploadTitle), uploadBody);
    }

    function showErrors(errors, target = formError, message = "") {
      for (const warning of Object.values(warnings)) warning.textContent = "";
      formError.textContent = "";
      uploadError.textContent = "";
      for (const [key, code] of Object.entries(errors)) {
        if (warnings[key]) warnings[key].textContent = t(`errors.${code}`);
      }
      target.textContent = message;
    }

    function geometryIcon(element) {
      if (element.type === "relation") return "iD-icon-relation";
      if (element.type === "node") return "iD-icon-point";
      const nodes = element.nodes ?? [];
      return nodes.length > 2 && nodes[0] === nodes[nodes.length - 1] ? "iD-icon-area" : "iD-icon-line";
    }

    function changeItem(kind, element) {
      const isEvent = element.type === "relation" && element.tags?.type === "event";
      const cls = { create: "created", modify: "modified", delete: "deleted" }[kind];
      return el("li", { class: "change-item" }, el("button", { type: "button", tabindex: -1 }, [
        icon(geometryIcon(element), `pre-text ${cls}`),
        el("span", { class: "change-type", text: `${t(`change.${kind}`)} ` }),
        el("strong", { class: "entity-type", text: isEvent ? t("change.event") : element.type }),
        el("span", { class: "entity-name", text: element.tags?.name ? ` ${element.tags.name}` : "" })
      ]));
    }

    // Apply the change locally, then show the upload step
    function goToUpload(change) {
      showErrors({});
      try {
        change();
      } catch (error) {
        if (error instanceof ValidationError) return showErrors(error.errors);
        throw error;
      }
      pending = true;
      const { create, modify, delete: remove } = editor.changes();
      changesTitle.textContent = t("changes", { count: create.length + modify.length + remove.length });
      changesList.replaceChildren(
        ...create.map(e => changeItem("create", e)),
        ...modify.map(e => changeItem("modify", e)),
        ...remove.map(e => changeItem("delete", e))
      );
      showStep("upload");
      comment.focus();
    }

    // Drop the local change and go back to the fields
    function backToForm() {
      editor.revertAll();
      pending = false;
      showErrors({});
      showStep("form");
    }

    function submitForm() {
      const values = { ...sources.values() };
      for (const [key, field] of Object.entries(fields)) values[key] = field.value();
      goToUpload(() => {
        if (event) editor.update(event.id, values);
        else editor.add(values, { startsObject: object?.starts(), endsObject: object?.ends() });
      });
    }

    async function submitUpload() {
      showErrors({}, uploadError);
      const text = comment.value.trim();
      if (!text) {
        showErrors({ changeset_comment: "required" }, uploadError);
        comment.focus();
        return;
      }
      uploadButton.disabled = backButton.disabled = true;
      uploadLabel.textContent = t("saving");
      try {
        const result = await save(editor, { ...options.uploadOptions, comment: text });
        pending = false;
        closeModal();
        render();
        options.onChange?.(result);
      } catch (error) {
        // Keep the change so the user can try again or go back
        showErrors({}, uploadError, t("errors.upload", { message: error.message }));
        uploadButton.disabled = backButton.disabled = false;
        uploadLabel.textContent = t("upload");
      }
    }

    showStep("form");
    document.body.append(root);
    root.addEventListener("hidden.bs.modal", () => {
      // Closed without uploading: drop the local change
      if (pending) {
        editor.revertAll();
        render();
      }
      root.remove();
    });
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

// Default date click handler for the OHM time slider (map.timeslider)
export function timesliderDateClick(map) {
  return date => {
    const full = toFullDate(date);
    if (full && map?.timeslider) map.timeslider.setDate(full);
  };
}
