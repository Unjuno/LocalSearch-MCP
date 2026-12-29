// Public-source collection is fully simulated. No platform or publisher calls.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { openDatabase } from "../adapters/local/database.mjs";
const compiled = await build({
  entryPoints: ["lib/primary.ts"],
  bundle: true,
  write: false,
  platform: "node",
  target: "node24",
  format: "esm",
  define: { __LOCAL_CATALOG__: JSON.stringify("[]") },
});
const { primarySources, primaryIds, refreshPrimary } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);
const db = openDatabase(":memory:");
const oldNow = Date.now,
  realFetch = globalThis.fetch;
let clock = oldNow(),
  mode = "new",
  requests = [];
Date.now = () => clock;
globalThis.fetch = () => {
  throw Error("Real network disabled");
};
const later = () => {
  clock += 3_601_000;
  requests = [];
};
const modified = "Wed, 01 Jan 2025 00:00:00 GMT";
const selected = primarySources.find((x) => x.id === "sqlite");
const owner = "fixture-scope",
  id = { id: selected.id };
const mock = async (input, init) => {
  const u = new URL(input);
  requests.push({ url: u, headers: new Headers(init.headers), redirect: init.redirect });
  if (u.hostname === "cloudflare-dns.com")
    return Response.json({
      Status: 0,
      Answer: u.searchParams.get("type") === "A" ? [{ type: 1, data: "8.8.8.8" }] : [],
    });
  if (u.pathname === "/robots.txt") {
    if (mode === "malformed-robots") return new Response("<html>Access unavailable</html>");
    if (mode === "delay") return new Response("User-agent: *\nCrawl-delay: 60");
    return new Response(mode === "deny" ? "User-agent: *\nDisallow: /" : "User-agent: *\nAllow: /");
  }
  const entry = primarySources.find((x) => x.source === u.href);
  if (!entry) throw Error("Unexpected target");
  if (mode === "304") return new Response(null, { status: 304 });
  if (mode === "redirect")
    return new Response(null, { status: 301, headers: { Location: "https://example.org/" } });
  if (mode === "busy")
    return new Response(null, { status: 429, headers: { "Retry-After": "120" } });
  if (mode === "offline") throw Error("Internal error fixture");
  if (mode === "oversize")
    return new Response("x".repeat(1536 * 1024 + 1), { headers: { "Content-Type": "text/html" } });
  const tag = mode === "new" ? '"version-one"' : 'W/"version-two"';
  const text = mode === "edit" ? "bravochange" : "alphafirst";
  const policy = mode === "restricted" ? '<meta name="robots" content="noindex">' : "";
  return new Response(
    "<html><head><title>" +
      entry.title +
      "</title>" +
      policy +
      "</head><body><main><p>" +
      text +
      " An original fictional document for local checks. ".repeat(4) +
      "</p><script>hidden-text</script></main></body></html>",
    {
      headers: { "Content-Type": "text/html; charset=utf-8", ETag: tag, "Last-Modified": modified },
    },
  );
};
const sync = (args = id, scope = owner) => refreshPrimary(db.DB, scope, args, mock);
const page = () => requests.find((x) => x.url.href === selected.source);
const matches = (term) =>
  db.DB.prepare("SELECT COUNT(*) AS n FROM postings WHERE postings MATCH ?").bind(term).first("n");
try {
  assert.equal(new Set(primaryIds).size, primarySources.length);
  await assert.rejects(sync({ id: "unknown" }));
  await assert.rejects(sync({ url: selected.source }));
  assert.equal(requests.length, 0);
  const initial = await sync({});
  assert.equal(initial.changed, primarySources.length);
  assert.equal(initial.external_requests, requests.length);
  assert.equal(requests.length, 4 * primarySources.length);
  assert.ok(
    requests.every(
      (r) =>
        r.redirect !== "follow" &&
        !r.headers.has("authorization") &&
        !r.headers.has("cookie") &&
        !r.url.href.includes(owner),
    ),
  );
  const first = initial.results.find((r) => r.id === id.id);
  assert.equal(first.status, "created");
  assert.equal((await sync()).external_requests, 0);
  later();
  mode = "304";
  const unchanged = await sync();
  assert.equal(unchanged.results[0].reason, "not_modified");
  assert.equal(unchanged.results[0].revision, first.revision);
  assert.equal(page().headers.get("if-none-match"), '"version-one"');
  assert.equal(page().headers.get("if-modified-since"), modified);
  assert.ok(
    requests
      .filter((x) => x.url.href !== selected.source)
      .every((x) => !x.headers.has("if-none-match")),
  );
  assert.equal((await sync()).external_requests, 0);
  later();
  mode = "same";
  const same = await sync();
  assert.equal(same.unchanged, 1);
  assert.equal(same.results[0].revision, first.revision);
  later();
  mode = "edit";
  const edit = await sync();
  assert.equal(edit.results[0].status, "updated");
  assert.equal(edit.results[0].revision, first.revision + 1);
  assert.equal(edit.results[0].document_id, first.document_id);
  const terms = await db.DB.prepare("SELECT term FROM field_terms WHERE doc=? AND term IN (?,?)")
    .bind(first.document_id, "alphafirst", "bravochange")
    .all();
  assert.deepEqual(
    terms.results.map((row) => row.term),
    ["bravochange"],
  );
  assert.equal(page().headers.get("if-none-match"), 'W/"version-two"');
  assert.equal(await matches("alphafirst"), primarySources.length - 1);
  assert.equal(await matches("bravochange"), 1);
  assert.equal(await matches("hidden"), 0);
  for (mode of [
    "deny",
    "delay",
    "malformed-robots",
    "redirect",
    "restricted",
    "offline",
    "oversize",
    "busy",
  ]) {
    later();
    const failed = await sync();
    assert.equal(failed.failed, 1, mode);
    assert.ok(!JSON.stringify(failed).includes("Internal error fixture"));
    assert.equal(await matches("bravochange"), 1);
    if (["deny", "delay", "malformed-robots"].includes(mode)) assert.equal(page(), undefined);
    if (mode === "redirect") assert.equal(requests.length, 4);
  }
  clock += 5000;
  assert.equal((await sync()).skipped, 1);
  later();
  mode = "304";
  assert.equal((await sync(id, "another-owner")).failed, 1);
  assert.ok(!page().headers.has("if-none-match") && !page().headers.has("if-modified-since"));
  later();
  mode = "new";
  const separate = await sync(id, "another-owner");
  assert.equal(separate.results[0].status, "created");
  assert.notEqual(separate.results[0].document_id, edit.results[0].document_id);
  assert.equal(await matches("bravochange"), 1);
  console.log(
    "PASS primary collection, 304, unchanged body, updated FTS, failure retention, pacing and owner isolation.",
  );
} finally {
  Date.now = oldNow;
  globalThis.fetch = realFetch;
  db.close();
}
