// Local opt-in public HTTPS transport. DNS is resolved by the system resolver,
// and the selected IPv4 is pinned for the TLS connection (hostname verified).
import {lookup} from "node:dns/promises";
import {request} from "node:https";
import {isIP} from "node:net";
function rejected(code,message){
 return Object.assign(Error(message),{code});
}
export function publicV4(ip){
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split(".").map(Number);
 return a>0&&a<224&&a!==10&&a!==127&&!(a===100&&b>=64&&b<=127)&&
 !(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&
 !(a===192&&(b===168||b===0||b===2||b===88))&&
 !(a===198&&(b===18||b===19||(b===51&&c===100)))&&
 !(a===203&&b===0&&c===113);
}
export async function publicFetch(input,init={}){
 const u=new URL(input instanceof Request?input.url:String(input));
 if(u.protocol!=="https:"||u.port||u.username||u.password||isIP(u.hostname)||
    !u.hostname.includes(".")||/\.(?:local|localhost|internal|lan|test|invalid|onion|home|arpa)$/i.test(u.hostname))
   throw Error("Only public HTTPS hosts without custom ports");
 const method=init.method??"GET";
 if(method!=="GET"||init.body)throw Error("Only GET allowed");
 const signal=AbortSignal.any([init.signal??new AbortController().signal,AbortSignal.timeout(8000)]);
 const ips=await Promise.race([lookup(u.hostname,{all:true,family:4}),
   new Promise((_,reject)=>signal.addEventListener("abort",()=>reject(signal.reason),{once:true}))]);
 if(!ips.length||ips.some(x=>!publicV4(x.address)))throw rejected("LS_DNS_REJECTED","Non-public or missing DNS address");
 signal.throwIfAborted();
 const pinned=ips[0].address;
 const headers={};
 for(const [k,v]of new Headers(init.headers)) if(["accept","user-agent","accept-language","if-none-match","if-modified-since"].includes(k))headers[k]=v;
 headers["accept-encoding"]="identity";
 return new Promise((resolve,reject)=>{
   const req=request(u,{method,headers,signal,agent:false,family:4,autoSelectFamily:false,
      lookup:(_host,opts,cb)=>opts?.all?cb(null,[{address:pinned,family:4}]):cb(null,pinned,4)},res=>{
     const status=res.statusCode??502;
     if(status>=300&&status<400&&init.redirect!=="manual"){res.destroy();reject(rejected("LS_REDIRECT_BLOCKED","Redirect blocked"));return}
     const len=Number(res.headers["content-length"]??0);
     if(len>8*1024*1024||!["","identity"].includes(String(res.headers["content-encoding"]??""))){res.destroy();reject(rejected("LS_RESPONSE_REJECTED","Response size/encoding rejected"));return}
     let size=0;const chunks=[];
     res.on("data",chunk=>{size+=chunk.length;if(size>8*1024*1024){res.destroy(rejected("LS_RESPONSE_REJECTED","Response too large"));return}chunks.push(chunk)});
     res.on("error",reject);
     res.on("end",()=>{const h=new Headers();for(const [k,v]of Object.entries(res.headers))if(v!==undefined)h.set(k,Array.isArray(v)?v.join(", "):v);
       resolve(new Response([204,205,304].includes(status)?null:Buffer.concat(chunks),{status,headers:h}))});
   });
   req.on("error",reject);req.end();
 });
}
