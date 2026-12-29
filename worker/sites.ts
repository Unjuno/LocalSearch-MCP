// This entry is ONLY for deployment behind ChatGPT Sites' authenticated
// owner-private dispatch. Do not use this handler on a generic Worker host.
import { json, mcp } from "../lib/bridge";
import { VERSION } from "../lib/budget";
import type { Bindings } from "../lib/lab";

export default {
 async fetch(request: Request, env: Bindings): Promise<Response> {
   const subject = request.headers.get("oai-authenticated-user-id")?.trim();
   if (!env?.DB) return json({error:"Storage not configured"},503);
   if (!subject || subject.length>250 || subject.startsWith("@")) return json({error:"Authentication required"},401);
   const path=new URL(request.url).pathname;
   if(path==="/"&&request.method==="GET")return json({name:"local-search-mcp",version:VERSION});
   if(path==="/mcp"&&request.method==="POST")return mcp(request,env,"sites:"+subject);
   return json({error:"Not found"},404);
 }
};
