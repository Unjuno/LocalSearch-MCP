// Upgrade a disposable v1 database and exercise authenticated, scoped MCP writes.
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "../adapters/local/database.mjs";
import worker from "../dist/sites.js";
const base = mkdtempSync(join(tmpdir(), "fields-"));
const path = join(base, "old.sqlite");
const v1 = new DatabaseSync(path);
v1.exec(readFileSync("migrations/0001_init.sql", "utf8"));
v1.exec("PRAGMA user_version=1");
for (let i = 1; i <= 11; i++) {
  v1.prepare("INSERT INTO docs(id,owner,title,body,source,stamp,digest) VALUES(?,?,?,?,?,?,?)").run(
    i,
    "sites:scope",
    "Archive",
    "Blue archive " + i,
    "old entry",
    "2026",
    String(i),
  );
  v1.prepare("INSERT INTO postings(rowid,title,body) VALUES(?,?,?)").run(
    i,
    "archive",
    "blue archive " + i,
  );
}
v1.close();
let store = openDatabase(path);
let ablate = false;
const rpc = async (name, args = {}, who = "scope") => {
  const response = await worker.fetch(
    new Request("https://example.invalid/mcp", {
      method: "POST",
      headers: { "oai-authenticated-user-id": who },
      body: JSON.stringify({
        id: 1,
        jsonrpc: "2.0",
        method: "tools/call",
        params: { name, arguments: args },
      }),
    }),
    { DB: store.DB, WEB_ENABLED: false, ABLATION: ablate },
  );
  const { result } = await response.json();
  if (!result || result.isError) throw Error("Rejected " + name);
  return JSON.parse(result.content[0].text);
};
const find = async (query, ranking = "auto", who = "scope") =>
  (await rpc("search_local", { query, ranking, mine: true }, who)).results;
