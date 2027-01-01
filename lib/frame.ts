import {concepts} from "./concepts";
import {normalize} from "./lexical";
// The same bilingual ontology and value classes are used on both sides.
const slots=[
 /何秒|秒間|seconds?|[〇一二三四五六七八九十百\d]秒/i,
 /何分|minutes?|[〇一二三四五六七八九十百\d]分(?!の)/i,
 /何時(?!間)|what time|\d{1,2}:\d{2}|[一二三四五六七八九十\d]時(?!間)|\b(?:am|pm)\b/i,
 /何色|colou?r|赤色?|黄色?|緑色?|橙色?|青色?|紫色?|\b(?:red|blue|green|purple|orange|yellow|white|black)\b/i,
 /何曜日|曜日|[月火水木金土日]曜|day of the week|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day/i,
 /何階|floor|[一二三四五六七八九十\d]階/i,
 /グラム|grams?|\d+\s*kg\b/i,
 /何円|いくら|[0-9一二三四五六七八九十百千]円|how much|[$£€]\d/i,
 /何日|何週|how long|[一二三四五六七八九十\d](?:日間|週間|日後)|\b(?:days|weeks)\b/i,
];
function frame(raw:string){
 const s=normalize(raw);
 return {s,values:slots.flatMap((r,i)=>r.test(s)?[i]:[]),concepts:new Set(concepts(s,true).keys())};
}
function anchors(q:string){
 const names=q.match(/\b[A-Z][a-z]{3,}\b/g)?.filter(x=>!/^(?:What|When|Which|Where|Does|From|Please|Will|That|Could|This|After|Before|Would|Should|With|Tell|Have)$/.test(x))??[];
 const jp=q.match(/^[一-龯ァ-ヶー]{2,}/)?.[0];
 return [...names,...(jp?[jp.slice(0,2)]:[])].map(normalize);
}

const periods=['c0039','c0040','c0041'];
function period(f:ReturnType<typeof frame>){
 const matches=periods.filter(c=>f.concepts.has(c));
 return matches.length===1?matches[0]:"";
}
const measured=/[0-9一二三四五六七八九十百〇]+(?:秒|分|時|日間|週間|グラム|階|円)|[月火水木金土日]曜|\d+:\d+|\d+\s*(?:minutes?|seconds?|weeks?|days?|grams?)\b/i;
export function hasFrame(q:string){return slots.some(r=>r.test(q))&&anchors(q).length>0;}
export function promote<T extends {title:string;snippet:string}>(q:string,h:T[]){
 if(h.length<2||!slots.some(r=>r.test(q)))return;
 const names=anchors(q);
 if(!names.length)return;
 const ask=frame(q),when=period(ask);
 if(ask.values.length!==1||ask.values[0]===3)return;
 const slot=slots[ask.values[0]];
 const matches=h.map(({title,snippet},i)=>{
  const identity=names.some(n=>normalize(title+" "+snippet).includes(n));
  const clauses=snippet.split(/[。！？!?;；\n]|\.\s/);
  const at=clauses.findIndex(s=>slot.test(s)&&measured.test(s));
  const evidence=at<0?"":clauses[at];
  const doc=frame(evidence);
  const scope=period(doc)||period(frame(clauses[0]))||period(frame(title));
  const shared=[...ask.concepts].filter(c=>doc.concepts.has(c)).length;
  return {i,identity,scope,shared,answer:at>=0};
 });
 const first=matches[0];
 const conflict=when&&first.scope&&when!==first.scope;
 if(!conflict&&first.answer)return;
 const valid=matches.filter(m=>m.identity&&m.answer&&(!when||m.scope===when));
 if(valid.length===1&&valid[0].i>0&&(conflict||valid[0].shared||first.identity))
   h.unshift(...h.splice(valid[0].i,1));
}
