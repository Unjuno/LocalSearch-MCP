# 候補取得と順位融合を分けて比べる

[外部評価の利用条件・入力・制約](README.md)を先に確認する。対象はオフライン実験に限る。ここで選んだ設定を MCP、Web プロバイダー、本番の検索設定に読み込む経路はない。

## 実験の単位

同じ全文書を走査し、1問につき2列、各列最大70件を返す。各列の名前は入力順を識別するためのもの。採点用の正解表、質問ID、文書IDはスコア計算に渡さない。コンテンツ由来の情報と各列での順位だけを使う。文書の同一性には仮想URLを使う。

| 比較 | 固定するもの | 変えるもの |
|---|---|---|
| pool と pool_blend | 従来の候補・抜粋 | balanced の順位と候補列の順位を融合 |
| fields と fields_blend | 文書頻度を使った候補・抜粋 | 同上 |
| pool と fields | balanced、各列の上限、全文書、正解表 | 語の抽出、探索する本文長、重み、抜粋を一括変更 |
| fields_blend と pool | 同一の評価対象 | 候補生成と順位融合を一括変更 |

既存の pool は分割前の設問頻度を参照するため、確認側の語彙が選定側の候補に影響し得る。公開セットの分割は開発中の過適合を点検する用途に限る。独立測定には別作問の新しいセットと事前の重複監査を使う。

fields は語の重みを全文書の出現文書数から決める。2回の走査には同じ固定原本を使う。英数字は部分一致を避け、既存の語に短い略語・数値を追加。日本語は2文字と3文字の部分列。本文は先頭12,288文字まで。第1列は表題と本文の出現頻度を合算して飽和させ、第2列は異なる語の一致と表題を重視する。位置が近い異なる語の重みを合計して240文字の範囲を選び、前後を含む最大300文字を抜粋する。共通入力の最終上限は300 UTF-16単位。補助平面の文字が多い場合や長い単語では末尾が切れる。これは文書順位の評価で、抜粋による回答可能性は別途検証する。コーパスの2回走査はバッチ処理であり、オンライン検索の速度を表さない。

## 固定と再現

前提は README の環境と原本。以下で BASE_DIR はビルド済みの固定チェックアウトの絶対パス。変数 work、DATA、PRIVATE も絶対パスを使う。入出力はリポジトリ外に置き、候補は非公開とする。古いスキャナは fields で拒否される。実験を追加したソースからビルドする。

```sh
set -eu
umask 077
E=benchmarks/external
cargo test --release --locked --manifest-path "$E/shortlist/Cargo.toml" --target-dir "$work/target"
cargo build --release --locked --manifest-path "$E/shortlist/Cargo.toml" --target-dir "$work/target"
scanner="$work/target/release/lexical-shortlist"
# README の実行手順で "$work/$name.pool" を各公開セットについて作成済みとする
for name in scifact miracl mrtydi bright plus
do
  root="$DATA"
  if [ "$name" = scifact ]; then root="$DATA/scifact"; fi
  python3 -B "$E/candidates.py" "$name" "$root" "$work/$name.fields" --fields --scanner "$scanner"
done
python3 -B "$E/study.py" "$DATA" "$work" "$BASE_DIR" > "$work/selection.json"
sha256sum "$work/selection.json"
python3 -B "$E/study.py" "$DATA" "$work" "$BASE_DIR" --locked "$work/selection.json" > "$work/confirmation.json"
```

設定・監査結果・独立セットを固定後、別の空ディレクトリに private.pool と private.fields を用意する。候補を作る前に [重複監査](README.md) を完了し、確認・独立結果を見てから同じ設問で選び直さない。

```sh
mkdir "$work/blind"
python3 -B "$E/candidates.py" private "$PRIVATE" "$work/blind/private.pool"
python3 -B "$E/candidates.py" private "$PRIVATE" "$work/blind/private.fields" --fields --scanner "$scanner"
python3 -B "$E/study.py" "$PRIVATE" "$work/blind" "$BASE_DIR" --locked "$work/selection.json" --private > "$work/blind.json"
```

