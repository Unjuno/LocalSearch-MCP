// A title or heading is a routing hint only. Never treat it as a citation.
// Only adjust when there are competing pages at the same origin.
type Candidate = {source:string; title:string};
const discussion = (u:URL) =>
  /\/(?:forum|forums|discuss|discussions|foruminfo|thread|threads|comments|issues|questions|posts?)(?:\/|$)/i.test(u.pathname);
const special = /\b(?:issue|forum|forums|thread|discussion|comment|bug|posts?|community|ticket|troubleshoot|error)\b|掲示板|フォーラム|議論|不具合|障害|エラー/i;
const generic = new Set("docs documentation example examples what about which where the this how when from site api guide reference tutorial manual official does that with use usage help support search".split(" "));
const words=(v:string):string[]=>v.toLowerCase().normalize("NFKC").match(/[a-z0-9]{3,}|[ァ-ヿー]{3,}|[一-龥]{2,}/gu)??[];

// Distinct commands may share a verb and a program name. Prefer the exact
// adjacent qualified name to a longer subcommand path, but only for a
// documentation pair whose title and URL agree.
function commandBias(
  rows: Candidate[], urls: URL[], query: string, out: number[], exclude?: Set<string>,
) {
  const q = query.normalize("NFKC").toLowerCase().replace(/(?:^|\s)-?site:\S+/g, " ");
  const parts = q.match(/[a-z0-9_]+/g) ?? [];
  const pairs: string[][] = [];
  for (let i = 1; i < parts.length; i++) {
    const pair = [parts[i-1], parts[i]];
    if (pair.every(x => x.length >= 2 && !generic.has(x) &&
        !/^(?:in|on|as|for|to|of|or|an|are|is|and|can|do|command|cli|subcommand|tool)$/.test(x)))
      pairs.push(pair);
  }
  if (!pairs.length) return;
  const candidates = urls.flatMap((u, i) => {
    if (u.protocol !== "https:" || exclude?.has(rows[i].source) || discussion(u) ||
        /\/(?:old|obsolete|legacy|deprecated)\//i.test(u.pathname)) return [];
    const path: string[] = u.pathname.replace(/\.html?$/i, "").toLowerCase().match(/[a-z0-9_]+/g) ?? [];
    const heading: string[] = (rows[i].title ?? "").toLowerCase().match(/[a-z0-9_]+/g) ?? [];
    return [{ i, path, heading, origin: u.origin }];
  });
  for (const [a,b] of pairs) {
    const exact = candidates.filter(c => c.path.at(-1) === b && c.path.at(-2) === a &&
      c.heading.some((x,i) => x === a && c.heading[i+1] === b));
    for (const match of exact) {
      const competing = candidates.filter(c => c.origin === match.origin &&
        c.path.at(-1) === b && c.path.at(-2) !== a && c.path.includes(a) &&
        c.heading.includes(a) && c.heading.includes(b));
      if (!competing.length) continue;
      out[match.i] = 0.29;
      for (const c of competing) if (out[c.i] === 0) out[c.i] = -0.1;
    }
  }
}
export function publicationBias(rows:Candidate[],query:string,exclude?:Set<string>) {
  const out=rows.map(()=>0);
  if (special.test(query)) return out;
  const urls=rows.map(r=>new URL(r.source));
  commandBias(rows, urls, query, out, exclude);
  const both=new Set(urls.filter(discussion).map(x=>x.origin));
  if (!both.size) return out;
  const tokens=new Set(words(query.replace(/(?:^|\s)-?site:\S+/gi," ")).filter(x=>!generic.has(x)));
  for(const origin of both) {
    const terms=new Set([...tokens].filter(x=>!words(new URL(origin).hostname).includes(x)));
    if(!terms.size)continue;
    let found=false;
    for(const [i,u] of urls.entries()){
      if (exclude?.has(rows[i].source)||u.origin!==origin||discussion(u)||u.protocol!=="https:")continue;
      const title=words(rows[i].title??"").filter(x=>!generic.has(x));
      const leaf=words(u.pathname.split("/").at(-1)?.replace(/\.[a-z]+$/i,"")??"");
      const matched=title.filter(x=>terms.has(x));
      if(!matched.length)continue;
      const precise=matched.length===title.length||matched.some(x=>leaf.includes(x));
      if(precise){out[i]=0.29;found=true;}
    }
    if(found) urls.forEach((u,i)=>{if(u.origin===origin&&discussion(u))out[i]=-0.19;});
  }
  return out;
}
