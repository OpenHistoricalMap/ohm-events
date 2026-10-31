export function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/\n/g, "&#10;")
    .replace(/\r/g, "&#13;")
    .replace(/\t/g, "&#9;");
}

function tagsXml(tags = {}) {
  return Object.entries(tags)
    .map(([k, v]) => `<tag k="${escapeXml(k)}" v="${escapeXml(v)}"/>`)
    .join("");
}

// Serialize a node, way or relation in OSM JSON format to OSM XML
export function elementXml(element, changesetId, withBody = true) {
  const { type } = element;
  const attrs = [`id="${element.id}"`, `changeset="${changesetId}"`];
  if (element.version !== undefined) attrs.push(`version="${element.version}"`);
  if (type === "node" && withBody) attrs.push(`lat="${element.lat}"`, `lon="${element.lon}"`);
  if (!withBody) return `<${type} ${attrs.join(" ")}/>`;

  let body = "";
  if (type === "way") body = (element.nodes ?? []).map(ref => `<nd ref="${ref}"/>`).join("");
  if (type === "relation") {
    body = (element.members ?? [])
      .map(m => `<member type="${escapeXml(m.type)}" ref="${m.ref}" role="${escapeXml(m.role ?? "")}"/>`)
      .join("");
  }
  return `<${type} ${attrs.join(" ")}>${body}${tagsXml(element.tags)}</${type}>`;
}

export function buildOsmChange({ create = [], modify = [], delete: remove = [] }, changesetId, generator = "ohm-events") {
  let xml = `<osmChange version="0.6" generator="${escapeXml(generator)}">`;
  if (create.length) xml += `<create>${create.map(e => elementXml(e, changesetId)).join("")}</create>`;
  if (modify.length) xml += `<modify>${modify.map(e => elementXml(e, changesetId)).join("")}</modify>`;
  if (remove.length) xml += `<delete>${remove.map(e => elementXml(e, changesetId, false)).join("")}</delete>`;
  return xml + "</osmChange>";
}

export function buildChangeset(tags) {
  return `<osm><changeset>${tagsXml(tags)}</changeset></osm>`;
}
