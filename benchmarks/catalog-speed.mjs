// Synthetic service-time measurements only. Use a trusted baseline checkout.
import { build } from "esbuild";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import os from "node:os";
if (!process.argv[2] || !global.gc)
  throw Error("Run with node --expose-gc benchmarks/catalog-speed.mjs PATH_TO_BASELINE");
const baseline = resolve(process.argv[2], "lib/publisher.ts");
const topics = [
  "Fjord",
  "Quartz",
  "Cedar",
  "Kite",
  "Delta",
  "Clay",
  "Stream",
  "Marble",
  "Nectar",
  "Orchid",
  "Maple",
  "Cloud",
  "Prism",
];
const topicsJa = [
  "天文観測",
  "通信規則",
  "画像解析",
  "動物記録",
  "日程変更",
  "電車予約",
  "旅券発行",
  "氷河記録",
  "写真撮影",
  "染料比較",
  "駅前広場",
  "海洋調査",
  "漁業統計",
];
const rows = Array.from({ length: 2000 }, (_, i) => {
  const t = (i * 7) % topics.length;
  const n = i % 47;
  return {
    source:
      "https://host" + (i % 31) + ".example.org/" + topics[t].toLowerCase() + "/log-" + i + "/",
    title:
      i % 2
        ? topicsJa[t] + "の年次資料 " + topicsJa[(t + 3) % topics.length] + " 記録 " + n
        : "Reports on " + topics[t] + " and " + topics[(t + 3) % topics.length] + " period " + n,
    language: i % 2 ? "ja" : "en",
  };
});
const phrases = Array.from({ length: 16 }, (_, i) => {
  const t = (i * 7) % topics.length;
  const label = i % 2 ? topicsJa[t] : topics[t];
  const suffix = String(i % 47);
  return [
    label,
    label + " " + suffix,
    i % 2
      ? label + "の年次資料を見たい"
      : "Please find " + label + " period " + suffix + " reports",
    i % 2 ? label + "の記録を探す" : "Where is the " + label + " portal?",
  ];
}).flat();
const extra = [
  "",
  "👍",
  "...",
  "REports",
  "log",
  "HOST3",
  "Example org",
  "Example Org 1",
  "FJORD fjord",
  "１",
  "調査",
  "年次",
  "Nectar 記録",
  "Reports on Fjord",
  "host5 log-997",
  "Where is the missing entry?",
  "host8 site",
  "テストの資料",
  "資料",
  "年次資料",
  "試験 1",
  "2".repeat(200),
  Array.from({ length: 40 }, (_, i) => i).join(" "),
  "海洋調査の年次資料",
];
const med = (x) => x.toSorted((a, b) => a - b)[Math.floor(x.length / 2)];
const pct95 = (x) => x.toSorted((a, b) => a - b)[Math.floor(x.length * 0.95)];
async function load(path, rows) {
  const result = await build({
    entryPoints: [path],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    define: { __LOCAL_CATALOG__: JSON.stringify(JSON.stringify(rows)) },
  });
  const { publicationSearch } = await import(
    "data:text/javascript;base64," + Buffer.from(result.outputFiles[0].contents).toString("base64")
  );
  return publicationSearch;
}
console.log({
  platform: process.platform,
  version: process.version,
  arch: process.arch,
  icu: process.versions.icu,
  cpu: os.cpus()[0]?.model,
});
for (const size of [36, 2000]) {
  const corpus = rows.slice(0, size);
  const search = [await load(baseline, corpus), await load("lib/publisher.ts", corpus)];
  const cold = [],
    memory = [];
  for (const f of search) {
    global.gc();
    const prior = process.memoryUsage().heapUsed;
    const start = performance.now();
    await f("Marble");
    cold.push(performance.now() - start);
    global.gc();
    memory.push((process.memoryUsage().heapUsed - prior) / 1024);
  }
  for (const q of [...phrases, ...extra]) assert.deepEqual(await search[0](q), await search[1](q));
  const runs = [[], []];
  const reps = 5;
  for (let round = 0; round < reps; round++)
    for (const i of [round % 2, 1 - (round % 2)]) {
      for (const q of phrases) {
        const start = performance.now();
        await search[i](q);
        runs[i].push(performance.now() - start);
      }
    }
  console.log(
    JSON.stringify({
      size,
      phrases: phrases.length,
      cold_ms: cold,
      retained_increase_KiB: memory,
      warmup: phrases.length + extra.length,
      n: runs[0].length,
      median_ms: runs.map(med),
      p95_ms: runs.map(pct95),
      short_ms: runs.map((r) => med(r.filter((_, i) => i % 4 < 2))),
      natural_ms: runs.map((r) => med(r.filter((_, i) => i % 4 >= 2))),
    }),
  );
}
