// Compare built checkouts. Only aggregate results go to stdout.
// Each server receives documents and queries separately, never the labels.
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { text } from "node:stream/consumers";
import { createHash } from "node:crypto";

function check(ok) {
  if (!ok) throw Error("Evaluation invariant failed");
}
async function launch(root, ablate) {
  const state = await mkdtemp(join(tmpdir(), "local-retrieval-"));
  const child = spawn(process.execPath, ["adapters/local/server.mjs"], {
    cwd: root,
    stdio: ["ignore", "pipe", "ignore"],
    env: {
      LOCALSEARCH_ABLATION: ablate ? "1" : "0",
      LOCALSEARCH_PORT: "0",
      LOCALSEARCH_STATE: state,
    },
  });
  const done = once(child, "exit");
  async function stop() {
    if (child.exitCode === null && !child.signalCode) child.kill();
    await done;
    await rm(state, { recursive: true, force: true });
  }
  try {
    const [line] = await Promise.race([
      once(child.stdout, "data"),
      done.then(() => {
        throw Error("Start failed");
      }),
      new Promise((_, reject) => setTimeout(() => reject(Error("Start timeout")), 10000).unref()),
    ]);
    const { mcp, external_web } = JSON.parse(String(line));
    check(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(mcp) && external_web === false);
    const token = (await readFile(join(state, "owner.token"), "utf8")).trim();
    let id = 0;
    async function call(name, args = {}) {
      const response = await fetch(mcp, {
        method: "POST",
        redirect: "error",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: ++id,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      });
      const { result } = await response.json();
      check(response.ok && result && !result.isError);
      return JSON.parse(result.content[0].text);
    }
    function logicalBytes() {
      const db = new DatabaseSync(join(state, "search.sqlite"), { readOnly: true });
      try {
        return (
          db.prepare("PRAGMA page_count").get().page_count *
          db.prepare("PRAGMA page_size").get().page_size
        );
      } finally {
        db.close();
      }
    }
    return { stop, call, logicalBytes };
  } catch (e) {
    await stop();
    throw e;
  }
}

