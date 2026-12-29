// Local invariants and synthetic routing checks only. No network or person data.
import assert from "node:assert/strict";
import { jaAuthorities } from "../lib/ja-authority.ts";

function route(input, expected) {
  const hits = jaAuthorities(input);
  assert.equal(hits[0]?.source, "https://" + expected, input);
  assert.ok(hits.length <= 3);
  assert.equal(new Set(hits.map(hit => hit.source)).size, hits.length);
  for (const [i, hit] of hits.entries()) {
    const url = new URL(hit.source);
    assert.equal(url.protocol, "https:");
    assert.equal(url.search + url.hash + url.username + url.password, "");
    assert.equal(hit.project, url.hostname);
    assert.equal(hit.language, "ja");
    assert.ok(hit.weight > 0 && hit.weight <= (hits[i - 1]?.weight ?? 1));
  }
  return hits;
}
assert.equal(route("国立大学法人北海道大学", "www.hokudai.ac.jp/").length, 1);
assert.equal(route("日本銀行金融研究所 公式", "www.imes.boj.or.jp/").length, 1);
route("ＪＡＸＡ 公式サイト", "www.jaxa.jp/");
route("京都市役所", "www.city.kyoto.lg.jp/");
route("北海道庁", "www.pref.hokkaido.lg.jp/");
route("厚労省の毎月勤労統計", "www.mhlw.go.jp/toukei/list/30-1.html");
route("日銀の時系列統計", "www.stat-search.boj.or.jp/");
route("イーガブ 電子申請", "shinsei.e-gov.go.jp/");
route("e-Gov 法令API", "laws.e-gov.go.jp/api/2/swagger-ui/index.html");
route("ｅ‐Ｓｔａｔ API 仕様", "www.e-stat.go.jp/api/api-info/e-stat-manual3-0");
route("国立国会図書館サーチ API", "ndlsearch.ndl.go.jp/help/api");
route("気象庁 過去の台風", "www.data.jma.go.jp/typhoon/");
route("日本の将来推計人口", "www.ipss.go.jp/pp-zenkoku/j/zenkoku2023/pp_zenkoku2023.asp");
assert.ok(jaAuthorities("内閣府")[0].weight > jaAuthorities("内閣府の募集情報")[0].weight);
for (const query of ["", "  ", "API 仕様", "東京都 天気", "東京都立大学 公式サイト",
  "東大寺", "西東京大学", "中国の消費者物価指数", "牛乳の生産", "example-stat API",
  "myJAXA2", "IPA beer", "API temperature", "site:example.org 日銀", "https://example.org/日銀",
  "a".repeat(241) + " 日銀"]) {
  assert.deepEqual(jaAuthorities(query), [], query);
}
console.log("Japanese authority routing passed");
