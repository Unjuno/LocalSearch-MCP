// Synthetic transport. The local resolver must not authorize unrestricted reads.
import assert from "node:assert/strict";
import { openDatabase } from "../adapters/local/database.mjs";
import sites from "../dist/sites.js";
const original = globalThis.fetch;
let sent = 0;
globalThis.fetch = async (input) => {
  sent++;
  const u = new URL(input);
  if (u.hostname === "api.mwmbl.org") return Response.json([]);
  return Response.json({ results: [] });
};
async function search(db, query, strategy = "adaptive", options = {}) {
  const r = await sites.fetch(new Request("https://test.invalid/mcp", {
    method:"POST", headers: {"oai-authenticated-user-id": "test-owner"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{
      name:"search_web", arguments:{query,limit:5,...options}
    }})
  }), {DB:db.DB, MCP_PROFILE:"lean", WEB_STRATEGY:strategy});
  const { result } = await r.json();
  assert.ok(result && !result.isError,query);
  return JSON.parse(result.content[0].text);
}
try {
  for (const [query,expected,options] of [
    ["PEP 42", "https://peps.python.org/pep-0042/"],
    ["RFC 777", "https://www.rfc-editor.org/rfc/rfc777.html"],
    ["github demo-org/synthetic-project", "https://github.com/demo-org/synthetic-project"],
    ["python logging", "https://docs.python.org/3/library/logging.html"],
    ["日本銀行", "https://www.boj.or.jp/"],
    ["peppermint tea"],
    ["npm install"],
    ["RFC 777 site:example.org"],
    ["RFC 777", undefined, {category:"news"}],
    ["RFC 777", undefined, {mode:"fast"}],
  ]) {
    const db=openDatabase(":memory:");
    try {
      const value=await search(db,query,"adaptive",options);
      assert.equal(value.results[0]?.source, expected, query);
      if (expected) {
        assert.ok(value.results[0].providers.some(p=>["directory","bibliography"].includes(p.engine)));
        assert.equal(value.results[0].snippet,"");
        const old=await search(db,query,"default");
        assert.ok(!old.cache_hit && !old.results.some(x=>x.source===expected));
      }
    } finally { db.close(); }
  }
  assert.ok(sent>0);
} finally { globalThis.fetch=original; }
console.log("Adaptive resolver, filters and cache partition passed");
