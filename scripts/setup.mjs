import { spawnSync } from "node:child_process";
const npm=process.platform==="win32"?"npm.cmd":"npm";
for(const args of [["ci","--ignore-scripts","--no-audit","--no-fund",...(process.argv.includes("--offline")?["--offline"]:[])],["run","typecheck"],["test"]]){
 const r=spawnSync(npm,args,{stdio:"inherit",shell:false});if(r.status!==0)process.exit(r.status??1);
}
console.log("Setup verified. npm start launches the private loopback MCP.");
