// Synthetic navigation smoke test: public, in-catalog targets, not Web QA.
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { rankCatalog } from "../lib/catalog.ts";
const rows = JSON.parse(readFileSync(new URL("../data/starter-catalog.json", import.meta.url)));
const tasks = [
 ["Where is the official Git documentation?", "https://git-scm.com/docs"],
 ["Show me the SQLite database reference", "https://www.sqlite.org/docs.html"],
 ["Find the RFC Editor standards", "https://www.rfc-editor.org/"],
 ["Where can I find Docker documentation?", "https://docs.docker.com/"],
 ["Where is the NIST measurement standards website?", "https://www.nist.gov/"],
 ["Find the World Bank open data portal", "https://data.worldbank.org/"],
 ["What is the official Kubernetes documentation?", "https://kubernetes.io/docs/"],
 ["Show the US Census population statistics", "https://www.census.gov/"],
 ["Where can I find NASA space science missions?", "https://www.nasa.gov/"],
 ["Find the arXiv research preprints website", "https://arxiv.org/"],
 ["Where is the W3C Web standards site?", "https://www.w3.org/TR/"],
 ["Find the PostgreSQL database documentation", "https://www.postgresql.org/docs/"],
 ["Pythonの日本語公式文書を探してください", "https://docs.python.org/ja/3/"],
 ["気象庁の天気情報を見たい", "https://www.jma.go.jp/"],
 ["国土地理院の地図を調べたい", "https://www.gsi.go.jp/"],
 ["デジタル庁のデジタル政策について", "https://www.digital.go.jp/"],
 ["国立天文台の天文学観測の資料", "https://www.nao.ac.jp/"],
 ["総務省統計局の人口統計を探す", "https://www.stat.go.jp/"],
 ["政府統計のデータはどこ？", "https://www.e-stat.go.jp/"],
 ["国立国会図書館サーチで資料検索", "https://ndlsearch.ndl.go.jp/"],
 ["宇宙航空研究開発機構の公式サイト", "https://www.jaxa.jp/"],
 ["理化学研究所の科学研究を調べる", "https://www.riken.jp/"],
 ["MDNのJavaScript日本語文書", "https://developer.mozilla.org/ja/"],
 ["産業技術総合研究所の研究について", "https://www.aist.go.jp/"],
];
let hit1=0,hit5=0; const times=[];
for (const [query,expected] of tasks) {
 const start=performance.now(); const result=rankCatalog(rows,query);
 times.push(performance.now()-start);
 const rank=result.findIndex(x=>x.source===expected)+1;
 if(rank===1)hit1++;if(rank>0&&rank<=5)hit5++;
 console.log(JSON.stringify({query,expected,rank:rank||null}));
}
times.sort((a,b)=>a-b);
console.log(JSON.stringify({scope:"synthetic in-catalog navigation",n:tasks.length,catalog:rows.length,hit1,hit5,median_ms:times[Math.floor(times.length/2)],node:process.version,arch:process.arch}));
const negatives = [
 "Where is the official site?",
 "Find the Zorblax unicorn archive",
 "未知の架空機関の情報を探す",
 "Where can I find climate statistics?",
 "Python lunar teleportation",
];
const rejected = negatives.filter(query => rankCatalog(rows,query).length===0).length;
console.log(JSON.stringify({scope:"synthetic out-of-catalog abstention",n:negatives.length,rejected}));
if(process.argv.includes("--check") && (hit5!==tasks.length || rejected!==negatives.length))process.exitCode=1;
