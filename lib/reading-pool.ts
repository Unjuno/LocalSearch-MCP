import {arxivId} from "./paper";

// Show different works before retaining extra versions of one work. Keep
// full records and their supplied links intact. Never turn HTTP into HTTPS.
export function worksFirst<T extends {source:string}>(rows:T[],query:string):T[] {
  if (arxivId(query) || /\b(?:compare|revisions?|versions?|v[1-9]\d*)\b|改訂|バージョン|版の違い/i.test(query)) return rows;
  const keys=new Map<string,number>(), out:T[]=[], spare:T[]=[];
  for(const item of rows) {
    const u=new URL(item.source);
    const key=/^(?:www\.|export\.)?arxiv\.org$/.test(u.hostname)
      ? arxivId(item.source)?.replace(/v\d+$/i,"") : undefined;
    if (!key) { out.push(item);continue; }
    const slot=keys.get(key);
    if(slot===undefined){keys.set(key,out.length);out.push(item);continue;}
    if(out[slot].source.startsWith("http:") && u.protocol==="https:"){
      spare.push(out[slot]);out[slot]=item;
    }else spare.push(item);
  }
  return out.concat(spare);
}