### 分割と選定

- 全公開設問から正規化後の完全一致と3文字集合の Jaccard 類似度0.8以上を連結し、連結成分ごとに分ける。各成分の辞書順最小文字列の UTF-8 SHA-256 先頭バイトが偶数なら選定、奇数なら確認。
- 両候補生成方式で独立に、現行と120組の順位融合を評価する。Mr. TyDi は MRR@100、他は nDCG@10。Plus は Evidence のみを選定に使用。5つの平均を最大化し、同値なら定義順。異なる指標の平均は今回の選定規則に限り、ベンチマークの公式総合点にはしない。
- 設定配列は下記の上3行の順。各順位にオフセットを加え、その逆数に割当比率を掛けて足す。不在の列は0点。同点なら balanced 順。たとえば [0,60,75] は balanced に40%、第1列に45%、第2列に15%を配分する。比率と順位は無次元で、加算後も無次元。
- 選定結果の先頭設定、データ・分割・コードの指紋、候補ハッシュと UTC 年を検証する。実行環境、依存パッケージ、原本のハッシュ、選定ファイル自身の完全性は別に記録する。入力が変化した場合は閉じた同一条件の測定として扱わない。

| 変数 | 意味・定義 | SI単位 | 定義域・前提 | 型 |
|---|---|---|---|---|
| offset | 各順位に加える定数 | 1 | 0、4、16、60 | 整数 |
| mass | 候補列への配分率 | 1（%表示） | 0、20、40、60、80、95、100 | 整数 |
| share | 候補列のうち第1列の割合 | 1（%表示） | 0、25、50、75、100 | 整数 |
| rank | 統合後または各列での順番 | 1 | 1以上、欠落時は投票なし | 整数 |
| macro | 5分野の主指標を等重みで平均 | 1 | 0〜1 | スカラー |

確認結果の systems.local は fields_blend。比較対象は pool、pool_blend、fields。95%区間は質問単位の対応付き再標本化。得点の上昇があっても、各問の退行と候補の欠落を調べる。RustXNG は README の evaluate.py を各候補ファイルごとに実行する。候補の異なる2システムを同条件の比較に使わない。

## 速度と同値性

timing.mjs は標準入力に replay.mjs と同じラベルなしの JSON Lines を受ける。入力の作成例を示す。計時は balanced の rerank のみ。両版で融合後の候補と返却 JSON 全体の完全一致を検査する。先頭設問で各8回ウォームアップし、設問・反復ごとに先行側を入れ替える。固定時計は2026年12月30日 UTC。統計は中央値と95パーセンタイル。通信・候補取得・融合・JSON 変換は含めない。

```bash
set -eo pipefail
python3 -B - "$work/scifact.pool" <<'PY' | node benchmarks/external/timing.mjs "$BASE_DIR" 3
import json, sys
with open(sys.argv[1], encoding="utf8") as f:
    for i, line in enumerate(f):
        row = json.loads(line)
        if "results" not in row:
            if row["queries"] != i or f.read(1):
                raise ValueError("invalid footer")
            break
        hits = [{s: r[s] for s in ("url", "title", "content", "position", "engine")} for r in row["results"]]
        print(json.dumps(dict(id=i, query=row["query"], results=hits)))
    else:
        raise ValueError("missing footer")
PY
```

必ず想定件数と照合する。完全性確認は evaluate.py または study.py の候補ハッシュ検証と併用する。共有環境の時間は変動する。WebやSitesの実測、回答の正答率、リリース判定には転用しない。

## 順位融合だけを別の候補に試す

公開データや正解表は不要。候補IDのリスト3本をJSON Linesで渡す。各列は重複なし、balanced は両列の和集合を再順位付けしたものに限る。出力は実験用ID列で、実際の出典やスコアは元の結果に保持する。例は合成ID。候補列の順番には意味があり、他の検索エンジンに同じ比率が適する保証はない。

```sh
echo '{"balanced":["c","a","b"],"first":["a","c"],"second":["b","c"]}' |
  python3 -B benchmarks/external/blend.py --config 0 60 75
```
