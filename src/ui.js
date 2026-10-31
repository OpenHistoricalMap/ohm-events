import { EVENT_TYPES, EVENT_FIELDS, ValidationError } from "./editor.js";
import { toFullDate } from "./dates.js";
import { translator } from "./i18n.js";
import { upload } from "./upload.js";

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

// Render the events section into `container`.
// options:
//   editor          EventsEditor instance
//   canEdit         show add/edit buttons
//   uploadOptions   passed to upload() (authorization, comment, createdBy...)
//   uploadFn        (editor, uploadOptions) => Promise, replaces upload() (e.g. dry run)
//   locale          "en", "es"...
//   relationUrl     (id) => link to a relation page
//   onDateClick     (date, item) => void, e.g. move a time slider
//   onChange        (result) => void after a successful save
export function mountPanel(container, options) {
  const { editor } = options;
  const t = translator(options.locale ?? globalThis.document?.documentElement.lang);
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
      event.id > 0
        ? el("a", { href: relationUrl(event.id), class: "flex-grow-1", text: name ?? `#${event.id}` })
        : el("span", { class: "flex-grow-1 fst-italic", text: name }),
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
      items.length
        ? el("ul", { class: "list-unstyled mb-2" }, items)
        : el("p", { class: "text-body-secondary mb-2", text: t("no_events") }),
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
      name === "event" && el("datalist", { id: `${id}-list` },
        EVENT_TYPES.map(k => el("option", { value: k, text: t(`types.${k}`) }))),
      el("div", { class: "invalid-feedback" })
    ]);
  }

  function checkbox(name) {
    const id = `ohm-events-${name}`;
    // Warn when the object already has a start/end that would be replaced
    const kind = name === "starts_object" ? "start" : "end";
    const tags = editor.object?.tags ?? {};
    const current = [tags[`${kind}_date`], tags[`${kind}_event`]].filter(Boolean).join(" — ");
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
      ...EVENT_FIELDS.map(name => field(name, tags[name])),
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

    const root = el("div", { class: "modal fade", tabindex: "-1", "aria-hidden": "true" },
      el("div", { class: "modal-dialog" },
        el("div", { class: "modal-content" }, [
          el("div", { class: "modal-header" }, [
            el("h5", { class: "modal-title", text: event ? t("edit") : t("add") }),
            el("button", { type: "button", class: "btn-close", "data-bs-dismiss": "modal", "aria-label": t("cancel") })
          ]),
          el("div", { class: "modal-body" }, form),
          footer
        ])));

    function showErrors(errors, message) {
      form.querySelectorAll(".is-invalid").forEach(n => n.classList.remove("is-invalid"));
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
      footer.querySelectorAll("button").forEach(b => { b.disabled = busy; });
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
        // Drop the failed change so the editor matches the server again
        editor.revertAll();
        showErrors({}, t("errors.upload", { message: error.message }));
        setBusy(false);
      }
    }

    form.addEventListener("submit", e => {
      e.preventDefault();
      const values = Object.fromEntries(EVENT_FIELDS.map(name => [name, form.elements[name].value]));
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

// Default date click handler for the OHM time slider (map.timeslider)
export function timesliderDateClick(map) {
  return date => {
    const full = toFullDate(date);
    if (full && map?.timeslider) map.timeslider.setDate(full);
  };
}
