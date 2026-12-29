import {createServer} from "node:http";
import {randomBytes,timingSafeEqual} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync,lstatSync,chmodSync} from "node:fs";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {openDatabase} from "./database.mjs";
import {publicFetch} from "./egress.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
const options=process.argv.slice(2);
const web=options.includes("--web");
if(options.some(x=>!["--web","--lean","--compact","--adaptive"].includes(x)))throw Error("Expected --web, --lean, --compact or --adaptive");
if(options.includes("--lean")&&options.includes("--compact"))throw Error("Select a single profile");
const profile=options.includes("--compact")?"compact":options.includes("--lean")?"lean":"full";
const state=resolve(process.env.LOCALSEARCH_STATE??join(root,".local"));
const port=Number(process.env.LOCALSEARCH_PORT??8765);
if(!Number.isInteger(port)||port<0||port>65535)throw Error("Invalid port");
process.umask(0o077);
mkdirSync(state,{recursive:true,mode:0o700});
if(!lstatSync(state).isDirectory()||lstatSync(state).isSymbolicLink())throw Error("Expected private state directory");
if(process.platform!=="win32")chmodSync(state,0o700);
const secretFile=join(state,"owner.token");
try{writeFileSync(secretFile,randomBytes(32).toString("hex")+"\n",{mode:0o600,flag:"wx"})}catch(e){if(e.code!=="EEXIST")throw e}
const fs=lstatSync(secretFile);
if(!fs.isFile()||fs.isSymbolicLink()||(process.platform!=="win32"&&(fs.mode&0o077)))throw Error("Unsafe token file");
const token=readFileSync(secretFile,"utf8").trim();
if(!/^[a-f0-9]{64}$/.test(token))throw Error("Invalid token file");
const databasePath=join(state,"search.sqlite");
try{if(!lstatSync(databasePath).isFile()||lstatSync(databasePath).isSymbolicLink())throw Error("Unsafe database file")}catch(e){if(e.code!=="ENOENT")throw e}
const database=openDatabase(databasePath);
const subject="local-owner";
const env={DB:database.DB,MCP_PROFILE:profile,WEB_STRATEGY:options.includes("--adaptive")?"adaptive":undefined,ABLATION:!web && process.env.LOCALSEARCH_ABLATION==="1",WEB_ENABLED:web,OWNER_SUBJECT:subject,AUTH:{verify:async(req)=>{
 const a=Buffer.from(req.headers.get("authorization")??"","utf8"),b=Buffer.from("Bearer "+token);
 return a.length===b.length&&timingSafeEqual(a,b)?subject:null;
}}};
// Global fetch is outbound only. The HTTP listener does not use it.
globalThis.fetch=web?publicFetch:async()=>{throw Error("External network disabled. Start with --web to opt in.")};
const {default:worker}=await import("../../dist/index.js");
const server=createServer({maxHeaderSize:16384,requestTimeout:15000},async(req,res)=>{
 const send=(status,body)=>{res.writeHead(status,{"content-type":"application/json","cache-control":"no-store"});res.end(JSON.stringify(body))};
 try{
  const base="http://127.0.0.1:"+server.address().port;
  if(req.headers.host!=="127.0.0.1:"+server.address().port||req.headers.origin||!req.url?.startsWith("/")||req.url.startsWith("//"))return send(403,{error:"Local host policy"});
  if(await env.AUTH.verify(new Request(base,{headers:{authorization:req.headers.authorization??""}}))!==subject)return send(403,{error:"Access denied"});
  const chunks=[];let total=0;
  for await(const chunk of req){total+=chunk.length;if(total>200000){send(413,{error:"Request too large"});req.destroy();return}chunks.push(chunk)}
  const h=new Headers(req.headers);h.delete("oai-authenticated-user-id");h.delete("cookie");
  const request=new Request(base+req.url,{method:req.method,headers:h,...(["GET","HEAD"].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
  const reply=await worker.fetch(request,env);
  res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
 }catch{if(!res.headersSent)send(500,{error:"Operation failed"});else res.end()}
});
server.listen(port,"127.0.0.1",()=>console.log(JSON.stringify({mcp:"http://127.0.0.1:"+server.address().port+"/mcp",external_web:web})));
for(const signal of ["SIGTERM","SIGINT"])process.on(signal,()=>server.close(()=>{database.close();process.exit(0)}));
