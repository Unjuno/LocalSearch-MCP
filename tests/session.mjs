import {build} from "esbuild";
import assert from "node:assert/strict";
import {openDatabase} from "../adapters/local/database.mjs";
const built=await build({define:{__LOCAL_CATALOG__:JSON.stringify("[]")},stdin:{contents:
  'export * from "./lib/bridge"; export * from "./lib/core"; export * from "./lib/session"; export * from "./lib/session-contract"; export * from "./lib/typed"; export * from "./lib/claim"; export * from "./lib/panel";',
  resolveDir:process.cwd()},bundle:true,platform:"node",format:"esm",write:false});
const api=await import("data:text/javascript;base64,"+Buffer.from(built.outputFiles[0].contents).toString("base64"));
const store=openDatabase(":memory:"),db=store.DB;
async function query(owner,q){
  const req=new Request("http://localhost/",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"search_local",
      arguments:{query:"/session "+q,mine:true,limit:1}}})});
  const out=await (await api.mcp(req,{DB:db,WEB_ENABLED:false},owner)).json();
  assert(!out.result.isError,out.result.content[0].text);
  const payload=JSON.parse(out.result.content[0].text);
  assert.equal(payload.external_requests,0);
  assert.equal(payload.session.routes[0],"raw");
  assert.ok(payload.session.queries.length<=5);
  return payload.session;
}
try {
  const add=(title,body)=>api.insertDoc(db,"alice",{title,body,source:"manual"});
  const r=await add("青空館 利用案内","🎫入場料は300円。");
  await add("青空館 営業時間","開館は8:15です。");
  const q="青空館の料金はいくら、開館は何時？";
  const s=await query("alice",q);
  assert.equal(s.audit.delivery_state,"GROUP_INCLUDED");
  assert.equal(s.audit.citations.length,2);
  for(const c of s.proposal.citations){
    const d=await api.readDoc(db,"alice",c.id);
    assert.equal(d.body.slice(c.start,c.end),c.quote);
  }
  assert.equal((await query("bob",q)).proposal,null);
  const doc=await api.readDoc(db,"alice",r.id);
  const snap=new Map([[r.id,{...doc,hash:doc.content_hash}]]);
  assert(await api.validateScope(db,"alice","alice",snap));
  assert(!await api.validateScope(db,"bob","bob",snap));
  await add("青空館 別資料","入場料は400円。");
  const c=await query("alice",q);
  assert.equal(c.audit.evidence_state,"CONFLICT");
  assert.equal(c.proposal,null);
  assert.equal(c.facts.find(f=>f.conflict).opposing.length,2);
  await api.removeDoc(db,"alice",r.id);
  assert(!await api.validateScope(db,"alice","alice",snap));
  const ctrl=api.controller(async query=>[{id:1,title:"a",body:query}]);
  await ctrl.read("a","raw");
  await assert.rejects(ctrl.read("b","subject"),/changed/);
  const ref=await api.session("星空館の料金はいくら？",async()=>[{id:1,title:"星空館",body:"料金は別表2を参照。"}]);
  assert(ref.routes.includes("reference"));
  assert(ref.gaps.some(g=>g.reason==="SOURCE_MISSING"));
  assert.equal(ref.proposal,null);
  const question="How far in advance should I book the room at Foxtail for Monday?";
  const source={id:100,title:"Foxtail bookings",body:"For Monday use of the room, reserve at least four days ahead."};
  const decide=(...docs)=>api.typedSentence(question,docs,docs[0]);
  assert.equal(decide(source).answer,source.body);
  for(const body of [source.body.replace("Monday","Tuesday"),"Draft. "+source.body,source.body+" Exceptions apply unless confirmed."])
    assert.equal(decide({...source,body}),null);
  assert.equal(decide(source,{...source,id:101,body:source.body.replace("four","five")}),null);
  const panel=(user,op,args={})=>api.evaluatePanel(db,user,JSON.stringify({panel:1,op,...args}));
  const normal=async()=> (await db.prepare("SELECT count(*) n FROM docs").first()).n;
  const beforeCount=await normal();
  const input={docs:[["x",source.title,source.body]]};
  assert.equal((await panel("owner","load",input)).stats.n,1);
  assert.equal((await panel("owner","load",input)).stats.n,1);
  assert.equal((await panel("other","count")).stats.n,0);
  assert.equal((await panel("owner","run",{questions:[question],total:1})).rows[0][2][0],"x");
  assert.equal((await panel("owner","clear")).stats.n,0);
  assert.equal((await db.prepare("SELECT count(*) n FROM trial_fts1").first()).n,0);
  assert.equal(await normal(),beforeCount);
  const prompt="When do vendors on bikes enter Fairhaven?";
  const notice={id:401,title:"Fairhaven gate",body:"Vendors on bicycles may enter at 07:20."};
  const check=(...docs)=>api.matchClaim(prompt,docs,docs[0]);
  const answer=check(notice);
  assert.equal(answer.quote,notice.body);
  assert.equal(notice.body.slice(answer.start,answer.end),notice.body);
  for(const body of ["Vendors may enter at 07:20.","Vendors on bicycles may enter on Fridays at 07:20.",
    "Vendors on bicycles may not enter at 07:20.","Vendors on bicycles may enter. Staff enter at 07:20."])
    assert.equal(check({...notice,body}),null);
  assert.equal(check({...notice,title:"Other gate"}),null);
  assert.equal(check(notice,{...notice,id:402,body:notice.body.replace("07:20","11:00")}),null);
  assert.equal(api.matchClaim("When do vendors on bikes enter Fairhaven in summer?",[notice],notice),null);
  assert.ok(api.gapQuery("When do vendors on bikes enter Fairhaven in summer?",notice).includes("summer"));
  const cross={id:403,title:"Fairhaven maintenance",body:"冬季は島の北側に到着します。"};
  assert.equal(api.matchClaim("Which side of the island does Fairhaven reach in winter?",[cross],cross).quote,cross.body);
  const person={id:501,title:"青山太郎",body:"青山太郎は東京都出身の研究者。"};
  const nation={id:502,title:"北海連邦",body:"北海連邦の公用語は英語です。"};
  for(const [question,record] of [
    ["森川 花子の出身高校は？",person],
    ["青山太郎の出身高校は？",person],
    ["南海連邦の公用語は？",nation],
  ])assert.equal((await api.session(question,async()=>[record])).proposal,null);
  assert.match((await api.session("北海連邦の公用語は？",async()=>[nation])).proposal.answer,/英語/);
  const askSchool="森川花子の出身高校は？";
  const entry={id:510,title:"森川花子",body:"森川花子は若葉高校に入学した。"};
  const retry=await api.session(askSchool,async(_,route)=>route==="relation"?[entry]:[person]);
  assert.equal(retry.proposal?.answer,"若葉高校");
  assert.ok(retry.trace.length<=5);
  const full=await api.session(askSchool,async(_,route)=>{
    assert.notEqual(route,"relation");
    return Array.from({length:10},(_,i)=>({...person,id:i+(route==="raw"?0:10)}));
  });
  assert.equal(full.proposal,null);
  const alias={id:511,title:"森川花子",body:"森川花子の別名は花里。"};
  const linked={id:512,title:"花里",body:"花里は若葉高校に入学した。"};
  const chain=await api.session(askSchool,async(_,route)=>route==="relation"?[linked]:[alias]);
  assert.deepEqual(chain.proposal?.citations.map(c=>c.id),[511,512]);
  for(const body of ["若葉高校に入学しなかった。","弟は若葉高校に入学した。","若葉高校に入学予定。"]){
    assert.equal((await api.session(askSchool,async()=>[{...entry,body}])).proposal,null);
  }
  const clash=await api.session(askSchool,async()=>[entry,{...entry,id:513,body:"紅葉高校に入学した。"}]);
  assert.equal(clash.proposal,null);
  assert.equal(clash.status,"conflict");
  const denied=await api.session(askSchool,async()=>[entry,{...entry,id:514,body:"若葉高校に入学したとの記述は誤り。"}]);
  assert.equal(denied.proposal,null);
  console.log("PASS session group, citations, owner, conflict, reference and stale source");
} finally { store.close() }
