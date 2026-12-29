import { build } from "esbuild";
import { mkdir, writeFile, copyFile, lstat, readFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { validateCatalog } from "./lib/catalog.ts";

process.chdir(dirname(fileURLToPath(import.meta.url)));
// dist is disposable. Discard stale chunks even if a later catalog validation fails.
await rm("dist", { recursive: true, force: true });
const flags = process.argv.slice(2);
if (flags.some(f=>!["--catalog","--empty-catalog"].includes(f)) || new Set(flags).size!==flags.length || flags.length>1) throw Error("Expected --catalog, --empty-catalog or no flags");
let rows = flags.includes("--empty-catalog") ? [] : validateCatalog(JSON.parse(await readFile("data/starter-catalog.json","utf8")));
if (flags.includes("--catalog")) {
  const name = "catalog.local.json";
  const stats = await lstat(name);
  if (!stats.isFile() || stats.size > 1048576) throw Error("Expected a regular file of at most 1 MiB");
  rows = validateCatalog([...rows,...validateCatalog(JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(await readFile(name))))]);
}
console.log("Local catalog entries:", rows.length);
const result = await build({
  define: { __LOCAL_CATALOG__: JSON.stringify(JSON.stringify(rows)) },
  entryPoints: {index:"worker/index.ts", sites:"worker/sites.ts"}, outdir: "dist", write: false, metafile: true,
  bundle: true, splitting: true, format: "esm", target: "es2022",
  platform: "browser", conditions: ["workerd", "worker"], legalComments: "eof",
});
for (const key of Object.keys(result.metafile.inputs)) {
  const path = key.replaceAll("\\", "/");
  if (!/^(worker\/(?:index|sites)\.ts|lib\/[a-z-]+\.ts|lib\/weights\.json|(?:.*\/)?node_modules\/unpdf\/dist\/[a-zA-Z0-9_.-]+\.mjs)$/.test(path))
    throw new Error("Unexpected module: " + key);
}
await mkdir("dist/notices", {recursive: true});
for (const file of result.outputFiles) await writeFile(file.path, file.contents);
const base = dirname(fileURLToPath(import.meta.resolve("unpdf")));
await copyFile(join(base, "../LICENSE"), "dist/notices/LICENSE_UNPDF");
for (const suffix of ["BROTLI", "JBIG2", "OPENJPEG", "PDFJS", "PDFJS_JBIG2",
                      "PDFJS_OPENJPEG", "PDFJS_QCMS", "QCMS"]) {
  const name = "LICENSE_" + suffix;
  await copyFile(join(base, "licenses", name), join("dist/notices", name));
}
console.log("Worker build OK", result.outputFiles.length, "files");
