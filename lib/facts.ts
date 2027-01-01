import {argumentQuery,argumentsIn} from "./arguments";
import {bindResults} from "./binding";
import {relations,role,facet,addFacets} from "./relation";
// A document-local index. Subject is inherited from docs.title. Offsets
// reference the original body, never the NFKC view. End is exclusive.
export type Fact = [event:string, condition:string, value:string, period:string, start:number, end:number];
const actions: [string,RegExp][] = [
  ["found",/創設|創立|設立|創業|創始|発足|結成|設置|founded|established/], ["start",/開始|始め|始ま/],
  ["release",/発売|リリース/], ["open",/開業|開通|開館|開設|開校|開園/], ["birth",/誕生|生まれ|出生/],
  ["end",/廃止|閉鎖|終了/], ["death",/死去|亡くな|逝去|没年|死亡/],
];
const current = /現在|現代|今なお|現在も|今日でも|今も/;
const returning = /[1一]年未満/;
const kinds: [string,RegExp,RegExp][] = [
  ["people",/何人|何名/,/[0-9,]+(?:人|名)/],
  ["price",/いくら|何円/,/[0-9,]+円/],
  ["time",/何時(?!間)|what time/i,/(?:\d{1,2}:\d{2}|\d{1,2}時(?:\d+分)?)/],
];
const anyAction=new RegExp(actions.map(([,r])=>r.source).join("|"));
// A relative clause introducing a quoted name describes that entity,
// not necessarily the document subject. Abstain on subject transfer.
const introduced=/(?:始まった|始めた|した|された|したという|となった)\s*[「『“]/u;
function action(s:string) {
  if(!anyAction.test(s))return "";
  const hits=actions.filter(([,r])=>r.test(s));
  return hits.length===1?hits[0][0]:"";
}
function condition(s:string) {
  return s.match(/平日|土日|週末|祝日|初回|成人|子供|団体|個人|weekdays?|weekends?/i)?.[0].toLowerCase()??"";
}
export function extractFacts(body:string, output?:Fact[]) {
  const facts:Fact[]=[],roles:Fact[]=[],extras:Fact[]=[];
  for(const part of body.matchAll(/[^。！？!?\n]+/g)){
    const s=part[0].normalize("NFKC"), start=part.index, end=start+part[0].length;
    const buffer=(dest:Fact[])=>(e:string,v:string,b:number,z:number)=>{
      if(dest.length<96)dest.push([e,"",v,"",start+b,start+z]);
    };
    relations(part[0],buffer(roles));
    argumentsIn(part[0],buffer(roles));
    addFacets(part[0],buffer(extras));
    const period=s.match(/(?:\d{4}年)?\d{1,2}月(?:\d{1,2}日)?(?:から|〜|~)(?:\d{4}年)?\d{1,2}月(?:\d{1,2}日)?/)?.[0]??"";
    const c=condition(s);
    const emit=(event:string,value:string,when=period,cond=c)=>{
      if(facts.length<96)facts.push([event,cond,value,when,start,end]);
    };
    if(current.test(s)){
      const v=s.match(/存在していない|存在せず|存在しておらず|存在しない|存在している|存在する|存続している|残っている/);
      if(v)emit("exist",v[0],"now");
    }
    if(returning.test(s)&&s.includes("ログイン")){
      const v=s.match(/暗証番号|パスワード/);
      if(v)emit("login",v[0],"<1y","return");
    }
    // Drop annotation markup only in the matching view, never in offsets.
    // A Gregorian year plus parenthesized era is a single date.
    const view=s.replace(/<[^>]{1,512}>/g,"").replace(/(\d{3,4}年)\((?:明治|大正|昭和|平成|令和)(?:元|\d+)年\)/g,"$1");
    const a=action(view);
    // A duration is not a calendar date. Keep the original ranking on ambiguity.
    if(/\d{3,4}年(?:間|続|にわた|に渡|を経|ぶり|ほど|以上|余り|近く|前|後)/.test(view))continue;
    const dates=view.match(/\d{3,4}年(?:\d+月(?:\d+日)?)?|\d+月\d+日/g);
    if(a&&dates?.length===1&&!introduced.test(view)&&!/予定|計画|見送り|中止|延期|ではな/.test(view)){
      const at=view.indexOf(dates[0]);
      const pos=view.search(actions.find(([k])=>k===a)![1]);
      if(at<=pos && pos-at<=80 && !/[、;；].*[、;；]/.test(view.slice(at,pos)))
        emit(a,dates[0]);
      else if(pos<at && at-pos<=12 && !/[、;；]/.test(view.slice(pos,at)))
        emit(a,dates[0]);
    }
    else if(dates){
      for(const clause of view.split(/[、；;]/)){
        const v=clause.match(/\d{3,4}年(?:\d+月(?:\d+日)?)?|\d+月\d+日/g);
        const e=action(clause);
        if(e&&v?.length===1&&!introduced.test(clause)&&Math.abs(clause.indexOf(v[0])-clause.search(actions.find(([k])=>k===e)![1]))<=80&&!/予定|計画|見送り|中止|延期|ではな/.test(clause))
          emit(e,v[0],period,condition(clause));
      }
    }
    for(const [kind,,r] of kinds){
      const v=s.match(r);
      if(v&&!r.test(s.slice(v.index!+v[0].length)))emit(kind,v[0]);
    }
    bindResults(s,emit);
    if(facts.length>=96)break;
  }
  facts.push(...roles.slice(0,96-facts.length));
  facts.push(...extras.slice(0,96-facts.length));
  if(output)output.push(...facts);
  return pack(facts);
}
function pack(facts:Fact[]){
  if(!facts.length)return null;
  // Compress repeated events using a per-document dictionary only if smaller.
  const plain=JSON.stringify(facts);
  if(facts.length<5)return plain;
  const names=[...new Set(facts.map(x=>x[0]))];
  const packed=JSON.stringify({names,rows:facts.map(([e,c,v,p,b,end])=>[names.indexOf(e),c,v,p,b,end-b])});
  return packed.length<plain.length?packed:plain;
}
export function intent(query:string){
  const s=query.normalize("NFKC");
  const specific=facet(s);if(specific&&!/除く|以外|比較|ではなく|または|except|instead of/i.test(s))return specific;
  const relation=role(s);if(relation&&!/何円|いくら|何時(?!間)|what time|[0-9]月/i.test(s))return relation;
  const argument=argumentQuery(s);if(argument&&!(/何年|いつ|何月|何日/.test(s)&&action(s)))return argument;
  if(/除く|以外|比較|ではなく/.test(s))return "";
  if(/いますか|ありますか|存在するか|存在しますか/.test(s))return "exist";
  if(/先月/.test(s)&&s.includes("ログイン"))return "login";
  if(/何年|いつ|何月|何日/.test(s)){
    // Birth dates in biography leads may not have a verb. Preserve
    // the original order until the subject can be attributed reliably.
    const event=action(s);
    return event==="birth" ? "" : event;
  }
  // A matching number alone cannot establish the requested role.
  return condition(s) ? kinds.find(([,r])=>r.test(s))?.[0]??"" : "";
}
function applies(period:string,q:string){
  const months=Array.from(q.matchAll(/(\d{1,2})月/g),x=>Number(x[1]));
  if(!period)return !months.length;
  const span=/^(\d{1,2})月(?:から|〜|~)(\d{1,2})月$/.exec(period);
  if(!span||months.length!==1||/年|日付|\d日/.test(q))return false;
  const a=Number(span[1]),b=Number(span[2]),m=months[0];
  return [a,b,m].every(n=>n>=1&&n<=12)&&(m-a+12)%12<=(b-a+12)%12;
}
export function unpack(data:string):Fact[]{
  const v=JSON.parse(data);
  if(Array.isArray(v))return v;
  return v.rows.map(([e,c,val,p,b,len]:[number,string,string,string,number,number])=>[v.names[e],c,val,p,b,b+len]);
}
export function supports(data:string|null,event:string,q:string){
  if(!event||!data)return false;
  const c=condition(q.normalize("NFKC"));
  return unpack(data).some(([a,b,,p])=>a===event &&
    (a==="login"?p==="<1y"&&b==="return":b===c&&(a==="exist"?p==="now":applies(p,q.normalize("NFKC")))));
}

