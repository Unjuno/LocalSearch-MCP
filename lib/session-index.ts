import {readSemantic,semanticCandidates,type SemanticIndex} from "./semantic-index";

// Owner-scoped memo for a single session. Never expose raw index packets.
export function sourceIndex<T extends {id:number|string,revision?:number}>(db:D1Database,owner:string,id:(d:T)=>number){
 const cache=new Map<number|string,SemanticIndex>();
 return async (docs:T[])=>{
  const fresh=docs.filter(d=>!cache.has(d.id));
  if(!fresh.length)return cache;
  const rows=await readSemantic(db,owner,fresh.map(id));
  for(const d of fresh){
   const row=rows.get(id(d));
   if(row&&(!d.revision||row.revision===d.revision))cache.set(d.id,row);
  }
  return cache;
 };
}

// RRF over BM25F/fusion results and exact entity postings on supplemental
// passes only. A name alone never injects an unscoped hit.
export async function fuseNames<T extends {id:number}>(db:D1Database,owner:string,q:string,hits:T[]){
 if(hits.length<2)return hits;
 const aliases=await semanticCandidates(db,owner,q);
 const alt=new Map(aliases.map((id,i)=>[id,1/(61+i)]));
 return hits.map((hit,i)=>({hit,score:1/(61+i)+(alt.get(hit.id)??0)}))
   .sort((a,b)=>b.score-a.score).map(x=>x.hit);
}
