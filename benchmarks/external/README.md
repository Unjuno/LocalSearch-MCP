# LocalSearch のオフライン検索評価

本番の MCP、プロバイダー、利用者のデータベースへ接続しない。製品側の設定や依存関係を変えずに、次の三つを区別して測定する。

1. まっさらなローカル索引での検索。LocalSearch の実際の MCP と RustXNG の LocalIndex に同じ文書列を入れる。
2. 共通候補の再順位付け。LocalSearch の fuse と balanced の rerank、RustXNG の ResultContainer と分散処理を呼ぶ。実際の Web 検索、情報源選択、本文取得、回答生成は範囲外。
3. [最終回答の判定](QA.md)。日時と原本を固定した人手判定を集計する。原本検査のみの実行では正答率を出さない。

## 適用範囲と利用条件

2026年12月30日確認。配布版と照合する SHA-256 は [sources.json](sources.json) に記録した。各配布元のデータカード、原典への帰属と利用目的を確認してから、利用可能なものだけを隔離環境に置く。著作物や第三者の記事に、配布コードのライセンスが一律に適用されるとは限らない。評価データの再配布は行わない。

| 系統・固定した範囲 | 評価方法 | 権利と注意点 |
|---|---|---|
| [BEIR](https://github.com/beir-cellar/beir) SciFact test、300問 | 5,183文書。nDCG@10、同じ質問IDと文書IDを除外 | [原典](https://github.com/allenai/scifact/blob/master/LICENSE.md)の主張と注釈は CC BY 4.0、抄録集合は ODC-By 1.0。BEIR 全体に一括適用しない |
| [MIRACL](https://github.com/project-miracl/miracl) v1.0 日本語 dev、860問 | 6,953,614段落。nDCG@10、Recall@100 | [設問](https://huggingface.co/datasets/miracl/miracl)と[コーパス](https://huggingface.co/datasets/miracl/miracl-corpus)は Apache-2.0 表示。Wikipedia 本文の帰属・継承条件も確認 |
| [Mr. TyDi](https://github.com/castorini/mr.tydi) v1.1 日本語 test、720問 | 7,000,027段落。[MRR@100、Recall@100](https://aclanthology.org/2021.mrl-1.12/) | [設問](https://huggingface.co/datasets/castorini/mr-tydi)・[本文](https://huggingface.co/datasets/castorini/mr-tydi-corpus)は Apache-2.0 表示。[Wikipedia の条件](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use)も確認。[MIRACLとの設問共有](https://arxiv.org/abs/2210.09984)があり、文書IDは流用しない |
| [BRIGHT](https://huggingface.co/datasets/xlangai/BRIGHT) robotics、101問 | 短文版61,961件。[除外指定](https://github.com/xlang-ai/BRIGHT/blob/main/run.py)を採点前に反映し nDCG@10 | CC BY 4.0 表示。正解と除外指定の重複を拒否。reasoning、解答、長文用IDは使わない |
| [BrowseComp-Plus](https://github.com/texttron/BrowseComp-Plus) 830問 | [100,195文書](https://huggingface.co/datasets/Tevatron/browsecomp-plus-corpus)。Evidence・Gold 別の nDCG@10 と Recall@5、100 | [設問](https://huggingface.co/datasets/Tevatron/browsecomp-plus)と本文は MIT 表示。原サイトの権利を保持。平文の公開禁止。候補上限により公式 Recall@1000 は未測定 |
| [FreshQA](https://github.com/freshllms/freshqa) TEST 500問、[BrowseComp](https://openai.com/index/browsecomp/) 1,266問 | FreshQA は Relaxed、Strict。BrowseComp は最終短答の同値性。検索順位から換算しない | コードはそれぞれ Apache-2.0、MIT 表示。外部シートの利用許諾は別確認。難読化済みファイルは行数確認と判定の照合に限定 |
| 非公開セット | 独立担当が評価前に作成・固定した日英の設問と本文を使用 | 開発者・順位から隔離。既存設問との一致を検査し、調整に利用したら次回は差し替える |

[候補生成・順位融合の比較と速度測定](STUDY.md) は任意の隔離実験。既定の評価と本番の検索設定には影響しない。

## 準備

Linux x86-64、Node 24（SQLite FTS5）、Python 3.12、Rust、Git、C コンパイラ、tar を使用。パッケージ・データ取得とオフライン測定を分ける。以下はリポジトリのルートで実行する。BASE は測定前に固定した比較コミット。DATA、PRIVATE はチェックアウト外の非公開ディレクトリ。ソース、実行可能ファイルとも信頼できるローカルビルドだけを指定する。

```sh
set -eu
umask 077
E=benchmarks/external
work=$(mktemp -d)
git worktree add --detach "$work/base" "$BASE"
npm ci && npm run build
(cd "$work/base" && npm ci && npm run build)
python3 -m venv "$work/venv"
. "$work/venv/bin/activate"
python3 -m pip install -r "$E/requirements.txt"
sh "$E/rustxng/build.sh" "$work/rust"
python3 -B "$E/rustxng/check.py" "$work/rust"
cargo build --locked --release --target-dir "$work/target" --manifest-path "$E/shortlist/Cargo.toml"
python3 -B -m unittest discover -s "$E"
```

[外部プロセス用のビルド](rustxng/README.md)は RustXNG の固定コミットを使用する。生成した AGPL 対象コード・実行ファイルを Worker やリポジトリへ入れない。NIST の [trec_eval](https://github.com/usnistgov/trec_eval) を別途ビルドし、環境変数 TREC_EVAL に実行ファイルの絶対パスを指定すると合成100問の指標照合も行う。

### 入力

- 公開ファイルは sources.json の各 URL から対応するファイル名で DATA 直下へ置く。SciFact は公式 ZIP と展開先の scifact/ を両方保持する。MIRACL と Mr. TyDi は別々の原本を使う。audit 群は分割間の重複検査用。
- Plus は [配布元の変換処理](https://github.com/texttron/BrowseComp-Plus/blob/046949032b0328319cc9a02663a759ec601d9402/scripts_build_index/decrypt_dataset.py) を隔離環境で使用する。plus-topics の6ファイルの query_id と query 列だけを配布順に読み、query に公式 transform_decrypt と配布元指定の canary を適用。設問中の CR、LF、タブをそれぞれ空白1個に変換し、ID、タブ、設問、LF の順で UTF-8 の bc-queries.tsv を作る。plus 群の検査は変換後のハッシュも確認する。出典・解答・正例・負例を検索入力へ渡さない。固定コミットの実ファイル名は qrel_golds.txt。
- PRIVATE には corpus.jsonl（_id、title、text）、queries.jsonl（_id、text）、qrels.tsv（見出しは query-id、corpus-id、score のタブ区切り）を置く。ID は一意、関連度は非負整数、全問最低1正例。公開データとは別に、ファイルのハッシュ、作成者の独立性、設問数、終了条件を事前固定する。
- 生の候補ファイルには設問と抜粋が含まれる。入力、候補、原票、索引、認証情報は Git、CI ログ、外部 API、本番へ渡さない。中断した出力は再利用しない。

```sh
python3 -B "$E/verify.py" "$DATA" scifact bright miracl mrtydi audit plus plus-topics freshqa browsecomp
python3 -B "$E/audit.py" --data "$DATA" --holdout "$PRIVATE/queries.jsonl" \
  --project "$PWD" --rustxng "$work/rust/source" --browsecomp "$DATA/bc-queries.tsv" \
  --freshqa "$DATA/fresh.csv" --browsecomp-original "$DATA/bc-official.csv" > "$work/audit.json"
```

監査は NFKC、casefold、空白・句読点削除後の完全一致と、文字3-gram集合の Jaccard 類似度0.8以上を分離する。静的ソースは正規化した全文の包含、既存テストは抽出可能な設問の完全一致・近似一致を検査する。一致は学習への使用を証明しない。言い換え、翻訳、未取得の学習データ、過去の非公開パネルは保証外。BrowseComp 本家は難読化されたセルの重複だけを確認する。

## 同条件比較

```sh
for name in private scifact bright miracl mrtydi plus
do
  root=$DATA
  case "$name" in
    private) root=$PRIVATE ;;
    scifact) root=$DATA/scifact ;;
  esac
  set --
  case "$name" in
    miracl|mrtydi) set -- --scanner "$work/target/release/lexical-shortlist" ;;
  esac
  python3 -B "$E/candidates.py" "$name" "$root" "$work/$name.pool" "$@"
  python3 -B "$E/evaluate.py" "$name" "$root" --pool "$work/$name.pool" \
    --baseline "$work/base" --rust "$work/rust" > "$work/$name.replay.json"
  case "$name" in
    private|scifact)
      python3 -B "$E/evaluate.py" "$name" "$root" --baseline "$work/base" \
        --rust "$work/rust" > "$work/$name.index.json"
      python3 -B "$E/evaluate.py" "$name" "$root" --baseline "$work/base" \
        --rust "$work/rust" --relaxed > "$work/$name.loose.json"
      ;;
  esac
done
python3 -B "$E/gate.py" "$work/audit.json" "$work"/*.replay.json "$work"/*.index.json \
  --private-queries "$PRIVATE_N" --private-docs "$PRIVATE_DOCS"
```

**索引検索**は文書順・入力文字列を共通化する。表題160、本文30,000、質問180 UTF-16コード単位で切り、件数を報告する。LocalSearch は Web 無効、mine=true、上位10件。初期ガイド6件は返却対象から外れるが、索引全体の統計に影響し得る。RustXNG は既定の厳格検索と追加の緩和検索を別集計する。物理索引、字句解析、通信経路は各実装に依存し、所要時間の直接比較には使えない。

**共通候補**は全件走査し、表題と本文先頭4,096文字の部分文字列一致から重み付き合計と長さ補正の2列を各70件作る。英数字4文字以上と日本語の2・3文字列を各問先着64種類まで使う。重みは語長（上限8）を出現設問数の平方根で割る。出現設問数が3と設問数の12分の1の大きい方を超える語は使わない。上位候補は設問集合に依存し、単発検索への一般化には限界がある。日本語大規模版は Rust で ASCII 大小文字を同一視し、他は Python の小文字化を使用する。mwmbl、wiby は同じ重みの入力列を区別する名前。両社への通信は行わない。

両実装へ同じバイト列で設問、各候補の仮想URL、表題160・抜粋300 UTF-16コード単位、列名と順位を渡す。原文に表題がない場合は空欄。同じ文書には同じ URL を付ける。ドメインは文書ごとに異なるため、実サイトの信頼性や集中度は再現しない。除外IDは順位付け後に適用し、上位100件まで採点。各問で実行順を交代し、正解表全体を分母に残す。正解が候補外なら得点に反映されない。空応答は0点。入力不備や実行失敗では集計を中止する。

## 判定と不確かさ

| 記号 | 意味・定義 | SI単位 | 範囲・前提 | 型 |
|---|---|---|---|---|
| k | 上位何件までを対象にするか | 1 | 正整数、実測深さ以内 | 整数スカラー |
| nDCG@10 | 関連度を線形利得とし、順位に1を足した値の底2対数で割った合計を理想順位で正規化 | 1 | 0〜1、理想利得が正 | 実数スカラー |
| MRR@k | 最初の正例の逆順位の平均。圏外は0 | 1 | 0〜1 | 実数スカラー |
| Recall@k | 全正例のうち上位に入った割合の設問平均 | 1 | 0〜1、正例あり | 実数スカラー |
| Hit@k | 上位に1正例以上含む設問の割合 | 1 | 0〜1 | 実数スカラー |

単位はすべて無次元。正例1件が2位なら Hit@5 と Recall@5 は1、逆順位は0.5、nDCG@10 は約0.631。差分は LocalSearch から相手を引く。設問単位の対応付き復元抽出を2,000回、固定シード20261230で実施し、差の95%区間を求める。重複設問・同一主題・複数指標・単独採点者の影響は補正されない。

ゲートは評価基盤だけを変更するときの順位一致検査である。対象全件を測り、基準版と全順位が一致し、保留設問の監査に問題がないことを要求する。欠測、順位差、未解決の重複は反映を止める。別途、既存の型検査、統合テスト、カタログ検査、ビルド成果物の一致も確認する。R2 の回答品質、R3 の総トークン、実 Web、製品リリースの判定には使用しない。
