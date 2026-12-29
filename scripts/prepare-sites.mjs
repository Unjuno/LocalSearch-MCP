import { mkdir, readFile, writeFile, readdir, copyFile, cp } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));process.chdir(root);
const args=process.argv.slice(2);
const project=args[0]==="--project-id"?args[1]:null;
if((args.length!==2&&!(args.length===3&&["--catalog","--empty-catalog"].includes(args[2])))||!/^appgprj_[a-z0-9]{16,64}$/i.test(project??""))throw Error("Supply the newly registered Site project ID: --project-id <id>");
const manifest={project_id:project,d1:"DB",r2:null,capabilities:["mcp"]};
try{
 const existing=JSON.parse(await readFile(".openai/hosting.json","utf8"));
 // Registration can persist just the ID before the deployment build.
 const keys = Object.keys(existing);
 const identityOnly = keys.length === 1 && keys[0] === "project_id";
 const matching = keys.length === Object.keys(manifest).length &&
   existing.d1 === "DB" && existing.r2 === null &&
   Array.isArray(existing.capabilities) && existing.capabilities.length === 1 &&
   existing.capabilities[0] === "mcp";
 if (existing.project_id !== project || !(identityOnly || matching))
   throw Error("Existing Site manifest differs. Use a fresh checkout.");
}catch(e){if(e.code!=="ENOENT")throw e}
const build=spawnSync(process.execPath,["build.mjs",...args.slice(2)],{stdio:"inherit"});
if(build.status!==0)process.exit(build.status??1);
await mkdir(".openai",{recursive:true});
await writeFile(".openai/hosting.json",JSON.stringify(manifest,null,2)+"\n",{mode:0o600});
await mkdir("dist/server",{recursive:true});
// Re-root the Sites ESM entry and retain all sibling chunks. Do not deploy
// the generic gateway entry or its local runtime.
await copyFile("dist/sites.js","dist/server/index.js");
for(const name of await readdir("dist"))if(name.endsWith(".js")&&!["index.js","sites.js"].includes(name))await copyFile("dist/"+name,"dist/server/"+name);
await cp("dist/notices","dist/server/notices",{recursive:true});
await mkdir("dist/.openai",{recursive:true});
await copyFile(".openai/hosting.json","dist/.openai/hosting.json");
console.log("Prepared Sites ESM and source manifest. No registration, push or deployment performed.");
console.log("For deployment use the Sites workflow with .openai/hosting.json, drizzle/, dist/server/ and the newly registered owner-private Site.");
