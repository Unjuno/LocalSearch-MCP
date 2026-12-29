import { projectRoutes } from "./project-routes";
import type { Entry } from "./publisher";
import { docCandidates } from "./doc-candidates";
import { jaAuthorities } from "./ja-authority";

export function directorySearch(query: string): Entry[] {
  const entries = [...jaAuthorities(query), ...docCandidates(query), ...projectRoutes(query)];
  return entries.sort((a,b)=>b.weight-a.weight)
    .filter((entry,i,all)=>all.findIndex(x=>x.source===entry.source)===i).slice(0,4);
}
