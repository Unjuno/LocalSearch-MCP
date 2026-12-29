// Exercise the real preparation command in a disposable copy. No live identity.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "manifest-check-"));
const project = "appgprj_" + "0".repeat(16);
const file = join(root, ".openai", "hosting.json");
const expected = { project_id: project, d1: "DB", r2: null, capabilities: ["mcp"] };
const run = () => spawnSync(process.execPath, ["scripts/prepare-sites.mjs", "--project-id", project], {
  cwd: root, encoding: "utf8",
});
try {
  mkdirSync(join(root, ".openai"));
  mkdirSync(join(root, "scripts"));
  cpSync("scripts/prepare-sites.mjs", join(root, "scripts/prepare-sites.mjs"));
  // Only the manifest contract is under test. CI builds the actual Worker separately.
  writeFileSync(join(root, "build.mjs"), `
    import {mkdirSync,writeFileSync} from 'node:fs';
    mkdirSync('dist/notices',{recursive:true});
    writeFileSync('dist/sites.js','export default {}');
  `);
  for (const bad of [
    { project_id: "appgprj_" + "1".repeat(16) },
    { ...expected, d1: "OTHER" },
    { ...expected, capabilities: ["mcp", "other"] },
    { ...expected, static: { directory: "dist" } },
  ]) {
    writeFileSync(file, JSON.stringify(bad));
    const r = run();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /manifest differs/);
    assert.equal(readFileSync(file, "utf8"), JSON.stringify(bad));
  }
  writeFileSync(file, JSON.stringify({ project_id: project }));
  for (let i = 0; i < 2; i++) {
    const r = run();
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), expected);
  }
  console.log("PASS fresh Site identity, repeat packaging and incompatible manifest preservation.");
} finally {
  rmSync(root, { recursive: true, force: true });
}
