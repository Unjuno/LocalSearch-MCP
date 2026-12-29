import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function openDatabase(path) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;");
  db.exec("BEGIN IMMEDIATE");
  try {
    const {user_version} = db.prepare("PRAGMA user_version").get();
    if(user_version===0){
      db.exec(readFileSync(fileURLToPath(new URL("../../migrations/0001_init.sql",import.meta.url)),"utf8"));
      db.exec("PRAGMA user_version=1");
    } else if(user_version!==1) throw Error("Unsupported schema version");
    db.exec("COMMIT");
  } catch(e){db.exec("ROLLBACK");db.close();throw e}
  function prepared(sql, args=[]) {
    const stmt=db.prepare(sql);
    const execute=()=>{
      if(stmt.columns().length){
        const results=stmt.all(...args);
        return {success:true,results,meta:{changes:0}};
      }
      const r=stmt.run(...args);
      return {success:true,results:[],meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}};
    };
    return {
      bind:(...newArgs)=>prepared(sql,newArgs),
      all:async()=>execute(),
      run:async()=>execute(),
      first:async(col)=>{const r=stmt.get(...args);return r===undefined?null:col===undefined?r:r[col]??null},
      executeSync:execute,
    };
  }
  // Synchronous work inside an atomic transaction. No await between statements.
  const DB={
    prepare:sql=>prepared(sql),
    batch:async(items)=>{
      db.exec("BEGIN IMMEDIATE");
      try{const out=items.map(x=>x.executeSync());db.exec("COMMIT");return out}
      catch(e){db.exec("ROLLBACK");throw e}
    }
  };
  return {DB,close:()=>db.close()};
}
