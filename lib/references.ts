import { arxivId } from "./paper";
import { repoIdentity } from "./source-intent";

type Reference = {source: string; title: string; weight: number; origin: string};

// Resolve explicit public identifiers, never a free-form title or a user host.
// These are navigation hints only. No network requests or relevance labels.
export function referenceSearch(query: string): Reference[] {
  const q = query.normalize("NFKC").trim();
  const result: Reference[] = [];
  function add(source: string, title: string) {
    result.push({source, title, weight: 0.98, origin: source});
  }
  const rfc = q.match(/^(?:ietf\s+)?rfc[\s-]*([1-9]\d{0,4})\b/i);
  if (rfc) add("https://www.rfc-editor.org/rfc/rfc"+rfc[1]+".html","RFC "+rfc[1]);
  const pep = q.match(/^(?:python\s+)?pep[\s-]*(\d{1,4})\b/i);
  if (pep) {
    const id = pep[1].padStart(4, "0");
    add("https://peps.python.org/pep-"+id+"/", "PEP "+id);
  }
  const id = arxivId(q);
  if (id && /^(?:[a-z][a-z.-]*\/)?\d{4}(?:\.?\d{3,5})(?:v\d+)?$/i.test(id))
    add("https://arxiv.org/abs/"+id,"arXiv:"+id);
  const pmid = q.match(/^(?:pmid|pubmed)[\s:]+([1-9]\d{0,8})$/i);
  if (pmid) add("https://pubmed.ncbi.nlm.nih.gov/"+pmid[1]+"/","PMID "+pmid[1]);
  const doi = q.match(/^(?:doi[\s:]+)?(10\.\d{4,9}\/[a-z0-9][a-z0-9._()-]{0,100})$/i);
  if (doi) add("https://doi.org/"+doi[1],"DOI "+doi[1]);
  const repo = repoIdentity(q);
  if (repo && q.includes("/")) add("https://github.com"+repo.path,repo.path.slice(1)+" · GitHub");
  const pkg = q.match(/^(npm|pypi|crates\.io)[\s:]+([a-z\d][a-z\d_.-]{0,100})$/i);
  if (pkg && !/^(?:package|search|install|docs|version|registry|login|help|build|home|website)$/i.test(pkg[2])) {
    const base = pkg[1].toLowerCase()==="npm" ? "https://www.npmjs.com/package/" :
      pkg[1].toLowerCase()==="pypi" ? "https://pypi.org/project/" : "https://crates.io/crates/";
    add(base+pkg[2]+(base.endsWith("project/")?"/":""),pkg[2]+" · "+pkg[1]);
  }
  return result;
}
