import {concepts} from "./concepts";
import {predicates} from "./arguments";
type Doc={id:string|number,title:string,body:string};

// Shared semantic classes. Index vocabulary is unchanged.
const objects=[
 /\b(?:table|desk)s?\b|机|テーブル/i,/\b(?:portrait|vertical)\b|縦向/i,
 /\b(?:mounts?|backing card)\b|台紙/i,/envelopes?|封筒/i,/postcards?|絵[は葉]が?き|絵葉書/i,
 /\b(?:pets?|dogs?|puppies)\b|犬/i,/garden|庭園/i,/\bflag[s]?\b|旗/i,
 /\b(?:packages?|cartons?|items?|parcel)\b|荷物|小包/i,/\b(?:weight|mass|weighing)\b|重さ|重量/i,
 /\b(?:tickets?)\b|切符/i,/\b(?:readers?|scan|scanner)\b|読み取|読取/i,
 /\b(?:bikes?|bicycles?|pedal-powered)\b|自転車/i,/\b(?:sellers?|vendors?)\b|出店者/i,
 /\b(?:boat|cruise|ferry)\b|船/i,/blankets?|毛布/i,
 /\b(?:island)\b|島/i,/\b(?:ballot|voting|vote)\b|投票/i,
 /\b(?:clock|timer)s?\b|時計/i,/\b(?:audience|spectators?)\b|観客/i,/prize|award|賞/i,
 /\b(?:rye)\b|ライ麦/i,/\b(?:classes|class|lesson|session)\b|教室|講座/i,
 /\b(?:buttons?|keys?)\b|ボタン|キー/i,/\b(?:chart|readings|data|samples?)\b|データ/i,
 /\b(?:book|books)\b|課題本|本の/i,/\b(?:pool|lane|swimmers?)s?\b|プール/i
];
const qualifiers=[
 /\b(?:outdoors?|uncovered)\b|屋根のない|屋外/i,/indoor|屋内/i,
 /\b(?:winter|wintertime)\b|冬/i,/summer|夏/i,/morning|午前|朝/i,/evening|night|夜/i,
 /\b(?:upright|standing up)\b|立てた/i,/striped|縞/i,/upper|上部/i,/lower|下部/i,
 /gift|ギフト|贈り物/i,/\b(?:quiet|low-noise|silent)\b|静音/i,
 /\b(?:lost|lose)\b|なくし|紛失/i,/fail|cannot|読み取れない|故障/i,
 /\b(?:gaps?|missing|blanks?)\b|欠損/i,/\b(?:oversize|too big|hangs over)\b|大型/i,
 /\b(?:sync\w*)\b|時刻受信|同期/i,/weekend|週末/i,/weekdays?|平日/i,
 ...["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(d=>new RegExp(d,"i"))
];
const actions=[...predicates,/\b(?:cut|trim)\b|切る/i,/持参|bring/i,
 /\b(?:show|present|display)\b|見せ|提示|表示/i,/\b(?:mark|draw|label)\b|印を/i,
 /\b(?:allow\w*|open|access|take)\b|許可/i,/\b(?:reach|arrive|land)\b|着岸|到着/i,
 /read out|announce|読み上げ/i,/\b(?:enter|entry|admit|letting in)\b|入場/i,
 /\b(?:press|push|tap)\b|押[すし]/i,/\b(?:keep|export|preserve|save)\b|保存/i,
 /\b(?:return|drop|deposit)\b|返す|返却/i,/\b(?:use|meet|practice)\b|利用/i,
 /\b(?:measure|width)\b|幅/i,/\b(?:cost|price|fee)\b|いくら|円/i,
 /\b(?:extend|renew)\b|延長|期限変更/i,/\b(?:replace\w*|lost|lose)\b|なくし|紛失/i
];
const signal=[/what symbol|what does.+mean|何の印/i,/表示|マーク|合図|満杯|意味/i];
const results=[
 [/いつ|何時|(?:^|[?？]\s*)when\b(?![^?]*,\s*(?:how|what|which|where)\b)/i,/\d+:\d\d|\b(?:hours?|minutes?|sunrise|sunset)\b|直後|直前|分前|時半|時[以か]|週間後/i],
 [/大きさ|どれくらい|寸法|what size/i,/\d+ by \d+|センチ|[0-9]+\s*cm/i],
 [/いくら|how much/i,/[一二三四五六七八九十百千0-9]円|\d+ dollars/i],
 [/which (?:side|part)|where\b|どこ|場所/i,/\b(?:in|into|at|on|under|beside|near)\b|[東西南北]側|駅に/i],
 [/\bhow\b|どう|どのボタン|何を|道具|what do I/i,/\b(?:hold|push|draw|give|bring|take|show|choose|type|press|select)\b|押す|提示|持参/i],
 signal,
 [/誰に|^who\b/i,/係|担当|責任者|manager|staff/i]
];
const labels=(s:string,patterns:RegExp[])=>patterns.flatMap((r,i)=>r.test(s)?[i]:[]);
export function frame(s:string,question:boolean){
 const t=s.normalize("NFKC");
 return {predicate:labels(t,actions),target:labels(t,objects),condition:labels(t,qualifiers),
  result:labels(t,results.map(pair=>pair[question?0:1])),terms:concepts(t)};
}
function anchor(q:string,d:Doc){
 const name=q.match(/\b[A-Z][a-z]{3,}\b/g)?.find(w=>! /^(When|Where|Which|What|Does|After|Before|Please|From|This|That|Have|Should|Friday|Monday|Sunday|Saturday|Tuesday|Wednesday|Thursday)$/.test(w)&&d.title.split(/[^A-Za-z]+/).includes(w));
 if(name)return name;
 const prefix=q.match(/^[一-龯ぁ-んァ-ヶー]{2,}/)?.[0]??"";
 for(let n=Math.min(12,prefix.length);n>=2;n--)if(d.title.includes(prefix.slice(0,n))&&/^[一-龯ァ-ヶ]{2}/.test(prefix))return prefix.slice(0,n);
 return "";
}
const overlaps=(a:number[],b:number[])=>a.some(x=>b.includes(x));
export function matchClaim(q:string,docs:Doc[],top?:Doc){
 if(!top||/\d|\b(?:and|except|unless|not|or|before|after|children|members|only if)\b|以外|除く|未満|以上|以下|限定|子ども|会員/i.test(q))return null;
 const subject=anchor(q,top);if(!subject)return null;
 const ask=frame(q.replace(subject,"").trim(),true);
 if(!ask.target.length||!ask.result.length||ask.result.length>1)return null;
 const found=[];
 for(const doc of docs){
  if(/^[A-Za-z]/.test(subject)?!doc.title.split(/[^A-Za-z]+/).includes(subject):!doc.title.includes(subject))continue;
  if(/\b(?:draft|obsolete|cancelled|withdrawn|no longer)\b|廃止|変更前/i.test(doc.title))return null;
  const heading=frame(doc.title.replace(subject,""),false);
  for(const m of doc.body.matchAll(/[^。.!?！？\n]+[。.!?！？]/gu)){
   const quote=m[0].trim();
   if(quote.length>260||/[?？;；]/.test(quote))continue;
   const fact=frame(quote,false);
   // A heading can resolve an omitted object, never the predicate or value.
   if(!overlaps(ask.target,fact.target)||!ask.target.every(t=>fact.target.includes(t)||heading.target.includes(t)))continue;
   const context=ask.condition.every(t=>fact.condition.includes(t));
   if(heading.condition.some(t=>!ask.condition.includes(t)))continue;
   if(context&&/\b(?:forbidden|never|prohibited|cannot|not allowed|denied)\b|入場不可|禁止|できません/i.test(quote))return null;
   if(!overlaps(ask.result,fact.result))continue;
   if(/\b(?:for members|children only|on holidays|adults only|until further notice)\b|会員限定|祝日のみ/i.test(quote))return null;
   const action=overlaps(ask.predicate,fact.predicate);
   const shared=[...ask.terms.keys()].filter(k=>fact.terms.has(k)).length;
   if(!action&&!(results[ask.result[0]]===signal&&ask.condition.length))continue;
   if(ask.target.length+ask.condition.length<2&&!shared)continue;
   if(!context||fact.condition.some(t=>!ask.condition.includes(t)))continue;
   if(/\b(?:obsolete|draft|formerly|except|not|unless|withdrawn|instead|never|prohibited|incorrect|no longer)\b|中止|廃止|変更前|禁止|ではない|不可/i.test(doc.title+" "+doc.body))return null;
   const start=m.index+m[0].indexOf(quote);
   // Keep an immediately adjacent mandatory qualification with the answer.
   const next=doc.body.slice(start+quote.length).match(/^\s*(?:[^.!?。\n]{0,45}\b(?:must|only|closes|requires?)\b|[^。\n]{0,28}(?:ただし|必ず))[^.!?。\n]*[.!?。]/i)?.[0]??"";
   if(quote.length+next.length>320)return null;
   const span=quote+next;
   found.push({id:doc.id,quote:span,start,end:start+span.length,answer:span});
  }
 }
 return found.length===1&&found[0].id===top.id?found[0]:null;
}

// Use only terms already in the question and the retrieved title. No gold labels.
export function gapQuery(q:string,top?:Doc){
 if(!top)return "";
 const subject=anchor(q,top),ask=frame(q.replace(subject,"").trim(),true);
 if(!subject||ask.result.length!==1||!ask.target.length)return "";
 const observed=frame(top.title+" "+top.body,false);
 const missing=[...ask.condition.filter(x=>!observed.condition.includes(x)).map(x=>qualifiers[x]),
   ...ask.target.filter(x=>!observed.target.includes(x)).map(x=>objects[x])];
 const terms=missing.map(re=>q.match(re)?.[0]).filter(Boolean);
 if(!terms.length&&ask.condition.length&&ask.target.length){
  // Countercheck the restrictive condition without the interrogative wording.
  for(const key of ask.condition)terms.push(q.match(qualifiers[key])?.[0]);
 }
 if(!terms.length)return "";
 return [subject,...new Set(terms),top.title].join(" ").slice(0,180);
}