try {
  assert.equal((await rpc("index_stats")).pending_reindex, 11);
  await assert.rejects(find("blue", "bm25f"));
  assert.deepEqual(await find("blue"), await find("blue", "classic"));
  assert.ok((await find("blue archive absent terms longer search")).length);
  ablate = true;
  assert.ok((await find("blue", "bm25f")).length);
  assert.equal((await rpc("admin_reindex")).remaining, 3);
  assert.equal((await rpc("admin_reindex")).remaining, 0);
  assert.equal((await rpc("admin_reindex")).updated, 0);
  assert.equal((await rpc("read_document", { id: 4 })).body, "Blue archive 4");
  assert.ok((await find("blue", "bm25f")).length);
  await assert.rejects(rpc("admin_sync_primary"));
  const counts = await rpc("admin_index_document", {
    title: "Blue blue 1",
    body: "Blue 1 1 1",
    source: "Count",
  });
  const counted = await store.DB.prepare(
    "SELECT term,title_tf,body_tf FROM field_terms WHERE doc=? AND term IN ('blue','1') ORDER BY term",
  )
    .bind(counts.id)
    .all();
  assert.deepEqual(
    counted.results.map((row) => [row.term, row.title_tf, row.body_tf]),
    [
      ["1", 1, 3],
      ["blue", 2, 1],
    ],
  );
  await rpc("admin_remove_document", { id: counts.id });
  const doc = {
    title: "Alpine",
    source: "Record",
    body: "Polar telescope observatory",
    key: "one",
  };
  const create = await rpc("admin_index_document", doc);
  assert.equal(create.status, "created");
  const stable = await rpc("admin_index_document", doc);
  assert.equal(stable.status, "unchanged");
  assert.equal(stable.id, create.id);
  assert.equal((await find("observatory", "bm25f"))[0].id, create.id);
  const updated = { ...doc, body: "Cobalt glacier weather report", expected_revision: 1 };
  const changed = await rpc("admin_index_document", updated);
  assert.equal(changed.status, "updated");
  assert.equal(changed.id, create.id);
  assert.equal(changed.revision, 2);
  const conflict = await rpc("admin_index_document", { ...doc, expected_revision: 1 });
  assert.equal(conflict.status, "conflict");
  for (const rank of ["classic", "bm25f", "fusion"]) {
    assert.equal((await find("observatory", rank)).length, 0);
    assert.equal((await find("cobalt", rank))[0].id, create.id);
    assert.equal((await find("cobalt", rank, "other")).length, 0);
  }
  assert.equal((await find("天気"))[0].id, create.id);
  assert.equal((await find("天気", "semantic"))[0].id, create.id);
  assert.equal((await find("天気", "semantic", "other")).length, 0);
  assert.equal((await rpc("admin_remove_document", { id: create.id }, "other")).deleted, false);
  const bilingual = await rpc("admin_index_document", {
    title: "便覧",
    source: "市報",
    body: "行事の案内。".repeat(50) + "天気予報のお知らせ。",
  });
  const entry = (await find("weather")).find((hit) => hit.id === bilingual.id);
  assert.equal(entry.guide, 0);
  assert.ok(entry.snippet.includes("天気予報") && entry.snippet_start > 0);
  assert.deepEqual(await find("archive"), await find("archive", "classic"));
  const long = "weather archive unknown missing additional items";
  const baseline = await find(long, "classic");
  const extended = await find(long);
  assert.deepEqual(extended.slice(0, 3), baseline.slice(0, 3));
  assert.ok(extended.slice(0, 5).some((x) => x.id === bilingual.id));
  assert.equal(new Set(extended.map((x) => x.id)).size, extended.length);
  for (const limit of [1, 3, 4, 5, 7]) {
    const result = await rpc("search_local", { query: long, mine: true, limit });
    assert.deepEqual(result.results, extended.slice(0, limit));
  }
  assert.ok((await rpc("admin_remove_document", { id: bilingual.id })).deleted);
  const writes = await Promise.all(
    ["first", "second"].map((body) =>
      rpc("admin_index_document", { ...doc, body, expected_revision: 2 }),
    ),
  );
  assert.deepEqual(writes.map((x) => x.status).sort(), ["conflict", "updated"]);
  store.close();
  store = openDatabase(path);
  const actual = await rpc("read_document", { id: create.id });
  assert.equal(actual.revision, 3);
  assert.equal((await find(actual.body, "bm25f"))[0].id, actual.id);
  assert.equal((await rpc("admin_remove_document", { id: create.id })).deleted, true);
  assert.equal((await find(actual.body, "bm25f")).length, 0);
  assert.equal((await find(actual.body, "classic")).length, 0);
  assert.equal((await rpc("index_stats")).mine, 11);
  assert.equal(
    await store.DB.prepare("SELECT COUNT(*) n FROM field_terms WHERE doc=?")
      .bind(create.id)
      .first("n"),
    0,
  );
  // The first five lexical hits repeat in the concept pool. The sixth
  // lexical hit is still eligible for promotion, even at short limits.
  const ids = [];
  const translated = "資料".repeat(115) + "㍿の天気。";
  for (let i = 0; i < 8; i++) {
    const item = await rpc("admin_index_document", {
      title: i < 6 ? "Weather" : "便覧",
      body: i < 6 ? "Weather notes" : translated,
      source: "Merge " + i,
    }, "merge");
    ids.push(item.id);
  }
  const query = "weather amber bronze cyan ivory";
  const expected = [0, 1, 2, 5, 6, 3, 4, 7].map((i) => ids[i]);
  const merged = await find(query, "auto", "merge");
  assert.deepEqual(merged.map((hit) => hit.id), expected);
  const excerpt = merged[4];
  assert.equal(excerpt.snippet, "…" + translated.slice(excerpt.snippet_start, excerpt.snippet_end));
  assert.ok(excerpt.snippet.includes("㍿の天気"));
  for (let limit = 1; limit <= 10; limit++) {
    const page = await rpc("search_local", { query, limit, mine: true }, "merge");
    assert.deepEqual(page.results, merged.slice(0, limit));
  }
  console.log(
    "PASS v1 migration, resumable indexing, conflict resolution, lexical and semantic persistence, deletion and owner scope",
  );
} finally {
  store.close();
  rmSync(base, { recursive: true, force: true });
}
