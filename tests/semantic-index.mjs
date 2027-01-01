// Run from the repository root with Node 24. No model, network or private data.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { openDatabase } from "../adapters/local/database.mjs";

const built = await build({
  stdin: {contents: `
    export * from "./lib/semantic-index";
    export * from "./lib/core";
    export * from "./lib/fields";
    export * from "./lib/managed";`,resolveDir: process.cwd()},
  bundle:true, platform:"node", format:"esm", write:false,
});
const api = await import("data:text/javascript;base64,"+Buffer.from(built.outputFiles[0].contents).toString("base64"));
const x = api.semanticIndex;
const jp = "🎫案内。明窓館（通称：あけ館）では2025年4月1日から2026年3月31日まで平日500円。同館では土日は800円。";
const fields = x("料金一覧",jp);
assert.deepEqual(fields.subjects[1],{name:"明窓館",aliases:["あけ館"]});
const [weekday,weekend] = fields.claims;
assert.equal(weekday.valid,"2025年4月1日から2026年3月31日まで");
assert.equal(weekday.condition,"平日");
assert.equal(weekend.dependsOn,weekday.start);
assert.equal(weekend.subject,weekday.subject);
assert.equal(jp.slice(weekend.start,weekend.end),"同館では土日は800円");
assert.equal(jp.slice(weekday.start,weekday.end).startsWith("明窓館"),true);
assert.equal(x("案内","同館では500円。").claims.length,0);
assert.equal(x("案内","明窓館は500円。\n同館では800円。").claims.length,1);
assert.equal(x("案内","明窓館と東館は500円。同館では800円。").claims.length,0);
assert.equal(x("案内","平日500円、休日800円。").claims.length,0);
assert.equal(x("案内","明窓館は平日500円ではありません。").claims[0].negative,true);
assert.equal(x("案内","庭園は10:30に開館。".repeat(200)).truncated,true);
assert.equal(x("案内","営業時間は30:98。").claims.length,0);
assert.equal(x("案内","1".repeat(400)+"円。").claims.length,0);
const en = "Harbor House (also known as HH) opens at 10:45 on weekdays. It charges $12 on weekends.";
assert.equal(x("Rates",en).claims[1].dependsOn,0);
assert.equal(x("Rates",en).claims[0].value,"10:45");

const store = openDatabase(":memory:"),db=store.DB;
try {
  const save = (body,rev) => api.putManaged(db,"alpha","entry",
    {title:"料金一覧",source:"manual",body},{etag:null,modified:null},rev);
  const {id} = await save(jp,0);
  const peer = (await api.insertDoc(db,"beta",{title:"料金一覧",body:jp,source:"manual"})).id;
  const read = async () => (await api.readSemantic(db,"alpha",[id,peer])).get(id);
  const initial = await read();
  assert.deepEqual(initial.claims,fields.claims);
  assert.equal(initial.revision,1);
  assert.ok(Date.parse(initial.recordedAt));
  assert.equal((await api.readSemantic(db,"alpha",[peer])).size,0);
  assert.deepEqual(await api.semanticCandidates(db,"alpha","あけ館の料金は？"),[id]);
  assert.deepEqual(await api.semanticCandidates(db,"beta","明窓館"),[peer]);
  // Deleting only the packet forces a cold read using the same source revision.
  await db.prepare("DELETE FROM field_terms WHERE doc=? AND term GLOB '@sem:1:*'").bind(id).run();
  assert.deepEqual(await read(),initial);
  await db.prepare("UPDATE docs SET feature_version=1 WHERE id=?").bind(id).run();
  assert.equal((await api.rebuildBatch(db,"alpha","guide")).updated,1);
  assert.deepEqual(await read(),initial);
  assert.equal((await save(en,1)).status,"updated");
  assert.deepEqual(await api.semanticCandidates(db,"alpha","あけ館"),[]);
  assert.deepEqual(await api.semanticCandidates(db,"alpha","When does HH open?"),[id]);
  const current = await read();
  assert.equal(current.revision,2);
  assert.deepEqual(current.claims,x("料金一覧",en).claims);
  assert.equal((await save(jp,1)).status,"conflict");
  assert.deepEqual(await read(),current);
  // Changing only an explicit antecedent invalidates the next sentence.
  const redirected = en.replace("Harbor House","Plaza").replace("HH","PQ");
  assert.equal((await save(redirected,2)).status,"updated");
  const changed = await read();
  assert.equal(changed.subjects[changed.claims[1].subject].name,"Plaza");
  assert.deepEqual(await api.semanticCandidates(db,"alpha","HH"),[]);
  assert.equal((await api.removeDoc(db,"alpha",id)).deleted,true);
  assert.equal(await read(),undefined);
  assert.deepEqual(await api.semanticCandidates(db,"alpha","PQ"),[]);
  assert.deepEqual(await api.semanticCandidates(db,"beta","あけ館"),[peer]);
  // The semantic postings never enter literal or BM25F scoring.
  for (const [title,body] of [["Harbor",en],["Cove","Harbor opens at 08:15."],["Market","Harbor fee is 45 dollars."]])
    await api.insertDoc(db,"rank",{title,body,source:"test"});
  const ranks=async()=>Promise.all(["classic","bm25f","auto","fusion"].map(async ranking=>{
    const out=await api.search(db,"rank",{ranking,query:"Harbor opens",mine:true},false,fetch,false);
    return out.results.map(r=>[r.id,r.score]);
  }));
  const before=await ranks();
  assert.ok(before.every(r=>r.length));
  await db.prepare("DELETE FROM field_terms WHERE owner=? AND term GLOB '@sem:*'").bind("rank").run();
  assert.deepEqual(await ranks(),before);
  console.log("PASS scoped aliases, source offsets, dates, antecedents, bounded extraction, cold fallback and transactional changes");
} finally {store.close()}
