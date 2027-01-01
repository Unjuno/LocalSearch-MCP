// Query expansion is advisory. Only statements with the same entity and
// scope can complete a conjunction of requirements.
import {semanticIndex,type SemanticIndex} from "./semantic-index";
import {scalars,conditions,scoped,qualifiers} from "./support";
type Doc={id:string|number,title:string,body:string,revision?:number};
type Span={id:Doc["id"],start:number,end:number,quote:string};
type Joint=Span & {answer:string,citations:Span[]};
type Decision={candidate:Joint|null,missing:string[],conflicts:string[],route:string,roles:string[]};
const norm=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\s・「」『』]/gu,"");
const unsafe=/予定|未定|廃止|旧版|改定前|変更前|除く|ではな|禁止|できません|無効|中止|返金|割引|未満|以上|以下|ただし|例外|\b(?:not|never|cancelled|unless|except|without|before|after|draft|formerly|deprecated|expired|until|excluding|discount|refund)\b/i;
const year=/\d{4}年(?:\d+月(?:\d+日)?)?|\b\d{4}-\d\d-\d\d\b/gu;
const attribute=/^([\p{L}\p{N}_. -]{2,42})\s*[:：=]\s*([\p{N}][\p{N},.]*\s*[\p{L}%/]{0,15})$/u;
export const needsIndex=(q:string,docs:Doc[])=>scalars.some(r=>r.ask.test(q))||
 docs.some(d=>/[:：=]\s*\p{N}/u.test(d.body.slice(0,6000)));
export function planFacts(q:string,docs:Doc[],data:Map<Doc["id"],SemanticIndex>):Decision{
 const fields=scalars.filter(r=>r.ask.test(q)),roles=fields.map(r=>r.role);
 const none={candidate:null,missing:[],conflicts:[],route:"",roles:[]} as Decision;
 if(unsafe.test(q)||/比較|違い|理由|変更|または|\bor\b|\bwhy\b/i.test(q)||fields.length>3)return none;
 const wants=qualifiers(q),years=q.match(year)??[];
 if(years.length>1)return none;
 const bound=docs.slice(0,20).flatMap(doc=>{
  const index=data.get(doc.id)??semanticIndex(doc.title,doc.body);
  if(index.revision!=null&&doc.revision!=null&&doc.revision!==index.revision)return [];
  const heading=doc.title.split(/[\s（(【「:：]/)[0];
  const names=[doc.title,...index.subjects.flatMap(s=>[s.name,...s.aliases])];
  if(heading.length>=3)names.push(heading);
  const entity=names.filter(n=>n.length>=2&&norm(q).includes(norm(n))&&
    (!/^[a-z0-9]+$/i.test(n)||q.toLowerCase().split(/[^a-z0-9]+/).includes(n.toLowerCase())))
    .sort((a,b)=>b.length-a.length)[0];
  return entity?[{doc,index,entity}]:[];
 });
 const entity=bound[0]?.entity;
 if(!entity)return none;
 let rest=q.replace(entity,"").replace(conditions,"").replace(year,"");
 for(const f of fields)rest=rest.replace(f.ask,"");
 const slots=new Map<string,Map<string,Span>>();
 const blockers=new Set<string>();
 for(const {doc,index,entity:name} of bound){
  if(norm(name)!==norm(entity))continue;
  if(index.truncated||doc.body.length>6000||/ただし|例外|\b(?:unless|except)\b/i.test(doc.body))return none;
  const id=index.subjects.findIndex(s=>[s.name,...s.aliases].some(n=>norm(n)===norm(entity)));
  const byTitle=norm(doc.title).startsWith(norm(entity));
  for(const m of doc.body.matchAll(/[^。！？!?;；\n]+?(?=[。！？!?;；\n]|\.(?:\s|$)|$)/gu)){
   const line=m[0].trim(),end=m.index+m[0].trimEnd().length;
   if(!line||line.length>250||/[?？]/.test(doc.body[end]??""))continue;
   const offset=end-line.length;
   const claim=index.claims.find(c=>c.start===offset&&c.end===end);
   if(!byTitle&&(!claim||claim.subject!==id))continue;
   if(!byTitle&&!norm(line).includes(norm(entity))&&claim?.dependsOn==null&&
      !norm(doc.title).includes(norm(entity)))continue;
   if(claim&&claim.subject!==0&&claim.subject!==id)continue;
   if(!claim&&/^(?:同館|同社|この施設|it\b|this\b)/i.test(line))continue;
   const start=claim?.dependsOn??offset,quote=doc.body.slice(start,end);
   if(!byTitle&&!norm(doc.title+" "+quote).includes(norm(entity)))continue;
   const context=doc.title+" "+quote;
   if(quote.length>320||!scoped(context,wants,years[0]??"")||
     (context.match(year)??[]).join()!==years.join())continue;
   const insert=(role:string,value:string)=>{
    if(claim?.negative||unsafe.test(context)){blockers.add(role);return;}
    let values=slots.get(role);
    if(!values)slots.set(role,values=new Map());
    values.set(norm(value),{id:doc.id,start,end,quote});
   };
   for(const f of fields){
    if(!f.cue.test(line))continue;
    const values=line.match(f.value);
    if(values?.length===1)insert(f.role,values[0]);
    else if(values?.length||unsafe.test(context))blockers.add(f.role);
   }
   if(!fields.length&&byTitle){
    const a=attribute.exec(line);
    if(a&&rest.includes(a[1]))insert(a[1],a[2]);
   }
  }
 }
 if(!fields.length){
  if(slots.size!==1)return none;
  const key=[...slots.keys()][0];roles.push(key);rest=rest.replace(key,"");
 }
 // Reject unbound modifiers, unsupported relations and unanswered subquestions.
 if(rest.replace(/の設定で|について|教えて|ですか|いくら|何時|ください|と|は|の|を|に|で|、|[?？。]|\b(?:what|is|the|for|and|does|can|hold|time|at|open)\b|[.\s,]/gi,""))return none;
 const conflicts=roles.filter(k=>blockers.has(k)||(slots.get(k)?.size??0)>1);
 const missing=roles.filter(k=>!slots.has(k));
 const gaps=[...missing,...conflicts];
 const route=gaps.length?[entity,...years,...(q.match(conditions)??[]),...gaps].join(" ").slice(0,180):"";
 if(gaps.length)return {candidate:null,roles,missing,conflicts,route};
 const spans=roles.map(k=>[...slots.get(k)!.values()][0]);
 const citations=[...new Map(spans.map(c=>[JSON.stringify([c.id,c.start,c.end]),c])).values()];
 return {candidate:{...citations[0],citations,answer:citations.map(c=>c.quote).join("。")},roles,missing,conflicts,route};
}

// Prefer a missing required role, then an independent check of contested
// facts. Equivalent routes are collapsed by the session controller.
export function chooseRoute(plan:Decision, trace:string[], alternatives:string[]){
 const seen=new Set(trace.map(norm));
 const options=[plan.route,...alternatives].filter(s=>s&&!seen.has(norm(s)));
 return options.map(query=>{
  const gain=plan.missing.filter(k=>query.includes(k)).length*2+
    plan.conflicts.filter(k=>query.includes(k)).length;
  return {query,priority:(1+gain)/(1+query.length/180)};
 }).sort((a,b)=>b.priority-a.priority)[0]?.query??"";
}
