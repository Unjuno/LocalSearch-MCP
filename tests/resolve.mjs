import assert from "node:assert/strict";
import {build} from "esbuild";
const {outputFiles} = await build({
  entryPoints:["lib/resolve.ts"], bundle:true, format:"esm", write:false
});
const {resolve} = await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const ask=(text,title,...bodies)=>{
  const docs=bodies.map((body,id)=>({title,id,body}));
  const answer=resolve(text,docs,docs[0]);
  if(answer){
    assert.equal(answer.id,0);
    assert.equal(docs[0].body.slice(answer.start,answer.end),answer.quote);
    assert.equal(answer.answer,answer.quote);
  }
  return answer?.quote??null;
};
const q="What size should I cut the vertical backing card at Solstice?";
const d="Solstice studio",supported="Cut vertical mounts to 12 by 24 cm.";
assert.equal(ask(q,d,"📦 Check your order. "+supported),supported);
for(const bad of [
  "Cut horizontal mounts to 12 by 24 cm.",
  "Students cut vertical mounts to 12 by 24 cm.",
  "Do not cut vertical mounts to 12 by 24 cm.",
  "Cut vertical mounts only on Wednesdays to 12 by 24 cm.",
  "The vertical mount is thin. Cut horizontal mounts to 12 by 24 cm.",
  "Cut vertical mounts to the desired size. The board is 12 by 24 cm.",
  "Cut vertical mounts to 12 by 24 cm. Cut vertical mounts to 15 by 25 cm."
])assert.equal(ask(q,d,bad),null,bad);
assert.equal(ask(q,"Other studio",supported),null);
assert.equal(ask(q,d,supported,supported.replace("12","11")),null);
assert.equal(ask(q,d,supported.replace("vertical","horizontal"),supported),null);
const fee="A damaged string on the borrowed lute qualifies for a partial refund. The borrower pays five coins per string.";
const price="I have a damaged string on my borrowed lute. What does Mapleton charge?";
assert.equal(ask(price,"Mapleton instrument loans",fee),fee);
assert.equal(ask(price,"Mapleton instrument loans",fee.replace(". ",".\n")),null);
const unit="坂上放送に投稿する録音、午前は何秒まで？";
const heading="坂上放送 午前の音声募集";
assert.equal(ask(unit,heading,"全体で三十秒以内にしてください。"),"全体で三十秒以内にしてください。");
assert.equal(ask(unit,heading,"全体で三十分以内にしてください。"),null);
assert.equal(ask(unit,heading,"全体で三十秒以上にしてください。"),null);
assert.equal(ask(unit,"坂上放送 夜の音声募集","全体で三十秒以内にしてください。"),null);
assert.equal(ask("How long do Avalon members get for rescheduling due to illness?","Avalon rescheduling","Members get two weeks for rescheduling due to maintenance."),null);
console.log("PASS single-subject extraction, actor and time scopes, units, conflicting values, adjacency and UTF-16 offsets");