// Only index explicit aliases, never arbitrary adjacent words.
export function subject(s:string){
  return s.normalize("NFKC").toLowerCase().replace(/\s*[（(][^()（）]{1,60}[）)]\s*$/u,"").replace(/[\s・‐–-]/gu,"");
}
export function key(event:string,target:string){
  return "@fact:"+event+":"+subject(target);
}
export function factKeys(data:string|null,title:string,decoded?:Fact[]){
  if(!data)return [];
  const names=[title];
  const alias=title.match(/[（(](?:別名|英名|通称)[:： ]?([^()（）]+)[）)]$/u);
  if(alias)names.push(alias[1]);
  const rows=decoded??unpack(data);
  return [...new Set(rows.filter(([e])=>!e.startsWith("#")).flatMap(([event])=>names.map(n=>key(event,n))))];
}
export function mentions(title:string,q:string){
  const n=subject(title);
  return (n.length>=3 || /^[一-龯]{2}$/u.test(n)) && subject(q).includes(n);
}

export type Previous={body:string;facts:string|null;feature_version:number};
export function changed(body:string,old?:Previous|null){
 if(!old)return extractFacts(body);
 if(body===old.body)return old.facts;
 const cached=old.facts?unpack(old.facts):[];
 if(cached.length>=96)return extractFacts(body);
 const split=(v:string)=>v.split(/(?<=。|\n)/u);
 const parts=split(body),memo=new Map<string,Fact[]>();
 let start=0;
 for(const part of split(old.body)){
   const off=start;
   start+=part.length;
   memo.set(part,cached.filter(f=>f[4]>=off&&f[5]<=start).map(([e,c,v,p,b,z])=>[e,c,v,p,b-off,z-off]));
 }
 if(parts.filter(s=>!memo.has(s)).length*2>parts.length)return extractFacts(body);
 const result:Fact[]=[];
 start=0;
 for(const part of parts){
   let rows=memo.get(part);
   if(!rows){const raw=extractFacts(part);rows=raw?unpack(raw):[]}
   for(const [e,c,v,p,b,z] of rows)result.push([e,c,v,p,b+start,z+start]);
   if(result.length>=96)return extractFacts(body);
   start+=part.length;
 }
 const isRole=(f:Fact)=>/^r[0-9]{3}:/.test(f[0])?2:Number(/^r[0-9]+:/.test(f[0]));
 return pack(result.sort((a,b)=>isRole(a)-isRole(b)));
}
