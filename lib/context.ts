import {concepts} from "./concepts";
import {identity} from "./binding";
import {predicates} from "./arguments";
// Each dimension is exclusive. Missing values may inherit a heading,
// never a neighboring document. Conflicting values remain ambiguous.
const dimensions=[
 ["c0039","c0040","c0041"],
 ["c0046","c0047","c0048","c0049","c0050","c0051","c0052"],
 ["c0053","c0054","c0055","c0056"],
 ["weekday","weekend","holiday"],["upper","lower"],["joint","solo"],
 ["initial","additional"],["short","long"],["cycle","motor"],["beginner","advanced"],["remote","onsite"]
];
const variants:[string,RegExp][]=[
 ["initial",/\b(?:first|initial|primary)\b|初回|第一/i],
 ["additional",/\b(?:second|another|additional|multi)\b|追加|二台目/i],
 ["short",/\b(?:short(?:er|est)?|half.day)\b|短距離|半日/i],
 ["long",/\b(?:long(?:er|est)?|full.day)\b|長距離|終日/i],
 ["cycle",/\b(?:bikes?|cycling|bicycles?|pedal)\b|自転車/i],
 ["motor",/\b(?:vans?|cars?|motor|trucks?)\b|自動車/i],
 ["beginner",/初心|初級|はじめて|入門|beginner/i],
 ["advanced",/中級|上級|経験者|advanced/i],
 ["remote",/\b(?:phone|telephone|remote|online|call)\b|電話|遠隔/i],
 ["onsite",/\b(?:on.site|in.person|from the floor)\b|現地|対面/i],
];
const variant=new RegExp(variants.map(([,r])=>r.source).join("|"),"i");
const hints=/曜日|曜|午前|午後|朝|夜|春|夏|秋|冬|共同|団体|個人|\b(?:\w+days?|morning|night|afternoon|spring|summer|autumn|winter|upper|lower|team|pair|joint|individual|solo)\b/i;
function context(raw:string,known?:Map<string,number>){
 const s=raw.replace(/\b(\w+day)s\b/gi,"$1");
 const keys=new Set((known&&raw===s?known:concepts(s)).keys());
 for(const w of s.toLowerCase().match(/\b(?:upper|lower)\b/g)??[])keys.add(w);
 if(/共同|団体|\b(?:joint|team|pair|together|sharing)\b/i.test(s))keys.add("joint");
 if(/個人|\b(?:individual|solo|alone)\b/i.test(s))keys.add("solo");
 if(keys.has("c0038"))keys.add("holiday");
 else if(/weekdays?|平日/i.test(s)||[...keys].some(k=>k>="c0046"&&k<="c0050"))keys.add("weekday");
 if(!keys.has("holiday")&&(/weekends?|週末/i.test(s)||keys.has("c0051")||keys.has("c0052")))keys.add("weekend");
 for(const k of ["朝","午後","夜"])if(s.includes(k))keys.add(["c0039","c0040","c0041"][["朝","午後","夜"].indexOf(k)]);
 if(variant.test(s))for(const [key,r] of variants)if(r.test(s))keys.add(key);
 const axes=dimensions.map(group=>group.filter(k=>keys.has(k)));
 const actions=predicates.flatMap((r,i)=>r.test(s)?[i]:[]);
 return {axes,actions,keys};
}
const names=dimensions.flat();
export function headingMask(title:string,known:Map<string,number>){
 if(!known.size&&!hints.test(title)&&!variant.test(title)&&!/平日|週末|土日|祝日|休日|alone|together|sharing|solo|individual/i.test(title))return 0;
 const keys=context(title,known).keys;
 return names.reduce((m,k,i)=>keys.has(k)?m|(1<<i):m,0);
}
export const headings=new WeakMap<object,number>();
export function resolve<T extends {title:string;snippet:string}>(q:string,rows:T[]){
 if(rows.length<2||(!hints.test(q)&&!variant.test(q))||/以外|除く|ではなく|\b(?:not|except|instead)\b/i.test(q))return;
 const ask=context(q);if(ask.keys.has("holiday")&&ask.axes[1].length)return;
 const active=ask.axes.flatMap((a,i)=>a.length===1?[i]:[]);
 if(!active.length)return;
 const inspect=({title,snippet}:T,i:number)=>{
  const mask=headings.get(rows[i]);
  const heading=mask==null?context(title):{axes:dimensions.map(g=>g.filter(k=>mask&(1<<names.indexOf(k))))};
  const clauses=snippet.split(/[。！？!?;；]|\.\s/).filter(Boolean).map(s=>context(s));
  const doc=context(title+" "+snippet);
  doc.axes=heading.axes.map((values,j)=>values.length?values:clauses.find(c=>c.axes[j].length)?.axes[j]??[]);
  const target=identity(q,title,snippet);
  const exact=active.some(j=>doc.axes[j].length===1&&doc.axes[j][0]===ask.axes[j][0]);
  const clash=active.some(j=>doc.axes[j].length&&!doc.axes[j].includes(ask.axes[j][0]));
  const purpose=ask.actions.some(a=>doc.actions.includes(a))||[...ask.keys].some(k=>!names.includes(k)&&doc.keys.has(k));
  return {i,target,exact,clash,purpose};
 };
 const first=inspect(rows[0],0);
 if(!first.clash||!first.target)return;
 const candidates=rows.map((row,i)=>i?inspect(row,i):first);
 const eligible=candidates.filter(c=>c.target&&c.exact&&!c.clash);
 const aligned=eligible.filter(c=>c.purpose);
 const selected=aligned.length?aligned:eligible;
 if(selected.length===1)rows.unshift(...rows.splice(selected[0].i,1));
}
