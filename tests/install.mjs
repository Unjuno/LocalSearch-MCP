import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,readFile,rm,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import {openDatabase} from "../adapters/local/database.mjs";
import {publicV4,publicFetch} from "../adapters/local/egress.mjs";
import sites from "../dist/sites.js";
const state=await mkdtemp(join(tmpdir(),"localsearch-test-"));
const local={...process.env,LOCALSEARCH_STATE:state,LOCALSEARCH_PORT:"0"};
let proc;
async function start(...flags){
 proc=spawn(process.execPath,["adapters/local/server.mjs",...flags],{env:local,stdio:["ignore","pipe","pipe"]});
 const result=await Promise.race([once(proc.stdout,"data"),once(proc,"exit").then(()=>{throw Error("Server failed")}),new Promise((_,reject)=>setTimeout(()=>reject(Error("Startup timed out")),7000).unref())]);
 const url=JSON.parse(result[0].toString().trim()).mcp;
 return url;
}
async function stop(){if(proc&&proc.exitCode===null){const done=once(proc,"exit");proc.kill("SIGTERM");await done}proc=undefined}
function extract(r){assert.ok(r.result&&!r.result.isError,JSON.stringify(r));return JSON.parse(r.result.content[0].text)}
async function call(url,token,name,args,extra={}){
 return fetch(url,{method:"POST",headers:{...(token?{authorization:"Bearer "+token}:{}),"content-type":"application/json",...extra},body:JSON.stringify({jsonrpc:"2.0",id:1,method:name==="tools/list"||name==="server/discover"?name:"tools/call",params:{name,arguments:args}})});
}
try{
 let url=await start();const token=(await readFile(join(state,"owner.token"),"utf8")).trim();
 assert.match(token,/^[a-f0-9]{64}$/);
 if(process.platform!=="win32")assert.equal((await stat(join(state,"owner.token"))).mode&0o077,0);
 assert.equal((await call(url,null,"tools/list",{},{"oai-authenticated-user-id":"fake-owner"})).status,403);
 assert.equal((await call(url,"wrong","tools/list",{})).status,403);
 assert.equal((await call(url,token,"tools/list",{},{origin:"https://example.org"})).status,403);
 assert.equal((await (await call(url,token,"server/discover",{})).json()).result.supportedVersions[0],"2026-07-28");
 assert.equal((await (await call(url,token,"tools/list",{})).json()).result.tools.length,20);
 const denied=await (await call(url,token,"search_web",{query:"public test"})).json();
 assert.equal(denied.result.isError,true);
 assert.match(denied.result.content[0].text,/disabled/);
 const use=async(name,args)=>extract(await (await call(url,token,name,args)).json());
 assert.equal((await use("index_stats",{})).total,6);
 assert.equal((await use("index_stats",{})).mine,0);
 const guide=await use("search_local",{query:"初期索引"});
 assert.ok(guide.results.length);
 assert.ok((await use("search_catalog",{query:"気象庁"})).results.length);
 assert.equal((await use("search_catalog",{query:"気象庁"})).external_requests,0);
 const item={title:"Synthetic botanical note",body:"青い花が咲きました。",source:"Test fixture only"};
 const created=await use("admin_index_document",item);
 assert.equal((await use("admin_index_document",item)).created,false);
 assert.equal((await use("search_local",{query:"青い花",mine:true})).results[0].id,created.id);
 await stop();url=await start();
 assert.equal((await readFile(join(state,"owner.token"),"utf8")).trim(),token);
 assert.equal((await use("read_document",{id:created.id})).body,item.body);
 assert.equal((await use("index_stats",{})).total,7);
 await stop();
 url=await start("--lean");
 assert.equal((await call(url,null,"tools/list",{})).status,403);
 assert.equal((await (await call(url,token,"tools/list",{})).json()).result.tools.length,4);
 assert.equal((await (await call(url,token,"search_web",{query:"offline"})).json()).error.code,-32602);
 assert.equal((await use("read_document",{id:created.id})).body,item.body);
 await stop();
 // Separate empty SQLite instance simulates D1. Platform header trusted only
 // in the Sites entry, not generic/local HTTP. No actual service contacted.
 const db=openDatabase(":memory:");
 const invoke=async(subject,name,args={})=>sites.fetch(new Request("https://fixture.invalid/mcp",{method:"POST",headers:subject?{"oai-authenticated-user-id":subject}:{},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})}),{DB:db.DB});
 assert.equal((await invoke(null,"index_stats")).status,401);
 assert.equal((await invoke("@local-guides-v1","index_stats")).status,401);
 assert.equal(extract(await (await invoke("owner-A","index_stats")).json()).total,6);
 const own=extract(await (await invoke("owner-A","admin_index_document",item)).json());
 assert.equal(extract(await (await invoke("owner-B","index_stats")).json()).mine,0);
 assert.equal((await (await invoke("owner-B","read_document",{id:own.id})).json()).result.isError,true);
 assert.equal(extract(await (await invoke("owner-A","read_document",{id:own.id})).json()).body,item.body);
 // Deterministic fixture for external search -> page retrieval -> citation verification.
 // No live providers, DNS, or page hosts are called.
 const realFetch=globalThis.fetch, fixtureUrl="https://example.org/fictional-observatory";
 const quote="The fictional observatory opens at nine in the morning.";
 let calls=0;
 globalThis.fetch=async(input)=>{
   const u=new URL(input instanceof Request?input.url:String(input));calls++;
   if(u.hostname==="cloudflare-dns.com")return Response.json({Status:0,Answer:u.searchParams.get("type")==="A"?[{type:1,data:"8.8.8.8"}]:[]});
   if(u.hostname==="example.org"&&u.pathname==="/robots.txt")return new Response("User-agent: *\nAllow: /");
   if(u.href===fixtureUrl)return new Response(quote+" The fixture contains a public demonstration of citation checks for a made-up observatory. It is generated only for this test and contains no actual institutional opening times.",{headers:{"content-type":"text/plain"}});
   const rows=[{url:fixtureUrl,title:"Fictional observatory opening hours",snippet:"Opening information for the fictional observatory."}];
   if(u.hostname==="freeserp.ai")return Response.json({ok:true,index:"web",results:rows});
   if(u.hostname==="api.mwmbl.org")return Response.json(rows);
   return Response.json({results:[]});
 };
 try{
   const found=extract(await (await invoke("owner-A","search_web",{query:"fictional observatory opening hours",mode:"fast",limit:5,fresh:true})).json());
   assert.ok(found.results.some(r=>r.source===fixtureUrl),JSON.stringify(found));
   const body=extract(await (await invoke("owner-A","extract",{url:fixtureUrl,query:"When does the fictional observatory open?"})).json());
   assert.ok(body.windows.some(w=>w.text.includes(quote)));
   const verified=extract(await (await invoke("owner-A","verify",{url:fixtureUrl,quote,previous_hash:body.content_hash})).json());
   assert.equal(verified.exact_match,true);assert.equal(verified.unchanged,true);
   assert.ok(calls>=4);
 }finally{globalThis.fetch=realFetch}
 db.close();
 for(const ip of ["127.0.0.1","10.0.0.1","169.254.169.254","192.168.1.1","100.64.0.1","::1","203.0.113.1"])assert.equal(publicV4(ip),false);
 assert.equal(publicV4("8.8.8.8"),true);
 await assert.rejects(publicFetch("http://example.org/"));
 await assert.rejects(publicFetch("https://127.0.0.1/"));
 await assert.rejects(publicFetch("https://example.org:444/"));
 console.log("PASS real loopback MCP HTTP, auth, initial data, persistence, two simulated Sites user scopes, mocked Web search/extract/verify, outbound URL guards.");
} finally {await stop();await rm(state,{recursive:true,force:true})}
