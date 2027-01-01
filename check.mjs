import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "./dist/index.js";
import { build } from "esbuild";
import { validateCatalog } from "./lib/catalog.ts";
globalThis.fetch = async () => { throw new Error("Offline test"); };
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("migrations/0001_init.sql", "utf8"));
db.exec(readFileSync("migrations/0002_fields.sql","utf8"));
db.exec(readFileSync("migrations/0003_facts.sql","utf8"));
assert.equal(db.prepare("SELECT count(*) AS n FROM docs").get().n, 0);
const call = (env, method = "ping", params = {}) => worker.fetch(new Request("https://example.invalid/mcp", {
  method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
}), env);
const base = { DB: {}, OWNER_SUBJECT: "fixture" };
const trusted = { ...base, AUTH: { verify: async () => "fixture" } };
assert.equal((await call({})).status, 503);
assert.equal((await call(base)).status, 503);
assert.equal((await call({ ...trusted, OWNER_SUBJECT: "" })).status, 503);
assert.equal((await call({ ...trusted, AUTH: { verify: async () => null } })).status, 403);
assert.equal((await call({ ...trusted, AUTH: { verify: async () => "other" } })).status, 403);
assert.equal((await call({ ...trusted, AUTH: { verify: async () => { throw Error(); } } })).status, 503);
assert.deepEqual((await (await call(trusted)).json()).result, {});
const tools = (await (await call(trusted, "tools/list")).json()).result.tools.map(t => t.name);
assert.ok(tools.includes("search_web") && tools.includes("search_local") && tools.includes("search_catalog"));
const fixture = validateCatalog([
  {source:"https://example.org/long", title:"Guide to Lunar Maps", language:"en"},
  {source:"https://example.org/short", title:"Lunar Maps", language:"en"},
  {source:"https://example.org/ja", title:"月面図の読み方", language:"ja"}
]);
for (const source of ["http://example.org/", "https://127.0.0.1/", "https://example.org/?id=1", "https://example.org/#menu"])
  assert.throws(() => validateCatalog([{...fixture[0], source}]));
assert.throws(() => validateCatalog([fixture[0], fixture[0]]));
assert.throws(() => validateCatalog([{...fixture[0], body: "not allowed"}]));
const compiled = await build({entryPoints:["lib/publisher.ts"], bundle:true, write:false, format:"esm",
  define:{ __LOCAL_CATALOG__: JSON.stringify(JSON.stringify(fixture)) }});
const {publicationSearch} = await import("data:text/javascript;base64," +
  Buffer.from(compiled.outputFiles[0].contents).toString("base64"));
const matches = await publicationSearch("LUNAR MAPS");
assert.deepEqual(matches.map(row => row.source), [fixture[1].source, fixture[0].source]);
assert.ok(matches[0].weight > matches[1].weight);
assert.ok(matches.every(row => !("snippet" in row || "evidence" in row || "body" in row)));
assert.deepEqual(await publicationSearch("Lunar unseen"), []);
assert.equal((await publicationSearch("月面図"))[0].source, fixture[2].source);
assert.ok(!tools.includes("admin_run_benchmark"));
// Minimal local D1 adapter for the operations used below. Never exported by the Worker.
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {bind: (...args) => ({
      all: () => ({ results: statement.all(...args) }),
      first: () => statement.get(...args),
      run: () => statement.columns().length ? { results: statement.all(...args) }
                                            : { meta: statement.run(...args) },
    })};
  },
  batch: items => items.map(item => item.run()),
};
async function invoke(name, args) {
  const response = await call({ ...trusted, DB }, "tools/call", { name, arguments: args });
  const { result } = await response.json();
  assert.ok(result && !result.isError, name);
  return JSON.parse(result.content[0].text);
}
const catalog = await invoke("search_catalog", { query: "Lunar Maps" });
assert.deepEqual(catalog.results, []);
const initial=await invoke("index_stats",{});
assert.equal(initial.total,6);
assert.equal(initial.mine,0);
assert.ok((await invoke("search_catalog",{query:"Python 日本語"})).results.length);
assert.ok((await invoke("search_local",{query:"初期索引"})).results.length);
assert.equal(catalog.external_requests, 0);
const article = { title: "検索確認", body: "さくらの開花", source: "Synthetic fixture" };
const { id } = await invoke("admin_index_document", article);
const result = await invoke("search_local", { query: "さくら", mine: true });
assert.equal(result.results[0].id, id);
assert.equal(result.external_requests, 0);
assert.equal((await invoke("read_document", { id })).body, article.body);
db.close();
console.log("Offline checks passed. Catalog ranking and validation, SQLite, access policy, MCP ping/list and document round trip.", tools.length, "tools");