function quantile(times, fraction) {
  return Number(
    [...times].sort((a, b) => a - b)[Math.ceil(times.length * fraction) - 1].toFixed(3),
  );
}
function summarize(rows) {
  const hits = rows.filter((r) => r.rank > 0);
  const ms = rows.flatMap((r) => r.times);
  const hasAnswers = rows.every((r) => r.excerpt !== null);
  return {
    n: rows.length,
    hit1: rows.filter((r) => r.rank === 1).length,
    hit5: hits.length,
    sufficient: rows.filter((r) => r.sufficient).length,
    mrr5: Number((hits.reduce((sum, r) => sum + 1 / r.rank, 0) / rows.length).toFixed(5)),
    ...(hasAnswers
      ? {
          excerpt1: rows.filter((r) => r.rank === 1 && r.excerpt).length,
          excerpt5: rows.filter((r) => r.excerpt).length,
        }
      : {}),
    median_ms: quantile(ms, 0.5),
    p95_ms: quantile(ms, 0.95),
  };
}
async function run() {
  const [split = "final", baseline, ablation] = process.argv.slice(2);
  check(["dev", "final"].includes(split));
  check(!ablation || (ablation === "--ablate" && !!baseline));
  const raw = await text(process.stdin);
  const { docs, queries, negatives = [] } = JSON.parse(raw);
  const documents = new Map(docs.map((d) => [d.source, d.body.trim()]));
  const selected = queries.filter((q) => (q.split ?? "final") === split);
  check(documents.size === docs.length && selected.length > 0);
  for (const q of selected) {
    check(
      documents.has(q.source) &&
        (!("answer" in q) || (q.answer && documents.get(q.source).includes(q.answer))),
    );
  }
  const roots = baseline ? [resolve(baseline), process.cwd()] : [process.cwd()];
  const arms = ablation
    ? ["baseline", "bm25f", "semantic", "fusion", "auto"]
    : baseline
      ? ["baseline", "auto"]
      : ["auto"];
  const servers = [];
  const runs = [];
  const ingestion = [];
  const rounds = 4;
  try {
    for (const root of roots) {
      const server = await launch(root, ablation && root === process.cwd());
      servers.push(server);
      const { call } = server;
      check((await call("index_stats")).mine === 0);
      const write = [];
      for (const { title, body, source } of docs) {
        const start = performance.now();
        check((await call("admin_index_document", { title, body, source })).created);
        write.push(performance.now() - start);
      }
      ingestion.push({
        build: baseline && servers.length === 1 ? "baseline" : "candidate",
        median_ms: quantile(write, 0.5),
        p95_ms: quantile(write, 0.95),
        logical_bytes: server.logicalBytes(),
      });
      check((await call("index_stats")).mine === docs.length);
    }
    for (const arm of arms) runs.push({ arm, rows: [], empty: 0, confident: 0 });
    const host = (j) => (arms[j] === "baseline" ? servers[0] : servers.at(-1));
    const options = (j) => (["baseline", "auto"].includes(arms[j]) ? {} : { ranking: arms[j] });
    for (let pass = 0; pass < rounds; pass++) {
      for (let i = 0; i < selected.length; i++) {
        const { query, source, answer, lang, group } = selected[i];
        const order = [...arms.keys()].map((j) => (j + i) % arms.length);
        if ((pass + i) % 2) order.reverse();
        for (const j of order) {
          const { call } = host(j);
          const start = performance.now();
          const { results, external_requests, sufficient } = await call("search_local", {
            query,
            limit: 5,
            mine: true,
            ...options(j),
          });
          const ms = performance.now() - start;
          check(external_requests === 0 && results.length <= 5);
          const rank = results.findIndex((x) => x.source === source) + 1;
          const excerpt =
            answer === undefined ? null : !!rank && results[rank - 1].snippet.includes(answer);
          if (!pass) {
            if (rank) {
              const hit = results[rank - 1];
              const doc = await call("read_document", { id: hit.id });
              if ("snippet_start" in hit) {
                const a = hit.snippet_start,
                  b = hit.snippet_end;
                check(
                  Number.isInteger(a) &&
                    Number.isInteger(b) &&
                    a >= 0 &&
                    b <= doc.body.length &&
                    b > a &&
                    b - a <= 190,
                );
                check(
                  hit.snippet ===
                    (a ? "…" : "") + doc.body.slice(a, b) + (b < doc.body.length ? "…" : ""),
                );
              }
              check(
                doc.source === source &&
                  doc.body === documents.get(source) &&
                  doc.body.includes(hit.snippet.replace(/^…|…$/g, "")),
              );
            }
            runs[j].rows.push({ rank, excerpt, lang, group, sufficient, times: [] });
          }
          const row = runs[j].rows[i];
          check(row.rank === rank && row.excerpt === excerpt);
          row.times.push(ms);
        }
      }
    }
    for (const j of arms.keys()) {
      const { call } = host(j);
      for (const { query } of negatives) {
        const r = await call("search_local", { query, limit: 5, mine: true, ...options(j) });
        check(r.external_requests === 0);
        if (!r.results.length) runs[j].empty++;
        if (r.sufficient) runs[j].confident++;
      }
    }
  } finally {
    await Promise.all(servers.map((s) => s.stop()));
  }
  const summary = runs.map(({ arm, rows, empty, confident }) => {
    const result = { arm, all: summarize(rows) };
    for (const group of ["same", "cross"]) {
      const sub = rows.filter((r) => r.group === group);
      if (sub.length) result[group] = summarize(sub);
    }
    for (const lang of ["ja", "en"]) {
      const sub = rows.filter((r) => r.lang === lang);
      if (sub.length && sub.length < rows.length) result[lang] = summarize(sub);
    }
    if (negatives.length)
      result.unrelated = { n: negatives.length, no_results: empty, sufficient: confident };
    return result;
  });
  const paired = {};
  if (runs.length >= 2) {
    const before = runs[0],
      after = runs.at(-1);
    for (const [metric, fn] of Object.entries({
      hit1: (r) => r.rank === 1,
      hit5: (r) => r.rank > 0,
      excerpt5: (r) => r.excerpt,
    })) {
      if (metric === "excerpt5" && before.rows.some((r) => r.excerpt === null)) continue;
      paired[metric] = { gained: 0, lost: 0 };
      before.rows.forEach((r, i) => {
        const was = fn(r),
          now = fn(after.rows[i]);
        if (was !== now) paired[metric][now ? "gained" : "lost"]++;
      });
    }
  }
  console.log(
    JSON.stringify(
      {
        sha256: createHash("sha256").update(raw).digest("hex"),
        docs: docs.length,
        split,
        rounds,
        ingestion,
        summary,
        paired,
      },
      null,
      2,
    ),
  );
}
run().catch(() => {
  console.error("Evaluation failed. Verify input schema, builds and local server availability.");
  process.exitCode = 1;
});
