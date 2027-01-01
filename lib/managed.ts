import type { Article } from "./core";
import { fingerprint, indexStatements } from "./fields";
type Validators = { etag: string | null; modified: string | null };
type State = Validators & { id: number; revision: number; hash: string; checked: number };
type Change = {
  id: number;
  revision: number;
  status: "created" | "updated" | "unchanged" | "conflict";
};
export function getManaged(db: D1Database, owner: string, key: string) {
  return db
    .prepare(
      "SELECT id,revision,content_hash AS hash,etag,modified,checked FROM docs WHERE owner=? AND managed_key=?",
    )
    .bind(owner, key)
    .first<State>();
}

export async function touchManaged(db: D1Database, owner: string, key: string, revision: number) {
  const r = await db
    .prepare("UPDATE docs SET checked=? WHERE owner=? AND managed_key=? AND revision=?")
    .bind(Date.now(), owner, key, revision)
    .run();
  return r.meta.changes === 1;
}

// A managed key is local to its owner. Separate the manually supplied and
// publisher namespaces even when the underlying text happens to be identical.
export async function putManaged(
  db: D1Database,
  owner: string,
  key: string,
  doc: Article,
  meta: Validators,
  expectedRevision: number,
): Promise<Change> {
  const hash = await fingerprint(doc);
  const old = await getManaged(db, owner, key);
  const conflict = (): Change => ({
    id: old?.id ?? 0,
    revision: old?.revision ?? 0,
    status: "conflict",
  });
  if ((old?.revision ?? 0) !== expectedRevision) return conflict();
  const now = Date.now();
  if (old?.hash === hash) {
    const touched = await db
      .prepare("UPDATE docs SET checked=?,etag=?,modified=? WHERE owner=? AND id=? AND revision=?")
      .bind(now, meta.etag, meta.modified, owner, old.id, expectedRevision)
      .run();
    return touched.meta.changes === 1
      ? { id: old.id, revision: old.revision, status: "unchanged" }
      : conflict();
  }
  const previous=old?await db.prepare("SELECT body,facts,feature_version FROM docs WHERE owner=? AND id=? AND revision=?").bind(owner,old.id,expectedRevision).first<import("./facts").Previous>():null;
  const marker = crypto.randomUUID();
  const fields = [
    doc.title,
    doc.source,
    doc.body,
    new Date(now).toISOString(),
    "managed:" + key + ":" + hash,
    hash,
    now,
    meta.etag,
    meta.modified,
    marker,
  ];
  const write = old
    ? db
        .prepare(
          `UPDATE docs SET title=?,source=?,body=?,stamp=?,digest=?,content_hash=?,checked=?,etag=?,modified=?,write_id=?,revision=revision+1
      WHERE owner=? AND managed_key=? AND id=? AND revision=?`,
        )
        .bind(...fields, owner, key, old.id, expectedRevision)
    : db
        .prepare(
          `INSERT INTO docs(title,source,body,stamp,digest,content_hash,checked,etag,modified,write_id,owner,managed_key)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,managed_key) DO NOTHING`,
        )
        .bind(...fields, owner, key);
  const results = await db.batch<{ id: number; revision: number }>([
    write,
    ...indexStatements(db, owner, marker, doc, !!old, previous),
    db.prepare("SELECT id,revision FROM docs WHERE owner=? AND managed_key=?").bind(owner, key),
  ]);
  const current = results[results.length - 1].results[0];
  if (!current) return conflict();
  return {
    ...current,
    status: results[0].meta.changes === 0 ? "conflict" : old ? "updated" : "created",
  };
}
