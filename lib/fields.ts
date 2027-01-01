import {semanticTerms} from "./semantic-index";
import {headingMask} from "./context";
import type { Article } from "./core";
import { jp, normalize, foldedTokens } from "./lexical";
import { concepts } from "./concepts";

import { type Fact, extractFacts, changed, unpack, type Previous, factKeys } from "./facts";
export const featureVersion = 13;
export async function fingerprint({ title, source, body }: Article) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([title, source, body])),
  );
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}

// The marker is set by the preceding conditional write in the same atomic
// D1 batch. A stale writer cannot replace another revision's term vectors.
export function indexStatements(db: D1Database, owner: string, marker: string, doc: Article, updating=false, previous?:Previous|null, fresh=false) {
  const t=normalize(doc.title),b=normalize(doc.body);
  const title=foldedTokens(t),body=foldedTokens(b);
  // One integer per term in transit, two normal integer columns on disk.
  // Keeping body counts in the low digits avoids three nested JSON parses
  // per posting. Validate the encoding before persisting anything.
  const stride = 2 ** 24;
  if (body.length >= stride || title.length >= stride) throw Error("Field too long");
  const terms: Record<string, number> = Object.create(null);
  function add(key: string, count: number) {
    terms[key] = (terms[key] ?? 0) + count;
  }
  for (const key of title) add(key, stride);
  for (const key of body) add(key, 1);
  const heading=concepts(t,true);
  for (const [key, n] of heading) add(":" + key, stride * n);
  for (const [key, n] of concepts(b,true)) add(":" + key, n);
  for (const key of semanticTerms(doc.title,doc.body)) terms[key]=1;
  const cached=previous?.feature_version===featureVersion?previous:null;
  const extracted:Fact[]=[];
  const data=cached?changed(doc.body,cached):extractFacts(doc.body,extracted);
  if(data){
    const counts=new Map<string,number>();
    const decoded=cached?unpack(data):extracted;
    for(const [e] of decoded)if(/^r[0-9]+:/.test(e))counts.set(e,1+(counts.get(e)??0));
    // Presence answers unconditional requests without loading serialized facts.
    for (const [e,,,verb,start] of decoded) {
      if (!e.startsWith("#") || (start && ["#date","#birth","#place"].includes(e))) continue;
      terms["@role:"+e+(e==="#date"?":"+verb:"")]=1;
    }
    for(const [e,n] of counts)if(n===1)add("@role:"+e,1);
    for(const k of factKeys(data,doc.title,decoded))if(!k.startsWith("@fact:r")||!/^@fact:r[0-9]+:/.test(k))add(k,1);
  }
  const row = "SELECT id FROM docs WHERE owner=? AND write_id=?";
  const delta=updating && title.length+body.length<=4000;
  const serialized=delta?JSON.stringify(terms):null;
  const statements = [
    db
      .prepare(
        "INSERT OR REPLACE INTO postings(rowid,title,body) SELECT id,?,? FROM docs WHERE owner=? AND write_id=?",
      )
      .bind(title.join(" "), body.join(" "), owner, marker),
    ...(fresh?[]:[delta ? db.prepare("DELETE FROM field_terms WHERE doc IN ("+row+") AND term NOT IN (SELECT key FROM json_each(?))")
      .bind(owner,marker,serialized)
      : db.prepare("DELETE FROM field_terms WHERE doc IN (" + row + ")").bind(owner, marker)]),
  ];
  // Chunk large documents only. The ordinary path needs one serialization.
  const parts = [terms];
  if (title.length + body.length > 4000) {
    const entries = Object.entries(terms);
    parts.length = 0;
    for (let offset = 0; offset < entries.length; offset += 8000)
      parts.push(Object.fromEntries(entries.slice(offset, offset + 8000)));
  }
  for (const part of parts) {
    statements.push(
      db
        .prepare(
          `INSERT INTO field_terms(doc,owner,term,title_tf,body_tf)
    SELECT d.id,d.owner,j.key,CAST(j.value / ? AS INTEGER),j.value % ?
    FROM docs d CROSS JOIN json_each(?) AS j WHERE d.owner=? AND d.write_id=?` + (delta ?
       " ON CONFLICT(doc,term) DO UPDATE SET title_tf=excluded.title_tf,body_tf=excluded.body_tf WHERE title_tf<>excluded.title_tf OR body_tf<>excluded.body_tf" : ""),
        )
        .bind(stride, stride, serialized ?? JSON.stringify(part), owner, marker),
    );
  }
  statements.push(
    db
      .prepare(
        "UPDATE docs SET title_len=?,body_len=?,script=?,feature_version=?,facts=?,heading_mask=?,write_id=NULL WHERE owner=? AND write_id=?",
      )
      .bind(
        title.length,
        body.length,
        jp.test(doc.title + doc.body) ? "ja" : "other",
        featureVersion,
        data,
        headingMask(doc.title,heading),
        owner,
        marker,
      ),
  );
  return statements;
}

export async function pendingCount(db: D1Database, owner: string, guide: string) {
  const row = await db
    .prepare("SELECT count(*) AS n FROM docs WHERE owner IN (?,?) AND feature_version<?")
    .bind(owner, guide, featureVersion)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function rebuildBatch(db: D1Database, owner: string, guide: string) {
  const rows = await db
    .prepare(
      "SELECT id,owner,title,source,body,revision FROM docs WHERE owner IN (?,?) AND feature_version<? ORDER BY id LIMIT 8",
    )
    .bind(owner, guide, featureVersion)
    .all<Article & { id: number; owner: string; revision: number }>();
  let updated = 0;
  for (const row of rows.results) {
    const marker = crypto.randomUUID();
    const result = await db.batch([
      db
        .prepare(
          "UPDATE docs SET write_id=?,content_hash=? WHERE id=? AND owner=? AND revision=? AND feature_version<?",
        )
        .bind(marker, await fingerprint(row), row.id, row.owner, row.revision, featureVersion),
      ...indexStatements(db, row.owner, marker, row),
    ]);
    updated += result[0].meta.changes;
  }
  return { updated, remaining: await pendingCount(db, owner, guide) };
}
