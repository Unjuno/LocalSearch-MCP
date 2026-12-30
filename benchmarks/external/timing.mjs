// Offline differential timing for the actual balanced reranker. Input is the
// same label-free stream as replay.mjs. Only aggregate timings leave stdout.
import { createInterface } from "node:readline";
import { build } from "esbuild";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

async function load(root) {
  const { outputFiles } = await build({
    stdin: {
      contents: 'export { fuse } from "./lib/web"; export { rerank } from "./lib/intelligence";',
      resolveDir: root,
    },
    define: { __LOCAL_CATALOG__: JSON.stringify("[]") },
    bundle: true, platform: "node", format: "esm", write: false,
  });
  return import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
}

function inputs(results) {
  const lists = new Map();
  for (const { engine, url, title, content, position } of results) {
    if (!lists.has(engine)) lists.set(engine, []);
    const hits = lists.get(engine);
    if (position !== hits.length + 1) throw Error();
    hits.push({ source: url, title, snippet: content });
  }
  return Array.from(lists, ([engine, hits]) => ({ engine, hits }));
}

function summarize(times) {
  const sorted = times.toSorted((a, b) => a - b);
  return [0.5, 0.95].map(f => sorted[Math.ceil(sorted.length * f) - 1]);
}

async function main() {
  if (!process.argv[2]) throw Error();
  const baseline = await load(resolve(process.argv[2]));
  const candidate = await load(fileURLToPath(new URL("../../", import.meta.url)));
  const versions = [baseline, candidate];
  const repeat = Number(process.argv[3] ?? 3);
  if (!Number.isSafeInteger(repeat) || repeat < 1 || repeat > 50) throw Error();
  const times = versions.map(() => Array.from({ length: repeat }, () => []));
  let n = 0, documents = 0;
  // Both engines see the same freshness clock. performance.now stays monotonic.
  Date.now = () => Date.UTC(2026, 11, 30);
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const { query, results } = JSON.parse(line);
    const pools = versions.map(v => v.fuse(inputs(results), 144, ""));
    if (JSON.stringify(pools[0]) !== JSON.stringify(pools[1])) throw Error();
    const rank = i => versions[i].rerank(query, pools[i], "balanced");
    if (n === 0) {
      for (let i = 0; i < 16; i++) rank(i % 2);
    }
    let expected;
    for (let pass = 0; pass < repeat; pass++) {
      const first = (n + pass) % 2;
      for (const i of [first, 1 - first]) {
        const start = performance.now();
        const out = rank(i);
        times[i][pass].push(performance.now() - start);
        const serialized = JSON.stringify(out);
        expected ??= serialized;
        if (serialized !== expected) throw Error();
      }
    }
    documents += pools[0].length;
    n++;
  }
  if (!n) throw Error();
  const stats = times.map(arm => ({ all: summarize(arm.flat()), by_repeat: arm.map(summarize) }));
  console.log(JSON.stringify({ n, documents, repeat, differences: 0, unit: "ms", quantiles: [0.5, 0.95],
    baseline: stats[0], candidate: stats[1] }));
}

main().catch(() => {
  console.error("Incomplete differential or unequal output. Timings withheld.");
  process.exitCode = 1;
});
