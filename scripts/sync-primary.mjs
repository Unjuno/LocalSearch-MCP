// Local only. Start the authenticated loopback service with --web first.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
const args = process.argv.slice(2);
const watch = args.length === 1 && args[0] === "--watch";
if (args.length && !watch) throw Error("Only --watch is supported");
const client = fileURLToPath(new URL("../adapters/local/client.mjs", import.meta.url));
do {
  const p = spawn(process.execPath, [client, "admin_sync_primary"], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  let data = "";
  p.stdout.setEncoding("utf8").on("data", (s) => (data += s));
  const [code] = await once(p, "close");
  try {
    if (code !== 0) throw Error();
    const result = JSON.parse(JSON.parse(data).result.content[0].text);
    console.log(
      JSON.stringify({
        changed: result.changed,
        unchanged: result.unchanged,
        skipped: result.skipped,
        failed: result.failed,
        external_requests: result.external_requests,
      }),
    );
    if (!watch && result.failed) process.exitCode = 1;
  } catch {
    console.error("Refresh unavailable. Check the local server, credentials and --web flag.");
    if (!watch) process.exitCode = 1;
  }
  if (watch) await sleep(6 * 60 * 60 * 1000);
} while (watch);
