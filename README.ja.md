# LocalSearch MCP — 公開レビュー版

ChatGPT Sitesに本人専用のMCP検索基盤をデプロイし、日英の検索から本文取得・引用照合までをSites上で実行できます。
ローカル環境にも同じ検索機能を導入できます。
ソース閲覧用の公開レビュー版です。ライセンス未決定のため、利用・改変・再配布の許諾を付与する正式なOSSリリースではありません。

## 開発方針

[製品要求仕様書 Revision 2.0](docs/requirements.ja.md) に沿い、利用者のPCやサーバーを必要としないSites上での導入・実行、根拠の品質、根拠付き正答1件あたりの総トークンを重視します。
[RustXNGとのPhase 0比較](docs/phase-0.ja.md) に初回測定と制約をまとめました。[P0再測定](docs/p0-results.ja.md)に実際のSitesでの検証とトークン計測をまとめています。モデルの総消費量は未測定です。

## ChatGPT Sites上で動かす

対応するChatGPT環境であれば、依頼する端末は自由です。検索・本文取得・引用照合を本人専用のSite上で実行します。
利用者がPCやサーバーを用意したり、プロセスを動かし続けたりする必要はありません。

導入権限がある場合の依頼例です。

> https://github.com/Unjuno/LocalSearch-MCP を使いたい。AGENTS.mdに従ってChatGPT Sitesで私専用のMCPを立ち上げ、新規の独立DBを用意して、検索と引用照合を実測してください。既存サイトや個人データは変更しないでください。

必要な機能が使える環境では、エージェントが新規Sitesの作成、本人限定アクセスの
確認、ビルド、公開とMCP接続確認を実施します。プラットフォーム側の承認や
インストール操作が求められる場合があります。詳細は
[ChatGPT Sites導入手順](docs/chatgpt-sites.md) と [AGENTS.md](AGENTS.md)。

## ローカルで試す

Node.js 24以上とnpmが必要です。Node内蔵SQLiteのFTS5を利用します。
未キャッシュの環境ではnpmレジストリへの接続が必要です。
Linux x86-64で検証しました。WindowsではWSLの利用を推奨します。

```sh
npm run setup
npm start
```

別のターミナルで次を実行します。

```sh
npm run mcp -- tools/list
npm run mcp -- index_stats
npm run mcp -- search_local '{"query":"初期索引"}'
npm run mcp -- search_catalog '{"query":"気象庁"}'
```

最初の起動で本人用トークンと独立DBが無視対象の `.local/` に作られます。
MCPは127.0.0.1のみで待ち受け、CLIはトークンを自動で読み込みます。
再起動後も登録文書は保持されます。外部Webは初期状態では無効で、
明示的に許可する場合のみ `npm start -- --web` で起動します。

## 軽量版を選ぶ

検索・参照に絞る場合は `npm start -- --lean`、公開Web検索も有効にする場合は `npm start -- --web --lean` を使います。
新規Sitesではデプロイ前に環境変数 `MCP_PROFILE=lean` を設定します。既定の20ツールは維持します。
[軽量版のツールと返却形式](docs/chatgpt-sites.md#lean-profile)も参照してください。

新しい本人限定Sitesでは `MCP_PROFILE=compact` で軽量版の応答を可逆圧縮できます。
ローカルで公開Web検索と併用するには `npm start -- --web --compact` を使います。
mainの順位付けは維持しました。[実測結果と実験ブランチ](docs/adaptive.ja.md)を参照してください。

## 初期索引と検索

- 初期文書6件はこのプロジェクト独自の案内です。最初の文書検索や件数確認時にFTS5へ登録します。
- 初期URL目録36件は公開資料の入口で、本文や事実の根拠の代用にはなりません。
- `search_local` と `search_catalog` は外部通信なし。
- `search_local` の既定値は `auto` です。検索語と異なる文字種の登録文書がある場合、日英の概念辞書とBM25Fを使います。`ranking` に `classic` を指定すると従来のFTS5検索になります。
- `admin_index_document` は同じ `key` で更新できます。旧版から移行した場合は `index_stats` の `pending_reindex` を確認し、残りがある間は `admin_reindex` を実行します。
- 公開一次資料の定期取得は任意です。利用条件を確認して `npm start -- --web` で起動し、別の端末で `npm run sync:primary -- --watch` を実行します。通常の導入時には収集しません。[操作手順と比較結果](docs/indexing.md) を参照してください。
- `search_local` は複数の検索語が集まる箇所を最大190 UTF-16コード単位で抜粋します。
  `read_document` の本文を `body.slice(snippet_start, snippet_end)` で切り出すと、
  表示用の省略記号を除いた原文になります。語の一致率だけで引用の妥当性は決まりません。
  質問文では弱い一致を除外するため、部分一致を広く探す場合は短いキーワードを使ってください。
- `search_web` は公開検索語を外部へ送信します。researchモードでは根拠候補を取得します。
- `verify` は引用文字列と取得本文の照合です。意味の正しさは回答者が判断します。

独自目録は `catalog.local.json` に source、title、language の3項目を持つ配列として
用意し、`npm run build -- --catalog` で追加します。初期目録と合計2,000件まで、入力1 MiBまで。
生成物にURLと表題が含まれるため、非公開情報は投入しないでください。
本文の登録には `admin_index_document` を用います。

## 性能の測定

[外部ベンチマークの手順](benchmarks/external/README.md)に、利用条件、リーク監査、独立評価、RustXNGとの比較、回答の採点をまとめています。評価用の文書・設問・正解表は同梱していません。

[測定条件・結果・再現手順](docs/performance.md) に、登録文書の順位と抜粋の評価、
目録の初回・繰り返し検索の時間、模擬Web検索での同時要求の処理結果を掲載しています。

## 確認と制約

```sh
npm run typecheck
npm test
```

ライセンス・外部提供元の利用条件は正式リリース前の確認事項です。既存の本番検索性能はこの配布候補に
引き継がれません。初期目録はWeb全体を索引化するものではありません。
[セキュリティ](docs/security.md) ・ [検証結果](docs/validation.md) ・
[データ出所](data/PROVENANCE.md) ・ [依存関係の表示](docs/third-party.md)。

### 登録文書のセッション検索

`search_local` に `{"query":"/session 質問文","mine":true}` を渡すと、最大5回の検索と20件の本文確認を行います。通常の検索は従来どおり利用できます。外部検索は行いません。結果の順位と回答の確定は独立しています。候補は自動抽出であり、引用先の文脈を確認してください。位置は UTF-16 の開始位置と終端の直後です。本文確認の上限に達すると `session.truncated` を返し回答を保留します。

既設D1は Drizzle の 0002_facts まで順番に適用してください。ローカルSQLiteは起動時に更新されます。既存文書には再索引が必要です。管理用の完全なプロファイルで index_stats の pending_reindex を確認し、admin_reindex を未処理件数がゼロになるまで実行してください。

### セッションの検証情報

`search_local` の `/session ` モードでは、`session.routes` と `queries` が探索履歴です。
`session.audit` は根拠候補の状態（`evidence_state`）、探索の停止理由（`stop_reason`）、
返却した引用群の状態（`delivery_state`）を別々に示します。`GROUP_INCLUDED` は候補に
必要な引用群の収録を表し、真偽の保証ではありません。`unresolved` で不足した役割や
競合を確認してください。引用は一覧の limit とは独立しており、文書ID、版、UTF-16位置を
含みます。本文の版や参照範囲が変わった場合は検索をやり直してください。
セッション内のみで保持し、外部検索や別セッションへの送信は行いません。
