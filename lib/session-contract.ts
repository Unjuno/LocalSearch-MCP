// /session only. A retrieval score is never a vote for a claim.
type Doc={id:string|number,title:string,body:string};
type Citation={id:Doc["id"],start:number,end:number,quote:string};
type Version={stamp:string,revision:number,hash:string|null};
export type Snapshot=Version & {body:string};

// C1: revalidate the entire dependency set in one owner-scoped statement.
// This also covers losing candidates which influenced conflict/abstention.
export async function validateScope(db:D1Database, owner:string, guide:string, docs:Map<number,Snapshot>){
  if(!docs.size)return true;
  const marks=Array.from(docs,()=>"?").join(",");
  const {results}=await db.prepare(
    "SELECT id,revision,stamp,content_hash AS hash FROM docs WHERE owner IN (?,?) AND id IN ("+marks+")"
  ).bind(owner,guide,...docs.keys()).all<Version & {id:number}>();
  return results.length===docs.size && results.every(row=>{
    const old=docs.get(row.id);
    return old && old.stamp===row.stamp && old.revision===row.revision && old.hash===row.hash;
  });
}

// C2: one finite budget across raw, subject, missing-field and review passes.
export function controller<T extends Doc>(lookup:(query:string,route:string)=>Promise<T[]>){
  const trace:string[]=[], pool=new Map<Doc["id"],T>();
  const routes:string[]=[];
  const score=new Map<Doc["id"],number>();
  const heads=new Set<Doc["id"]>();
  const seen=new Set<string>();
  const read=async(query:string,route:string)=>{
    const key=query.normalize("NFKC").trim().replace(/\s+/g," ");
    if(!key||seen.has(key)||trace.length>=5)return [];
    trace.push(query);
    routes.push(route);
    seen.add(key);
    const batch=await lookup(query,route);
    if(batch.length)heads.add(batch[0].id);
    for(const [i,d] of batch.entries()){
      score.set(d.id,(score.get(d.id)??0)+1/(61+i));
      const old=pool.get(d.id);
      if(old && (old.body!==d.body || old.title!==d.title))throw Error("Source changed during review");
      if(!old)pool.set(d.id,d);
    }
    return batch;
  };
  // Preserve the original result list. Fill vacant slots from later routes.
  function fill(base:T[]){
    const used=new Set(base.map(d=>d.id));
    const rest=[...pool.values()].filter(d=>!used.has(d.id));
    rest.sort((a,b)=>Number(heads.has(b.id))-Number(heads.has(a.id))||
      score.get(b.id)!-score.get(a.id)!);
    return [...base,...rest].slice(0,10);
  }
  return {trace,pool,routes,read,fill};
}

type Review=ReturnType<typeof import("./session-fields").collect>;
type Proposal=Citation & {citations?:Citation[]};
const exact=(docs:Map<Doc["id"],Doc>,c:Citation)=>{
  const d=docs.get(c.id);
  return !!d && Number.isInteger(c.start)&&Number.isInteger(c.end)&&c.start>=0&&
    c.start<c.end&&c.end<=d.body.length&&d.body.slice(c.start,c.end)===c.quote;
};

// C3: preserve each required role even when its evidence has not arrived.
export function verifyGroup(q:string,docs:Map<Doc["id"],Doc>,review:Review,proposal:Proposal|null){
  const group=proposal?.citations??(proposal?[proposal]:[]);
  const gaps=review.facts.flatMap(f=>f.conflict?[{role:f.label,reason:"CONFLICT"}]:
    !f.source?[{role:f.label,reason:"VALUE_MISSING"}]:[]);
  if(group.some(c=>!exact(docs,c)))gaps.push({role:"引用",reason:"VERSION_INVALID"});
  // Never join two statements that silently drop a requested version,
  // numeric bound, or explicit conditional clause.
  const constraints=q.normalize("NFKC").match(/(?:バージョン|version\s*|\bv)\d+(?:\.\d+)*|\d+(?:\.\d+)?(?:度|歳|人|円)(?:以上|以下|未満|超)|[一-龯ァ-ヶ]{2,12}(?=の場合|のとき|の時に)/gi)??[];
  for(const c of group){
    const context=(docs.get(c.id)?.title+" "+c.quote).normalize("NFKC").toLowerCase();
    for(const term of constraints){
      const pos=context.indexOf(term.toLowerCase());
      if(pos<0 || (/\d$/.test(term)&&/^[.\d]/.test(context.slice(pos+term.length)))){
        if(!gaps.some(g=>g.role===term))gaps.push({role:term,reason:"CONDITION_UNKNOWN"});
      }
    }
  }
  if(proposal && review.facts.length>1){
    for(const {label,source} of review.facts){
      if(source&&!group.some(c=>c.id===source.id&&c.start===source.start&&c.end===source.end))
        gaps.push({role:label,reason:"SUPPORT_INCOMPLETE"});
    }
  }
  return {gaps,group};
}

// A reference is a retrieval hint, never a claim or an instruction.
export function referenceGap(q:string,docs:Doc[]){
  for(const d of docs){
    if(d.title.length<2||!q.includes(d.title))continue;
    const ref=d.body.match(/(?:別表|付録|表)\s*[0-9０-９]+(?=\s*(?:を参照|を適用|に従|参照))/)?.[0];
    if(ref&&!docs.some(other=>other.id!==d.id && other.title.includes(d.title) &&
      other.title.includes(ref) && !/\d/.test(other.title.split(ref)[1]?.[0]??"")))return ref;
  }
  return "";
}

// C4: return complete citation groups independently of the result-list limit.
// Proposal means extractive candidate only, never semantic certification.
export function delivery(plan:{trace:string[],status:string,missing:string[],conflicts:string[],
  proposal:Proposal|null,gaps:{role:string,reason:string}[]},truncated:boolean,versions:Map<number,Snapshot>){
  const conflict=plan.conflicts.length>0;
  const citations=plan.proposal?.citations??(plan.proposal?[plan.proposal]:[]);
  const supported=plan.status==="candidate" && !conflict && citations.length>0;
  const included=!truncated && supported;
  return {
    evidence_state:conflict?"CONFLICT":supported?"CANDIDATE":"UNCONFIRMED",
    stop_reason:truncated?"DOCUMENT_LIMIT":included?"CANDIDATE_FOUND":
      plan.trace.length>=5?"QUERY_LIMIT":"NO_NEW_ROUTE",
    delivery_state:included?"GROUP_INCLUDED":truncated?"PARTIAL":"NO_COMPLETE_GROUP",
    unresolved:truncated?[...plan.gaps,{role:"本文",reason:"DOCUMENT_LIMIT"}]:plan.gaps,
    citations:included?citations.map(({id,start,end})=>({id,start,end,revision:versions.get(Number(id))?.revision})):[],
  };
}
