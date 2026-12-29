// Simulated Sites identity, private in-memory state and fake providers only.
import assert from "node:assert/strict";
import { openDatabase } from "../adapters/local/database.mjs";
import sites from "../dist/sites.js";
import { leanResult, leanTools } from "../lib/lean.ts";

const db = openDatabase(":memory:");
const full = { DB: db.DB };
const lean = { ...full, MCP_PROFILE: "lean" };
const offline = { ...lean, WEB_ENABLED: false };
const rpc = async (env, method, params = {}, subject = "fixture-A") => {
  const response = await sites.fetch(new Request("https://fixture.invalid/mcp", {
    method: "POST",
    headers: { "oai-authenticated-user-id": subject },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }), env);
  assert.equal(response.status, subject ? 200 : 401);
  return response.json();
};
const call = (env, name, args, subject) =>
  rpc(env, "tools/call", { name, arguments: args }, subject);
const data = ({ result }) => {
  assert.ok(result && !result.isError);
  assert.equal(result.content.length, 1);
  return JSON.parse(result.content[0].text);
};
const list = async (env) => (await rpc(env, "tools/list")).result.tools;

const url = "https://example.org/quartz";
const query = "What does the fictional quartz relay display?";
const quote = "The fictional quartz relay displays an alternating light while recording.";
const rows = [
  { url, title: "Fictional quartz relay display", snippet: "Status of the quartz relay." },
  { url: url + "/guide", title: "Quartz relay guide", snippet: "More display details." },
];
const originalFetch = globalThis.fetch;
let requests = 0;
let fixture = "ok";
globalThis.fetch = async (input) => {
  requests++;
  const u = new URL(input);
  if (u.hostname === "cloudflare-dns.com")
    return Response.json({
      Status: 0,
      Answer: u.searchParams.get("type") === "A" ? [{ type: 1, data: "8.8.8.8" }] : [],
    });
  if (u.hostname === "example.org") {
    if (u.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
    return new Response(quote + " The guide describes a made-up display for demonstrating search and retrieval.");
  }
  const results = fixture === "empty" ? [] : rows;
  if (u.hostname === "freeserp.ai") {
    if (fixture === "partial") return new Response(null, { status: 429 });
    return Response.json({ ok: true, index: "web", results });
  }
  if (u.hostname === "api.mwmbl.org") return Response.json(results);
  return Response.json({ results: [] });
};

try {
  await rpc(lean, "tools/list", {}, "");
  const original = await list(full);
  const available = await list(lean);
  assert.equal(original.length, 20);
  assert.equal(available.length, 8);
  assert.deepEqual(available, leanTools(original));
  assert.deepEqual(await list(offline), leanTools(original, false));
  assert.ok(available.every((t) => !t.outputSchema && t.annotations.readOnlyHint));
  for (const tool of available) {
    const source = original.find((x) => x.name === tool.name);
    assert.deepEqual(source.annotations, tool.annotations);
    for (const field of Object.values(source.inputSchema.properties)) delete field.description;
    assert.deepEqual(tool.inputSchema, source.inputSchema);
  }
  assert.doesNotMatch((await rpc(offline, "initialize")).result.instructions, /search_web/);
  for (const name of ["admin_remove_document", "research", "research_resume"])
    assert.equal((await call(lean, name, {})).error.code, -32602);
  assert.equal((await call(offline, "search_web", { query })).error.code, -32602);
  assert.equal((await call(lean, "search_web", { query, limit: 11 })).result.isError, true);
  const local = data(await call(lean, "search_local", { query: "初期索引" }));
  const first = local.results[0];
  const doc = data(await call(lean, "read_document", { id: first.id }));
  assert.ok(first.snippet.includes(doc.body.slice(first.snippet_start, first.snippet_end)));
  assert.equal(requests, 0);

  const args = { query, mode: "fast" };
  const complete = await call(full, "search_web", args);
  assert.deepEqual(complete.result.structuredContent, data(complete));
  const before = data(complete);
  assert.equal(before.partial, false);
  assert.equal(before.results.length, 2);
  const projected = leanResult("search_web", before);
  assert.deepEqual(before, data(complete)); // no mutation of the full result
  assert.ok(JSON.stringify(projected).length < JSON.stringify(complete.result).length / 2);
  const sent = requests;
  const leanReply = await call(lean, "search_web", args);
  assert.equal(leanReply.result.structuredContent, undefined);
  const after = data(leanReply);
  assert.equal(after.cache_hit, true);
  assert.equal(requests, sent);
  assert.deepEqual(after.agent, before.agent);
  assert.ok(after.agent.next.length);
  assert.ok(after.agent.next.every((step) => available.some((t) => t.name === step.tool)));
  assert.equal(after.results.length, before.results.length);
  for (const [i, hit] of after.results.entries()) {
    const source = before.results[i];
    for (const key of ["title", "source", "snippet"]) assert.equal(hit[key], source[key]);
    assert.deepEqual(hit.providers.map((p) => ({ source: hit.source, ...p })), source.providers);
  }
  assert.equal((await call(lean, "read_web_page", { url }, "fixture-B")).result.isError, true);
  assert.equal(requests, sent);
  const step = after.agent.next[0];
  const passage = data(await call(lean, step.tool, step.arguments));
  assert.ok(passage.windows.some((w) => w.text.includes(quote)));
  const checked = data(await call(lean, "verify", {
    url: step.arguments.url, quote, previous_hash: passage.content_hash,
  }));
  assert.ok(checked.exact_match && checked.unchanged);
  const page = data(await call(lean, "read_web_page", { url: step.arguments.url }));
  assert.equal(page.text.slice(checked.start, checked.end), quote);

  // The success, empty and partial cases each start cold.
  for (fixture of ["empty", "partial", "research"]) {
    const cold = openDatabase(":memory:");
    const env = { ...lean, DB: cold.DB };
    try {
      const output = data(await call(env, "search_web", {
        query, mode: fixture === "research" ? "research" : "fast",
      }));
      if (fixture === "empty") {
        assert.equal(output.partial, false);
        assert.equal(output.results.length, 0);
        assert.equal(output.agent.status, "no_results");
        assert.equal(output.agent.answer.status, "abstain");
      } else if (fixture === "partial") {
        assert.ok(output.partial && output.results.length);
        assert.ok(output.engines.some((r) => r.status === "http_429" && r.attempted));
        const delayed = data(await call(env, "search_web", { ...args, fresh: true }));
        assert.ok(delayed.engines.some((r) => r.engine === "freeserp" && !r.attempted &&
          r.status === "local_rate_limit" && r.retry_at && r.retry_after_ms > 0));
      } else {
        assert.equal(output.agent.answer.status, "extractive");
        const evidence = output.agent.evidence[output.agent.answer.evidence_indices[0]];
        assert.equal(evidence.quote, output.agent.answer.text);
        assert.ok(evidence.quote.includes(quote) && evidence.exact_match);
        assert.ok(evidence.content_hash && evidence.retrieved_at && evidence.source);
      }
    } finally {
      cold.close();
    }
  }
  console.log("PASS lean MCP profile, visibility, source and evidence fidelity, provider failure and retry handling.");
} finally {
  globalThis.fetch = originalFetch;
  db.close();
}
