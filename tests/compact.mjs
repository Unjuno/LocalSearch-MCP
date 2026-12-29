// Exercise the packaged worker without network, persistent state or user input.
import assert from "node:assert/strict";
import { openDatabase } from "../adapters/local/database.mjs";
import sites from "../dist/sites.js";
import { compactData, compactResult, expandCompact } from "../lib/compact.ts";

const query = "What does the fictional quartz relay display?";
const quote = "The fictional quartz relay displays an alternating light while recording.";
const rows = Array.from({ length: 5 }, (_, i) => ({
  title: "Fictional quartz relay instructions " + i,
  url: "https://example.org/relay/" + i,
  snippet: "A demonstration of the quartz relay, instructions and diagrams.",
}));
const originalFetch = globalThis.fetch;
let fixture = "balanced";
globalThis.fetch = async (input) => {
  const u = new URL(input);
  if (u.hostname === "cloudflare-dns.com")
    return Response.json({
      Status: 0,
      Answer: u.searchParams.get("type") === "A" ? [{ type: 1, data: "8.8.8.8" }] : [],
    });
  if (u.hostname === "example.org") {
    if (u.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
    return new Response(
      quote + " The guide describes a made-up display for demonstrating search and retrieval.",
    );
  }
  const results = fixture === "empty" ? [] : rows;
  if (u.hostname === "freeserp.ai") {
    if (fixture === "partial") return new Response(null, { status: 429 });
    return Response.json({ ok: true, index: "web", results });
  }
  if (u.hostname === "api.mwmbl.org") return Response.json(results);
  return Response.json({ results: [] });
};
const rpc = async (env, method, params = {}, subject = "fixture-A") => {
  const response = await sites.fetch(
    new Request("https://fixture.invalid/mcp", {
      method: "POST",
      headers: { "oai-authenticated-user-id": subject },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    env,
  );
  assert.equal(response.status, subject ? 200 : 401);
  return response.json();
};
const call = (env, name, args) => rpc(env, "tools/call", { name, arguments: args });
const read = (r) => {
  assert.ok(!r.isError && !r.structuredContent);
  assert.equal(r.content.length, 1);
  return JSON.parse(r.content[0].text);
};
// Compare projections of the *same* reply, including timestamps and cache state.
function check(name, reply) {
  const before = read(reply);
  const projected = compactResult(name, reply);
  const packed = read(projected);
  assert.deepEqual(expandCompact(name, packed), before);
  assert.deepEqual(read(reply), before);
  assert.deepEqual(packed.agent.answer, before.agent.answer);
  assert.deepEqual(packed.agent.evidence, before.agent.evidence);
  assert.deepEqual(packed.agent.next, before.agent.next);
  assert.ok(projected.content[0].text.length <= reply.content[0].text.length);
  return { before, packed };
}
try {
  for (fixture of ["balanced", "empty", "partial", "research"]) {
    const db = openDatabase(":memory:");
    try {
      const lean = { DB: db.DB, MCP_PROFILE: "lean" };
      const compact = { ...lean, MCP_PROFILE: "compact" };
      const mode = ["empty", "partial"].includes(fixture) ? "fast" : fixture;
      const args = { query, mode, limit: 5 };
      const { before, packed } = check("search_web", (await call(lean, "search_web", args)).result);
      assert.equal(packed.compact_version, 1);
      for (const [index, hit] of before.results.entries())
        for (const key of ["title", "source", "snippet"])
          assert.equal(packed.results[index][key], hit[key]);
      if (fixture === "balanced") {
        await rpc(compact, "tools/list", {}, "");
        for (const WEB_ENABLED of [true, false]) {
          const tools = async (env) => (await rpc({ ...env, WEB_ENABLED }, "tools/list")).result.tools;
          assert.deepEqual(await tools(compact), await tools(lean));
        }
        assert.equal((await call(compact, "admin_remove_document", {})).error.code, -32602);
        assert.equal(
          (await call({ ...compact, WEB_ENABLED: false }, "search_web", args)).error.code,
          -32602,
        );
        const actual = read((await call(compact, "search_web", args)).result);
        assert.equal(actual.compact_version, 1);
        assert.equal(actual.cache_hit, true);
        assert.equal(actual.results.length, 5);
        assert.deepEqual(expandCompact("search_web", actual).results, before.results);
        assert.ok(packed.credits);
        // Same engine can supply different attribution, licence or source URLs.
        const custom = structuredClone(before);
        const [record] = custom.results[0].providers;
        custom.results[0].providers.push(
          { ...record, source: "https://example.org/alternate" },
          { ...record, attribution: "https://example.org/credits" },
          { ...record, license: "different" },
          { ...record, extra: 1 },
        );
        const snapshot = structuredClone(custom);
        const coded = compactData("search_web", custom);
        assert.deepEqual(custom, snapshot);
        const decoded = expandCompact("search_web", coded);
        assert.deepEqual(decoded, snapshot);
        decoded.filters.include.push("fixture");
        assert.deepEqual(expandCompact("search_web", coded), snapshot);
        delete custom.filters;
        assert.equal(compactData("search_web", custom), custom);
      } else if (fixture === "empty") {
        assert.equal(packed.results.length, 0);
        assert.equal(packed.agent.answer.status, "abstain");
      } else if (fixture === "partial") {
        assert.ok(packed.partial && packed.engines.some((e) => e.status === "http_429"));
        const delayed = check(
          "search_web",
          (await call(lean, "search_web", { ...args, fresh: true })).result,
        );
        assert.ok(
          delayed.packed.engines.some(
            (e) =>
              e.status === "local_rate_limit" &&
              e.attempted === false &&
              e.retry_at &&
              e.retry_after_ms > 0,
          ),
        );
      } else {
        assert.equal(packed.agent.answer.status, "extractive");
        const evidence = packed.agent.evidence[packed.agent.answer.evidence_indices[0]];
        assert.ok(evidence.exact_match && evidence.quote.includes(quote));
        const url = evidence.source;
        const extraction = check("extract", (await call(lean, "extract", { url, query })).result);
        assert.equal(extraction.packed.compact_version, 1);
        const extracted = expandCompact(
          "extract",
          read((await call(compact, "extract", { url, query })).result),
        );
        assert.ok(extracted.windows.some((w) => w.text.includes(quote)));
        const verified = read(
          (await call(compact, "verify", { url, quote, previous_hash: extracted.content_hash })).result,
        );
        assert.ok(verified.unchanged && verified.exact_match);
      }
    } finally {
      db.close();
    }
  }
} finally {
  globalThis.fetch = originalFetch;
}

// Overlap after an astral character uses UTF-16 offsets. Preserve gaps,
// nonliteral passage text and disagreeing windows without inventing context.
const example = {
  agent: { evidence: [{ quote: "仮🌗文" }] },
  excerpt: "仮🌗文",
  windows: [
    { start: 0, end: 4, text: "仮🌗文" },
    { start: 3, end: 6, text: "文章例" },
    { start: 8, end: 9, text: "末" },
  ],
  passages: [
    { start: 1, end: 5, excerpt: "🌗文章" },
    { start: 8, end: 9, excerpt: "…末" },
  ],
  sections: { headings: [], tables: [], code: [], math: [], links: [] },
};
const packed = compactData("extract", example);
assert.deepEqual(
  packed.windows.map((w) => w.text),
  ["仮🌗文章例", "末"],
);
assert.equal(packed.passages[0].excerpt, undefined);
assert.equal(packed.passages[1].excerpt, "…末");
assert.deepEqual(expandCompact("extract", packed), example);
example.windows[1].text = "異なる";
assert.equal(compactData("extract", example), example);
const error = { isError: true, content: [{ type: "text", text: "not JSON" }] };
assert.equal(compactResult("search_web", error), error);
console.log(
  "PASS compact MCP round trips, citations, attribution, UTF-16 offsets, retries and visibility.",
);
