// Synthetic, local-only route checks. No external search or evaluation data.
import assert from "node:assert/strict";
import { projectRoutes } from "../lib/project-routes.ts";

for (const [q, url, lang="en"] of [
  ["HTML の details 要素", "developer.mozilla.org/ja/docs/Web/HTML/Reference/Elements/details", "ja"],
  ["HTTP status code 205", "developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/205"],
  ["HTTP の If-Modified-Since ヘッダー", "developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/If-Modified-Since", "ja"],
  ["JavaScriptのmatchMediaを英語で", "developer.mozilla.org/en-US/docs/Web/API/Window/matchMedia"],
  ["AWS Glue API ガイド", "docs.aws.amazon.com/ja_jp/glue/", "ja"],
  ["GCP Cloud Run manual", "docs.cloud.google.com/run/docs"],
  ["Ａｚｕｒｅ 仮想マシンの公式ガイド", "learn.microsoft.com/ja-jp/azure/virtual-machines/", "ja"],
  ["Cloudflare Workers wrangler.toml", "developers.cloudflare.com/workers/wrangler/configuration/"],
  ["GitHub REST API issues list", "docs.github.com/en/rest/issues"],
  ["GitHub Actions イベント一覧", "docs.github.com/ja/actions/reference/workflows-and-actions/events-that-trigger-workflows", "ja"],
  ["Java SE 21 の ArrayList", "docs.oracle.com/javase/jp/21/docs/api/java.base/java/util/ArrayList.html", "ja"],
  ["java.time.LocalDate JDK17", "docs.oracle.com/en/java/javase/17/docs/api/java.base/java/time/LocalDate.html"],
  ["Django QuerySet API", "docs.djangoproject.com/en/stable/ref/models/querysets/"],
  ["FastAPIの依存性注入", "fastapi.tiangolo.com/ja/tutorial/dependencies/", "ja"],
  ["Vue.js の算出プロパティ", "ja.vuejs.org/guide/essentials/computed", "ja"],
  ["SQLite3 外部キー", "www.sqlite.org/foreignkeys.html"],
  ["Redis HINCRBY", "redis.io/docs/latest/commands/hincrby/"],
  ["torch.nn.BatchNorm2d", "docs.pytorch.org/docs/stable/generated/torch.nn.BatchNorm2d.html"],
]) {
  const rows = projectRoutes(q);
  assert.equal(rows[0]?.source, "https://" + url, q);
  assert.equal(rows[0].language, lang);
  assert.ok(rows.every(r=>r.weight>0 && r.weight<1 && r.title.length<=160));
  assert.ok(rows.length<=3);
}
for (const query of [
  "example.com", "filetype:pdf django models", "https://example.com/HTTP/205", "@redis",
  "aws support", "bigquery pricing guide", "Amazon sale", "how to get redis logs",
  "Java 8 ArrayList", "C++ ArrayList", "Nondjango models", "python sqlite3 SELECT",
  "v-model in a paper", "view the list", "MDN style guide", "2022年の人口", "HTTP 888",
  "REST API issues", "Cloudflare d1 障害", "Vue 2 v-if", "X".repeat(181)
]) assert.deepEqual(projectRoutes(query), [], query);
console.log("Additional project navigation and negative controls passed");
