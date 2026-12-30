// Synthetic, offline regression fixtures for the shared Web ranker.
import assert from "node:assert/strict";
import { build } from "esbuild";

const compiled = await build({
  entryPoints: ["lib/intelligence.ts"],
  bundle: true, write: false, platform: "browser", target: "es2022", format: "esm",
});
const { planQuery, rerank } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);

// Prefer longer overlapping aliases. Latin-only labels require boundaries,
// even though mixed labels can start or end inside a Latin identifier.
assert.deepEqual(planQuery("東京都 京都市 日本語 日本 速報 最新版").concepts,
  ["Tokyo", "Kyoto", "Japanese", "Japan", "news", "latest version"]);
assert.deepEqual(planQuery("search engines full-text search large language models llms").concepts,
  ["search engine", "full text search", "LLM"]);
assert.deepEqual(planQuery("XAI AI9 AI_AI myweb検索prefix 生成AIx").concepts,
  ["web search", "generative AI"]);
assert.deepEqual(planQuery("AI生成AIxWEB検索news").concepts,
  ["AI", "generative AI", "web search", "news"]);
assert.equal(planQuery("ＷＥＢ検索 生成ＡＩに関する論文").expanded, "web search generative AI paper");

function item(id, title, snippet = "", source = "https://demo.example/" + id, score = 1) {
  return { id, title, snippet, source, providers: [{ engine: "fixture", rank: id }], score };
}
const pool = [
  item(1, "推論と量子化の方法 | Demo", "inference quantization 量子化 論文"),
  item(2, "[v1.2] 推論と量子化の方法 — Gazette", "量子化 研究"),
  item(3, "Quantisation inference research", "quantized quantization quantisation", "https://manual.demo.example/"),
  item(4, "Empty", "無関係", "bad URL"),
];
const original = structuredClone(pool);
const rank = mode => rerank("量子化と推論の研究", pool, mode);
// Scores from 7579489. Sparse labels are deduplicated by concept, but
// different aliases of the same concept can have different neural weights.
const deep = rank("deep");
assert.deepEqual(deep.map(({ id, score, signals: s }) =>
  [id, score, s.bm25, s.variant, s.cosine, s.neural, s.neural_weight, s.diversity]), [
  [2, 0.673603, 0.137016, 0, 1, 1, 0.04, 0],
  [3, 0.569504, 0, 0.225026, 0.816497, 0.84178, 0.04, 0.05],
  [1, 0.389212, 0.104448, 0.139173, 0.666667, 0.823578, 0.04, 0.365],
  [4, 0.069984, 0, 0, 0, 0, 0, 0],
]);
assert.deepEqual(rank("research"), deep);
assert.deepEqual(rank("balanced").map(x => x.signals.diversity), [0, 0.05, 0.33, 0]);
assert.ok(rank("fast").every(x => x.signals.diversity === 0 && x.signals.cosine === 0));
assert.deepEqual(pool, original);

// Equal rounded scores still break ties by raw score, then original index.
const ties = [0.99999994, 1, 1].map((score, id) => item(id, "sample duplicate title", "", undefined, score));
assert.deepEqual(rerank("sample", ties, "FAST").map(x => [x.id, x.score]),
  [[1, 0.881352], [2, 0.881352], [0, 0.881352]]);

// Foreign-topic coverage can include implicit currency codes absent in the query.
const rates = [item(1, "rates", "JPY usd")];
assert.equal(rerank("日誌 ABC exchange rates 円 ドル", rates, "balanced")[0].signals.coverage, 0.48312);

// A later item can be the final publication or the undated parent.
const documents = [
  item(1, "lunar draft", "", "https://blog.demo.example/p/2003"),
  item(2, "lunar approved", "", "https://demo.example/"),
  item(3, "lunar draft", "", "https://blog.demo.example/p/"),
  item(4, "lunar final", "", "https://outside.example/20011005/report"),
];
const signals = q => rerank(q, documents, "balanced").sort((a, b) => a.id - b.id).map(x => x.signals);
assert.deepEqual(signals("lunar").map(x => x.url_penalty), [0.38, 0, 0.35, 0]);
assert.deepEqual(signals("lunar draft").map(x => x.url_penalty), [0.38, 0, 0, 0]);
assert.deepEqual(signals("lunar 2001").map(x => x.year), [0, 0, 0, 0.05]);
assert.deepEqual(signals("lunar latest").map(x => x.stale), [1, 0, 0, 1]);
assert.equal(rerank("lunar", [documents[0]], "balanced")[0].signals.url_penalty, 0);
console.log("Web rerank regression fixtures passed");
