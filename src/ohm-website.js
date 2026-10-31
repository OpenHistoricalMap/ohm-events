import { EventsEditor } from "./editor.js";
import { mountPanel, timesliderDateClick } from "./ui.js";

const HOST_CLASS = "ohm-events-host";

// Glue for the openstreetmap-website based OHM site.
// Call it after the element sidebar is loaded:
//   mountOhmWebsite({ map, type: "way", id: 201162207 })
export async function mountOhmWebsite({ map, type, id, sidebar, locale, apiUrl = "/api/0.6" }) {
  sidebar ??= document.getElementById("sidebar_content");
  if (!sidebar) return null;

  sidebar.querySelectorAll(`.${HOST_CLASS}`).forEach(n => n.remove());
  const host = document.createElement("div");
  host.className = HOST_CLASS;
  insertHost(sidebar, host);

  const editor = await EventsEditor.load({ type, id }, { apiUrl });
  // The user may have moved to another page while loading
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

// Put the events section after the tags table, or after the
// changeset details when the element has no tags.
function insertHost(sidebar, host) {
  const tags = sidebar.querySelector(".browse-tag-list")?.parentElement;
  const details = sidebar.querySelector(".border-bottom > .mb-3");
  const anchor = tags ?? details;
  if (anchor) anchor.after(host);
  else sidebar.prepend(host);
}

// Hide event relations from the "Part of" list and fix its count
export function hideEventsFromPartOf(sidebar, eventIds) {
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
    const visible = items.filter(li => !li.hidden).length;
    if (visible === 0) {
      details.hidden = true;
      if (details.previousElementSibling?.tagName === "H4") details.previousElementSibling.hidden = true;
    } else {
      const summary = details.querySelector("summary");
      if (summary) summary.textContent = summary.textContent.replace(/\d[\d,.\s]*/, `${visible} `).replace(/\s+$/, "");
    }
  }
}
