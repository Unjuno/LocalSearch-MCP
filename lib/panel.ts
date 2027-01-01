import {sourceIndex,fuseNames} from "./session-index";
import {insertDoc,search,Input} from "./core";

import {session} from "./session";
import {jp} from "./lexical";
import {featureVersion} from "./fields";

// Only static SQL identifiers from the local search implementation are mapped.
function isolated(raw:D1Database,i:number){
 return {prepare:(sql:string)=>raw.prepare(sql.replace(/\b(docs|field_terms|term_lookup|role_lookup|postings)\b/g,
 x=>x==="postings"?"trial_fts"+i:"trial_"+x)),batch:raw.batch.bind(raw)} as D1Database;
}

// Reserved administrative envelope. No SQL identifier comes from the body.
export async function evaluatePanel(raw:D1Database,user:string,body:string){
 const {panel:i,op,docs,questions,total}=JSON.parse(body);
 if(!Number.isInteger(i)||i<0||i>5)throw new Input("Invalid panel");
 const db=isolated(raw,i),owner=JSON.stringify([user,i]);
 const info=async()=>db.prepare("SELECT count(*) n,sum(feature_version=? AND write_id IS NULL) ready,sum(script='ja') ja,sum(script='other') en FROM docs WHERE owner=?").bind(featureVersion,owner).first<{n:number,ready:number,ja:number,en:number}>();

 if(op==="clear"){
   await db.batch([
    db.prepare("DELETE FROM postings WHERE rowid IN (SELECT id FROM docs WHERE owner=?)").bind(owner),
    db.prepare("DELETE FROM field_terms WHERE owner=?").bind(owner),
    db.prepare("DELETE FROM docs WHERE owner=?").bind(owner)
   ]);
   return {stats:await info()};
 }
 if(op==="load"){
  if(!Array.isArray(docs)||docs.length>60)throw new Input("Invalid batch");
  for(const [id,title,text] of docs){
   if(typeof id!=="string"||!id||id.length>100||typeof title!=="string"||title.length>160||typeof text!=="string"||!text)throw new Input("Invalid document");
   await insertDoc(db,owner,{title,body:text,source:id});
  }
  return {stats:await info()};
 }
 const stats=await info();
 if(op==="count")return {stats};
 if(op!=="run"||!stats||!total||stats.n!==total||stats.ready!==total||!Array.isArray(questions)||questions.length>10)throw new Input("Not ready");
 const rows=[];
 for(const q of questions){
  if(typeof q!=="string"||!q.trim()||q.length>180)throw new Input("Invalid question");
  const seen=new Set<number>();let truncated=false;
  const plan=await session(q,async (query,route)=>{
    const cross=jp.test(query)?stats.en:stats.ja;
    const out=await search(db,owner,{query,limit:10,mine:true,ranking:route==="indexed-gap"?"fusion":cross?"auto":"classic"},false,fetch,false,!cross);
    const rankedHits=route==="indexed-gap"?await fuseNames(db,owner,query,out.results):out.results;
    const hits=rankedHits.filter(h=>{if(seen.has(h.id))return true;if(seen.size===20){truncated=true;return false}seen.add(h.id);return true});
    const ids=hits.map(x=>x.id);
    if(!ids.length)return [];
    const bodies=await db.prepare("SELECT id,body FROM docs WHERE owner=? AND id IN (SELECT value FROM json_each(?))").bind(owner,JSON.stringify(ids)).all<{id:number,body:string}>();
    const byId=new Map(bodies.results.map(x=>[x.id,x.body]));
    return hits.map(h=>({id:h.source,rowId:h.id,title:h.title,body:byId.get(h.id)!}));
  },sourceIndex(db,owner,(doc:{id:string,rowId:number})=>doc.rowId));
  const p=truncated?null:plan.proposal;
  const ranked=truncated?[...plan.first,...plan.ranked.filter(x=>!plan.first.some(y=>y.id===x.id))].slice(0,10):plan.ranked;
  const spans=p?("citations" in p && Array.isArray(p.citations)?p.citations:[p]).map(c=>[c.id,c.start,c.end,c.quote]):[];
  rows.push([plan.first[0]?.id,plan.before[0],ranked.map(x=>x.id),plan.trace.length,p?[p.id,p.start,p.end,p.answer]:null,spans,truncated,plan.gaps,plan.status]);
 }
 return {results:[],rows};
}
