import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function openDatabase(path) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA cache_size=-16384; PRAGMA temp_store=MEMORY;");
  db.exec("BEGIN IMMEDIATE");
  try {
    const { user_version } = db.prepare("PRAGMA user_version").get();
    if (user_version === 0) {
      db.exec(
        readFileSync(
          fileURLToPath(new URL("../../migrations/0001_init.sql", import.meta.url)),
          "utf8",
        ),
      );
    }
    if (user_version === 0 || user_version === 1) {
      db.exec(
        readFileSync(
          fileURLToPath(new URL("../../migrations/0002_fields.sql", import.meta.url)),
          "utf8",
        ),
      );
      db.exec("PRAGMA user_version=2");
    }
    if (user_version < 3) {
      db.exec(readFileSync(new URL("../../migrations/0003_facts.sql", import.meta.url), "utf8"));
      db.exec("PRAGMA user_version=3");
    }
    if (user_version < 4) {
      db.exec(readFileSync(new URL("../../migrations/0004_panel.sql", import.meta.url), "utf8"));
      db.exec("PRAGMA user_version=4");
    } else if (user_version !== 4) throw Error("Unsupported schema version");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    db.close();
    throw e;
  }
  // Cache only static prepared SQL in this single-owner connection. Queries,
  // text and credentials are never part of the cache key.
  const statements = new Map();
  function compile(sql) {
    const found = statements.get(sql);
    if (found) return found;
    if (statements.size >= 64) statements.delete(statements.keys().next().value);
    const value = db.prepare(sql);
    const stmt = { value, reads: value.columns().length > 0 };
    statements.set(sql, stmt);
    return stmt;
  }
  function prepared(sql, args = [], stmt = compile(sql)) {
    const execute = () => {
      if (stmt.reads) {
        const results = stmt.value.all(...args);
        return { success: true, results, meta: { changes: 0 } };
      }
      const r = stmt.value.run(...args);
      return {
        success: true,
        results: [],
        meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) },
      };
    };
    return {
      bind: (...newArgs) => prepared(sql, newArgs, stmt),
      all: async () => execute(),
      run: async () => execute(),
      first: async (col) => {
        const r = stmt.value.get(...args);
        return r === undefined ? null : col === undefined ? r : (r[col] ?? null);
      },
      executeSync: execute,
    };
  }
  // Synchronous work inside an atomic transaction. No await between statements.
  const generation=db.prepare("SELECT total_changes() AS writes, data_version AS external FROM pragma_data_version");
  const DB = {
    localGeneration(){
      const {writes,external}=generation.get();
      return writes+":"+external;
    },
    prepare: (sql) => prepared(sql),
    batch: async (items) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const out = items.map((x) => x.executeSync());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return {
    DB,
    close: () => {
      statements.clear();
      db.close();
    },
  };
}
