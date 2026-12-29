// Simulated transport only. No credentials, real provider traffic or live state.
import { build } from "esbuild";
import { openDatabase } from "../adapters/local/database.mjs";
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
if (!process.argv[2]) throw Error("Supply a trusted baseline checkout");
globalThis.fetch = () => {
  throw Error("External network disabled");
};
const query = "timber conservatory memberships";
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const limits = [10, 6, 3, 1];
async function load(root) {
  const { outputFiles } = await build({
    entryPoints: [resolve(root, "lib/web.ts")],
    bundle: true,
    write: false,
    platform: "node",
    target: "node24",
    format: "esm",
    define: { __LOCAL_CATALOG__: JSON.stringify("[]") },
  });
  const { searchWeb } = await import(
    "data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64")
  );
  return searchWeb;
}
async function trial(searchWeb, mode, check) {
  const db = openDatabase(":memory:");
  try {
    let calls = 0;
    const fake = async (input) => {
      calls++;
      const u = new URL(input);
      await delay(75);
      const rows = Array.from({ length: 10 }, (_, i) => ({
        url: "https://host" + i + ".example.org/garden",
        title: query + " at location " + i,
        snippet: "Admission tickets and directions for garden " + i,
      }));
      if (u.hostname === "freeserp.ai")
        return Response.json({ ok: true, index: "web", results: rows });
      if (u.hostname === "api.mwmbl.org") return Response.json(rows);
      return Response.json({ results: [] });
    };
    const start = performance.now();
    const responses = await Promise.all(
      limits.map(async (limit, i) => {
        if (i) await delay(15);
        return searchWeb({ DB: db.DB }, "fixture", { query, limit, mode }, fake);
      }),
    );
    const elapsed = Math.round(performance.now() - start);
    const used = await db.DB.prepare("SELECT sum(count) AS c FROM web_quota").first("c");
    const leases = await db.DB.prepare("SELECT count(*) c FROM web_cache WHERE slot>=384").first(
      "c",
    );
    assert.equal(leases, 0);
    assert.equal(calls, used);
    const stats = { mode, elapsed, calls, counts: responses.map((x) => x.results.length) };
    if (check) {
      assert.ok(responses[0].results.length);
      for (const [i, r] of responses.entries()) {
        assert.deepEqual(
          r.results.map((x) => x.source),
          responses[0].results.slice(0, limits[i]).map((x) => x.source),
        );
        if (i) assert.equal(r.external_requests, 0);
      }
      for (const args of [
        { owner: "different" },
        { fresh: true },
        { query: query + " weather" },
        { category: "academic" },
      ]) {
        const { owner = "fixture", ...rest } = args;
        const next = await searchWeb(
          { DB: db.DB },
          owner,
          { query, limit: 2, mode, ...rest },
          fake,
        );
        assert.ok(!next.cache_hit);
      }
    }
    return stats;
  } finally {
    db.close();
  }
}
const versions = await Promise.all([load(process.argv[2]), load(".")]);
for (const mode of ["fast", "balanced"]) {
  const samples = [[], []];
  for (let round = 0; round < 5; round++) {
    for (const i of [round % 2, 1 - (round % 2)]) {
      samples[i].push(await trial(versions[i], mode, i === 1 && round === 0));
    }
  }
  for (const [i, list] of samples.entries()) {
    const ms = list.map((s) => s.elapsed).sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        mode,
        version: i ? "new" : "baseline",
        median_ms: ms[2],
        range_ms: [ms[0], ms.at(-1)],
        calls: list.map((s) => s.calls),
        counts: list.map((s) => s.counts),
      }),
    );
  }
}
