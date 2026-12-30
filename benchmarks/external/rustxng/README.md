# RustXNG の隔離評価

[RustXNG v1.9.0](https://github.com/RustXNG/RustXNG/tree/dc1030f397aa38bdd9b683b503f0b235c825b3ab) の Git コミットと Cargo.lock を固定する。Git、tar、Rust 1.89 以降、C コンパイラが必要。検証環境は Linux x86_64、rustc と cargo 1.101.0、dev プロファイル、追加機能なし。初回ビルドでは GitHub と crates.io に接続する。生成物は AGPL-3.0-or-later の対象となるため、元の LICENSE と NOTICE を保持し、サイトへの組み込み・配布・公開は行わない。

このディレクトリで実行する。出力先はサイト外の新規ディレクトリを指定する。

```sh
work=$(mktemp -d)
sh build.sh "$work/rust"
python3 check.py "$work/rust"
```

第2引数に対象コミットを含む Git リポジトリを指定すると、ローカルの Git オブジェクトからソースを展開できる。ビルド用コピーの results モジュールに、順位を保って候補を渡す関数とドメイン分散を呼び出す関数を追加する。検索・採点の実装と既定の設定は変更しない。

両コマンドとも UTF-8 の JSON Lines を標準入力から読み、各質問の結果を `{"id":"q1","urls":["https://a.example/1"]}` の形式で標準出力に返す。評価中は外部検索も HTTP サーバーも使用しない。正解、判定、除外リストは送らない。

## 同じ文書集合で検索する場合

`"$work/rust/localindex" --limit 10` で各文書の URL・タイトル・本文を LocalIndex::add に渡す。最初の質問で commit し、文書数が入力と一致することを確認して LocalIndex::search を実行する。既定の strict、埋め込みなし、鮮度補正はクエリに応じた自動設定、言語指定なし。作業用の一時索引は終了時に破棄される。重複 URL や質問後の文書はエラーになる。

```jsonl
{"type":"doc","url":"https://a.example/1","title":"Telescope","content":"Lunar telescope"}
{"type":"query","id":"q1","query":"telescope"}
```

## 同じ候補を再順位付けする場合

`"$work/rust/replay"` は RustXNG の複数ソース用 ResultContainer::close_with_understanding と diversify_for_query を呼ぶ。検索エンジン名とエンジン内の1始まりの順位を指定する。順位の欠番を許可し、入力順を保って候補を処理する。各ソースの重みは1。関連度4、権威度8、一致度0.5、テキスト一致0.1、近似重複の統合あり、ドメイン分散の上限3を既定設定から取得する。複数ソース用の採点を常に使用するため、運用時の単一エンジン指定、クエリの振り分け、ライブ検索、最終回答の評価には使用しない。比較側と同じ件数で打ち切ってから採点する。

```jsonl
{"id":"q1","query":"telescope","results":[{"url":"https://a.example/1","title":"Telescope","content":"Lunar telescope","engine":"first","position":1},{"url":"https://b.example/1","title":"Biology","content":"Forest","engine":"second","position":1}]}
```

## 診断用の緩和条件

`"$work/rust/localindex" --relaxed --limit 10` は同一入力のまま公式の LocalIndex::search_loose を使用する。少なくとも1語の一致で候補になり、厳格モードの混在文字種に対する必須語条件も外れる。既定では rustxng-index search と同じ LocalIndex::search を呼び、1〜2語なら全語、3語以上なら6割を切り上げた語数の一致を要求する。両条件は別々に測定し、失敗時の切り替えや個別の有利な結果の選択は行わない。根拠は固定版の [CLI](https://github.com/RustXNG/RustXNG/blob/dc1030f397aa38bdd9b683b503f0b235c825b3ab/src/bin/rustxng-index.rs#L937-L945) と [LocalIndex](https://github.com/RustXNG/RustXNG/blob/dc1030f397aa38bdd9b683b503f0b235c825b3ab/src/localindex.rs#L509-L535) にある。
