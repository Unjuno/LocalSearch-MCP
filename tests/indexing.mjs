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
  const inspect = new DatabaseSync(path);
  const snapshot = id => JSON.stringify([
    inspect.prepare("SELECT * FROM docs WHERE id=?").get(id),
    inspect.prepare("SELECT * FROM postings WHERE rowid=?").get(id),
    inspect.prepare("SELECT * FROM field_terms WHERE doc=? ORDER BY term").all(id),
  ]);
  const item = {key:"facts-test", title:"山庭", source:"園内規定", body:"🌷庭園。11月から2月は平日9時開館。"};
  const write = (body,rev) => rpc("admin_index_document",{...item,body,expected_revision:rev});
  const first = await rpc("admin_index_document",item);
  const get = () => inspect.prepare("SELECT facts,body,revision,write_id FROM docs WHERE id=?").get(first.id);
  const [fact]=JSON.parse(get().facts);
  assert.deepEqual(fact.slice(0,4),["time","平日","9時","11月から2月"]);
  assert.equal(get().body.slice(fact[4],fact[5]),"11月から2月は平日9時開館");
  const other=await rpc("admin_index_document",item,"other");
  assert.notEqual(first.id,other.id);
  const peer=snapshot(other.id);
  const before=snapshot(first.id);
  const altered="🐦現在も存在している。";
  inspect.exec("CREATE TRIGGER forced BEFORE UPDATE OF facts ON docs BEGIN SELECT RAISE(ABORT,'intentional'); END");
  await assert.rejects(write(altered,1));
  assert.equal(snapshot(first.id),before);
  await assert.rejects(rpc("admin_index_document",{...item,key:"failed-write",body:"failedunique 100円"}));
  assert.equal(inspect.prepare("SELECT count(*) n FROM docs WHERE body LIKE 'failedunique%'").get().n,0);
  assert.equal((await find("failedunique","classic")).length,0);
  inspect.exec("DROP TRIGGER forced");
  assert.equal((await write(altered,1)).status,"updated");
  assert.equal(JSON.parse(get().facts)[0][0],"exist");
  assert.equal(get().write_id,null);
  assert.equal((await write("stale",1)).status,"conflict");
  assert.equal(get().body,altered);
  assert.equal((await write("索引対象外の文。",2)).revision,3);
  assert.equal(get().facts,null);
  assert.equal((await write("平日800円。",3)).revision,4);
  assert.equal(JSON.parse(get().facts)[0][2],"800円");
  inspect.prepare("UPDATE docs SET feature_version=1,facts=NULL WHERE id=?").run(first.id);
  assert.equal((await rpc("admin_reindex")).updated,1);
  assert.equal(JSON.parse(get().facts)[0][2],"800円");
  const last=snapshot(first.id);
  inspect.exec("CREATE TRIGGER no_delete BEFORE DELETE ON docs BEGIN SELECT RAISE(ABORT,'intentional'); END");
  await assert.rejects(rpc("admin_remove_document",{id:first.id}));
  assert.equal(snapshot(first.id),last);
  inspect.exec("DROP TRIGGER no_delete");
  assert.equal((await rpc("admin_remove_document",{id:first.id})).deleted,true);
  assert.equal(get(),undefined);
  assert.equal(inspect.prepare("SELECT COUNT(*) n FROM postings WHERE rowid=?").get(first.id).n,0);
  assert.equal(inspect.prepare("SELECT COUNT(*) n FROM field_terms WHERE doc=?").get(first.id).n,0);
  assert.equal(snapshot(other.id),peer);
  await rpc("admin_remove_document",{id:other.id},"other");
  inspect.close();
  console.log("PASS structured evidence, original offsets, update, stale write, reindex, deletion, isolation and fault rollback");
  const gate={title:"霜庭",source:"時刻表"};
  const off=await rpc("admin_index_document",{...gate,body:"霜庭の11月の平日の開館は何時ですか。3月から10月は平日8時開館。"});
  const on=await rpc("admin_index_document",{...gate,body:"11月から2月は平日9時開館。"});
  const gateQ="霜庭の11月の平日の開館は何時ですか";
  const original=await find(gateQ,"classic");
  assert.equal(original[0].id,off.id);
  const promoted=await find(gateQ);
  assert.equal(promoted[0].id,on.id);
  assert.equal((await rpc("search_local",{query:gateQ,mine:true,limit:1})).results[0].id,on.id);
  assert.ok(!("facts" in promoted[0]));
  assert.equal((await find("霜庭の3月の平日の開館は何時ですか"))[0].id,off.id);
  for (const row of [on,off]) await rpc("admin_remove_document",{id:row.id});
  console.log("PASS monolingual auto, explicit classic, cross-year interval, rank prefix, private fields");
  // Force the supporting article outside the FTS window.
  const keys=[];
  for(let i=0;i<12;i++){
    keys.push(await rpc("admin_index_document",{title:"水路公園",source:"案内"+i,
      body:"水路公園の開園はいつですか。開園はいつかについての質問。"}));
  }
  const history={key:"found-test",title:"水路公園",source:"年表",body:"🌿1962年に開園。"};
  const real=await rpc("admin_index_document",history);
  const ask="水路公園の開園はいつですか";
  assert.ok(!(await find(ask,"classic")).some(x=>x.id===real.id));
  assert.equal((await find(ask))[0].id,real.id);
  assert.equal((await rpc("search_local",{query:ask,mine:true,limit:1})).results[0].id,real.id);
  const otherHistory=await rpc("admin_index_document",{...history,body:"2003年に開園。"},"other");
  assert.equal((await find(ask))[0].id,real.id);
  const modified=await rpc("admin_index_document",{...history,expected_revision:1,body:"2027年に開園予定。"});
  assert.equal(modified.status,"updated");
  assert.equal(await store.DB.prepare("SELECT COUNT(*) n FROM field_terms WHERE doc=? AND term LIKE '@fact:%'").bind(real.id).first("n"),0);
  assert.notEqual((await find(ask))[0].id,real.id);
  const packed=await rpc("admin_index_document",{...history,expected_revision:2,body:"🎸1998年に開園。".repeat(35)});
  const field=JSON.parse(await store.DB.prepare("SELECT facts FROM docs WHERE id=?").bind(real.id).first("facts"));
  assert.equal(field.rows.length,35);
  assert.equal((await find(ask))[0].id,packed.id);
  for(const item of [packed,...keys])await rpc("admin_remove_document",{id:item.id});
  await rpc("admin_remove_document",{id:otherHistory.id},"other");
  console.log("PASS out-of-window retrieval, owner, delta update, planned event rejection and dictionary storage");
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
  console.log(
    "PASS v1 migration, resumable indexing, conflict resolution, lexical and semantic persistence, deletion and owner scope",
  );
} finally {
  store.close();
  rmSync(base, { recursive: true, force: true });
}
