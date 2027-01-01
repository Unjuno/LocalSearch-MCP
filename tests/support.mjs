import assert from "node:assert/strict";
import {build} from "esbuild";

const src = await build({entryPoints:["lib/support.ts"], bundle:true, write:false, format:"esm"});
const {supportSet} = await import("data:text/javascript;base64," + Buffer.from(src.outputFiles[0].contents).toString("base64"));
const doc = (id, body, title="空庭館") => Object.freeze({ id, title, body, revision:7 });
function span(d, text=d.body) {
  const start=d.body.indexOf(text); assert.ok(start>=0);
  return Object.freeze({id:d.id,start,end:start+text.length,quote:text,secret:"do not return"});
}
const ticket=doc(1,"🎟入場料は300円。ただし当日は整理券が必要です。");
const time=doc(2,"開館は9:00です。");
const quote=span(ticket,"🎟入場料は300円");
const second=span(time,"開館は9:00です");
const joint=Object.freeze({...quote,citations:Object.freeze([quote,second])});
const facts=[{label:"料金",source:quote},{label:"時刻",source:second}];
const q="空庭館の料金はいくら、開館は何時？";
const support=(docs,options)=>supportSet(q,docs,joint,facts,options);
const audit=support([ticket,time]);
assert.equal(audit.state,"CANDIDATE");
assert.deepEqual(audit.missing,[]);
assert.equal(audit.items.length,3);
assert.deepEqual(audit.items.map(s=>s.kind),["citation","qualification","citation"]);
assert.deepEqual(audit.groups.map(g=>g.items),[[0,1],[2]]);
for(const s of audit.items){
  assert.equal(s.quote,[ticket,time][s.id-1].body.slice(s.start,s.end));
  assert.equal(s.revision,7);
  assert.equal(s.secret,undefined);
}
for(const options of [{maxItems:2},{maxChars:4},{maxItems:0}]){
  const a=support([ticket,time],options);
  assert.equal(a.items.length,0);
  assert.equal(a.truncated,true);
  assert.notEqual(a.state,"CANDIDATE");
}
const wrong=support([doc(1,"改訂"),time]);
assert.ok(wrong.invalid);
assert.notEqual(wrong.state,"CANDIDATE");
assert.ok(!wrong.items.some(s=>s.id===1));

const alternative=doc(3,"入場料は600円。");
const duplicate=doc(4,"入場料は600円。");
const dispute=support([ticket,time,alternative,duplicate]);
assert.deepEqual(dispute.conflicts,["料金"]);
assert.deepEqual(dispute.groups.map(g=>g.state),["BOTH","SUPPORTED"]);
assert.equal(dispute.items.filter(s=>s.kind==="alternative").length,1);
const tight=support([ticket,time,alternative],{maxItems:3});
assert.ok(tight.truncated && tight.state==="CONFLICT");
assert.deepEqual(tight.items,audit.items);
const parties={label:"料金",source:null,opposing:[quote,span(alternative)],conflict:true};
const opposed=supportSet("空庭館の料金は？",[ticket,alternative],null,[parties]);
assert.equal(opposed.state,"CONFLICT");
assert.equal(opposed.items.length,3);
assert.ok(opposed.items.some(s=>s.id===1)&&opposed.items.some(s=>s.id===3));
const denial=doc(9,"入場料は300円ではありません。");
assert.equal(support([ticket,time,denial]).groups[0].state,"BOTH");
assert.equal(supportSet("空庭館の料金は？",[denial],null,[]).groups[0].state,"REFUTED");
assert.equal(support([ticket,time,doc(10,"入場料は450円ではありません。")]).groups[0].state,"SUPPORTED");
const old=doc(11,"2022-01-01〜2024-12-31 入場料は600円。");
assert.equal(support([ticket,time,old],{asOf:"2025-01-01"}).conflicts.length,0);
assert.equal(support([ticket,time,old],{asOf:"2024-12-31"}).conflicts.length,1);
for(const d of [
  doc(5,"入場料は600円。","海洋館"),
  doc(6,"土日は入場料は600円。"),
  doc(7,"大人の料金は600円。"),
  doc(8,"旧版の料金は600円。"),
  doc(12,"v2 料金は600円。")
]){
  assert.deepEqual(support([ticket,time,d]),audit);
}
const scoped=doc(15,"平日の料金は300円。");
const conditional=supportSet("空庭館の平日の料金は？",[scoped,alternative],span(scoped),[{label:"料金",source:span(scoped)}]);
assert.deepEqual(conditional.conflicts,[]);
assert.equal(conditional.items.length,1);
const unavailable=supportSet(q,[],null,facts);
assert.equal(unavailable.state,"UNCONFIRMED");
assert.deepEqual(unavailable.missing,["料金","時刻"]);

const alias=doc(21,"On Sunday, tickets cost $10.","Comet weekend bookings");
const winter=doc(22,"冬季の料金は500円。","雲山館");
assert.equal(supportSet("Comet fee on Sunday?",[alias],span(alias),[]).state,"CANDIDATE");
assert.equal(supportSet("Winter price at 雲山館?",[winter],span(winter),[]).state,"CANDIDATE");
const price=doc(23,"大人の料金は600円。");
assert.notEqual(supportSet("空庭館の子どもの料金は？",[price],span(price),[]).state,"CANDIDATE");
const equipment=doc(24,"機材の全重は1.25kg。","機材");
const sameWeight=doc(25,"機材の全重は1250g。","機材");
const component=doc(26,"別売り部品の重量は10g。","機材");
assert.deepEqual(supportSet("機材の重量は？",[equipment,sameWeight,component],span(equipment),[]).conflicts,[]);
assert.equal(supportSet("機材の重量は？",[equipment],{...span(equipment),citations:[]},[]).invalid,true);
console.log("PASS support groups, scoped rebuttal, labels, periods, MMR, source positions and budgets");
