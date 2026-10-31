// Fake fetch that records calls and returns queued responses
export function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET", body: init.body, headers: init.headers });
    const key = `${init.method ?? "GET"} ${url}`;
    const handler = routes[key];
    if (!handler) return response(404, `no route for ${key}`);
    const [status, body] = typeof handler === "function" ? handler(init) : handler;
    return response(status, body);
  };
  fn.calls = calls;
  return fn;
}

function response(status, body) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    json: async () => JSON.parse(text)
  };
}

export const wayJson = {
  elements: [{
    type: "way", id: 5, version: 4, nodes: [1, 2, 3],
    tags: { building: "church", name: "San Juan", start_date: "1832", start_event: "Construction finished", end_date: "1945-03-10", end_event: "Destroyed during RAF bombing" }
  }]
};

export const relationsJson = {
  elements: [
    {
      type: "relation", id: 10, version: 3,
      tags: { type: "event", event: "fire", name: "Great fire", start_date: "1871-10-08" },
      members: [{ type: "way", ref: 5, role: "location" }]
    },
    {
      type: "relation", id: 11, version: 1,
      tags: { type: "event", event: "founding", name: "Founding", start_date: "1830" },
      members: [{ type: "way", ref: 5, role: "location" }, { type: "node", ref: 7, role: "memorial" }]
    },
    {
      type: "relation", id: 12, version: 1,
      tags: { type: "multipolygon" },
      members: [{ type: "way", ref: 5, role: "outer" }]
    }
  ]
};
