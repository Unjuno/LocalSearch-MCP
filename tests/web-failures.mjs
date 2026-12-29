// Offline transport fixtures exercise routing, parsing, ranking and caching.
// No assessment questions, answer keys or live providers.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { openDatabase } from "../adapters/local/database.mjs";

globalThis.fetch = () => { throw Error("Unexpected network request"); };
const catalog = [{ title: "Lunar tramway", source: "https://example.org/tram", language: "en" }];
const compiled = await build({
  entryPoints: ["lib/web.ts"],
  bundle: true,
  write: false,
  platform: "node",
  target: "node24",
  format: "esm",
  define: { __LOCAL_CATALOG__: JSON.stringify(JSON.stringify(catalog)) },
});
const { searchWeb } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);
const marker = "unexported-diagnostic-fixture";
const broken = (code) => Object.assign(Error(marker), { name: marker, code });
const fail = (error) => async () => { throw error; };
const dns = fail(broken("EAI_AGAIN"));
const args = { query: "synthetic hill tram", limit: 5, mode: "fast" };
const cases = [
  [dns, "dns_error"],
  [fail(new TypeError(marker, { cause: broken("ENOTFOUND") })), "dns_error"],
  [fail(broken("LS_DNS_REJECTED")), "dns_rejected"],
  [fail(broken("LS_REDIRECT_BLOCKED")), "redirect_blocked"],
  [fail(broken("LS_RESPONSE_REJECTED")), "response_rejected"],
  [fail(broken("ECONNRESET")), "connection_error"],
  [fail(broken("ERR_TLS_CERT_ALTNAME_INVALID")), "tls_error"],
  [fail(new DOMException(marker, "AbortError")), "TimeoutError"],
  [fail(broken("ETIMEDOUT")), "TimeoutError"],
  [fail(broken(marker)), "provider_error"],
  [fail(Error("http_200_" + marker)), "provider_error"],
  [fail(marker), "provider_error"],
  [async () => new Response(marker), "invalid_json"],
  [async () => new Response(marker, { status: 429 }), "http_429"],
];
for (const [transport, status] of cases) {
  const db = openDatabase(":memory:");
  try {
    const result = await searchWeb(db, "fixture", args, transport);
    assert.deepEqual(result.engines.map((e) => e.status), [status, status]);
    assert.equal(result.external_requests, 2);
    assert.ok(result.partial && result.engines.every((e) => e.attempted));
    assert.equal(result.results.length, 0);
    assert.ok(!JSON.stringify(result).includes(marker));
    if (status === "http_429") {
      const next = await searchWeb(db, "fixture", args, transport);
      assert.equal(next.external_requests, 0);
      assert.ok(next.engines.every((e) => e.status === "local_rate_limit" && e.retry_after_ms > 0));
    }
  } finally {
    db.close();
  }
}

const db = openDatabase(":memory:");
try {
  const query = catalog[0].title;
  const fallback = await searchWeb(db, "fixture", { query }, dns);
  assert.equal(fallback.partial, true);
  assert.equal(fallback.source_status, "auxiliary_only");
  assert.equal(fallback.results[0].source, catalog[0].source);
  assert.equal(fallback.results[0].providers[0].engine, "inventory");
  const cached = await searchWeb(db, "fixture", { query }, dns);
  assert.ok(cached.cache_hit && cached.partial);
  assert.equal(cached.external_requests, 0);
  assert.ok(!JSON.stringify(cached).includes(marker));
} finally {
  db.close();
}

// A failed source must not hide a healthy result or turn a valid
// zero-result response into a provider outage.
for (const [populated, outage] of [[false, false], [true, false], [true, true]]) {
  const db = openDatabase(":memory:");
  try {
    const item = { url: "https://example.org/hill", title: args.query };
    const result = await searchWeb(db, "fixture", args, async (url) => {
      if (url.hostname === "api.mwmbl.org") return Response.json(populated ? [item] : []);
      if (outage) return dns();
      return Response.json({ ok: true, index: "web", results: [] });
    });
    assert.equal(result.partial, outage);
    assert.equal(result.results.length, Number(populated));
    assert.equal(result.candidates, Number(populated));
    assert.equal(result.excluded, 0);
    if (populated) assert.equal(result.results[0].source, item.url);
  } finally {
    db.close();
  }
}
console.log("PASS Web provider diagnostics, backoff, catalog fallback, cache and valid empty results.");
