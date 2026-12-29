import { jp } from "./lexical";
// Original project help text, not scraped content or benchmark questions.
import { insertDoc, guideOwner } from "./core";
import type { Article } from "./core";
export const starterGuides: Article[] = [
  {
    title: "LocalSearch プライバシー",
    source: "LocalSearch project guide / privacy",
    body: "search_local は登録文書のみを検索します。検索語と文書は外部検索サービスへ送信されません。search_catalog は公開 URL 目録だけを検索します。search_web は公開情報用です。機密情報を検索語に含めないでください。",
  },
  {
    title: "LocalSearch 引用の確認",
    source: "LocalSearch project guide / citations",
    body: "出典候補を検索したら本文を取得し、質問に関係する箇所を読みます。verify は引用文字列と本文ハッシュの照合を行います。意味、文脈、日付は回答者が確認します。",
  },
  {
    title: "LocalSearch 初期索引",
    source: "LocalSearch project guide / indexing",
    body: "初期索引はこの導入ガイドと公開資料の入口を示す URL 目録から構成されます。目録の表題を事実の証拠にしてはいけません。登録した本文は SQLite FTS5 で検索できます。",
  },
  {
    title: "LocalSearch privacy",
    source: "LocalSearch project guide / privacy",
    body: "Use search_local for registered documents. Use search_catalog for URL metadata without outbound requests. Use search_web only for public queries. Never send private document text to an external search provider.",
  },
  {
    title: "LocalSearch citation checks",
    source: "LocalSearch project guide / citations",
    body: "Get the original text before citing a web result. The verify tool compares a quotation and the content digest. A match does not establish the correctness of a claim. Review context and meaning.",
  },
  {
    title: "LocalSearch initial index",
    source: "LocalSearch project guide / indexing",
    body: "The initial index contains this original project documentation and a separate starter URL catalog. SQLite FTS5 ranks registered document text. Catalog titles alone are not evidence.",
  },
];
export async function ensureStarter(db: D1Database, owner: string, query?: string) {
  // The guide collection alone should not turn a single-language private
  // index into a multilingual one. Check the owner's index in the same read.
  const target = query && jp.test(query) ? "other" : "ja";
  const row = await db
    .prepare(
      `SELECT (SELECT count(*) FROM docs WHERE owner=?) AS n,
  EXISTS(SELECT 1 FROM docs WHERE owner=? AND script=?) AS crossScript`,
    )
    .bind(guideOwner, owner, target)
    .first<{ n: number; crossScript: number }>();
  if (row?.n !== starterGuides.length)
    for (const doc of starterGuides) await insertDoc(db, guideOwner, doc);
  return !!row?.crossScript;
}
