// Use the actual LocalSearch fusion and balanced re-ranking code without network or DB.
import { createInterface } from "node:readline";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const base = process.argv[2] ?? fileURLToPath(new URL("../../", import.meta.url));
const { outputFiles } = await build({
  stdin: {
    contents: 'export { fuse } from "./lib/web"; export { rerank } from "./lib/intelligence";',
    resolveDir: base,
  },
  define: { __LOCAL_CATALOG__: JSON.stringify("[]") },
  bundle: true, platform: "node", format: "esm", write: false,
});
const { fuse, rerank } = await import("data:text/javascript;base64," +
  Buffer.from(outputFiles[0].contents).toString("base64"));
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  const { id, query, results } = JSON.parse(line);
  const lists = new Map();
  for (const { engine, url, title, content, position } of results) {
    if (!lists.has(engine)) lists.set(engine, []);
    const hits = lists.get(engine);
    if (hits.length + 1 !== position) throw Error("Nonsequential lane");
    hits.push({ source: url, title, snippet: content });
  }
  const pool = fuse(Array.from(lists, ([engine, hits]) => ({ engine, hits })), 144, "");
  const urls = rerank(query, pool, "balanced").map(item => item.source);
  console.log(JSON.stringify({ id, urls }));
}
