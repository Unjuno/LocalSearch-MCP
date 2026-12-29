// Invoked by lean.py via private pipes. No labels or provider traffic.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openDatabase } from "../adapters/local/database.mjs";
import { leanResult } from "../lib/lean.ts";

const questions = JSON.parse(readFileSync(0, "utf8"));
assert.equal(questions.length, 100);
const rows = Array.from({ length: 5 }, (_, i) => ({
  title: "Synthetic sample " + i,
  url: "https://example.org/evidence/" + i,
  snippet: "Only for fixture retrieval testing.",
}));
let populated = false;
globalThis.fetch = async (url) => {
  if (populated && new URL(url).hostname === "api.mwmbl.org") return Response.json(rows);
  throw Object.assign(new Error("Simulated resolver failure"), { code: "EAI_AGAIN" });
};
const { default: sites } = await import("../dist/sites.js");
async function rpc(method, params, profile, db) {
  const response = await sites.fetch(new Request("https://fixture.invalid/mcp", {
    method: "POST",
    headers: { "oai-authenticated-user-id": "fixture" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }), { DB: db.DB, MCP_PROFILE: profile });
  const { result } = await response.json();
  assert.ok(result && !result.isError);
  return result;
}
const schemas = {};
const scratch = openDatabase(":memory:");
try {
  for (const name of ["full", "lean"])
    schemas[name] = (await rpc("tools/list", {}, name, scratch)).tools;
} finally {
  scratch.close();
}
console.log(JSON.stringify({ schemas }));
for (populated of [false, true]) {
  for (const query of questions) {
    const db = openDatabase(":memory:");
    try {
      const full = await rpc("tools/call", {
        name: "search_web", arguments: { query, limit: 5 },
      }, "full", db);
      const data = full.structuredContent;
      assert.deepEqual(JSON.parse(full.content[0].text), data);
      const lean = leanResult("search_web", data);
      const compact = JSON.parse(lean.content[0].text);
      assert.deepEqual(compact.agent, data.agent);
      assert.equal(compact.partial, data.partial);
      assert.equal(compact.results.length, data.results.length);
      for (const [i, hit] of compact.results.entries()) {
        const src = data.results[i];
        for (const key of ["source", "title", "snippet"]) assert.equal(hit[key], src[key]);
        assert.deepEqual(hit.providers.map(p => ({ source: hit.source, ...p })), src.providers);
      }
      console.log(JSON.stringify({ populated, full, lean }));
    } finally {
      db.close();
    }
  }
}
