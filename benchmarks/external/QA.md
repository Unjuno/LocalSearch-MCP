# 最終回答のオフライン採点

`qa.py` は、採点者が保管する原本を点検し、別途実施した人手判定を集計する。Python 3.12 の標準ライブラリだけを使う。外部通信、検索、モデル呼び出し、復号、採点の自動化は行わない。検索順位、引用の妥当性、未知問題への汎化は別途測る。

## 入力と採点基準

- [FreshQA](https://github.com/freshllms/freshqa) のリポジトリは Apache-2.0。[外部シートの例](https://docs.google.com/spreadsheets/d/1_8mi-yuK30mvoDJu1KQXD6ODem7MKMcIgVAwDSzJkjM/edit?usp=sharing)への適用範囲は未確認。利用条件を確認した版の CSV を使い、再配布しない。先頭の警告 2 行は省略可。`TEST` だけを採点し、回答者には `question` だけを提示する。基準日までに変わった事実は採点前に独立検証し、正解の版を固定する。確認不能なら結果を保留する。[原論文 §2](https://arxiv.org/abs/2310.03214) に従って主答の正しさを Relaxed、付随する事実まで含む正しさを Strict で判定する。誤前提の訂正も確認する。
- [BrowseComp](https://openai.com/index/browsecomp/) は [simple-evals](https://github.com/openai/simple-evals) に MIT 表記がある。公式の難読化済み CSV（全 1,266 問）を使う。原典の利用条件と [平文・画像をネット公開しない要請](https://arxiv.org/abs/2504.12516) を守る。採点者は回答から最終短答を抽出し、正解との同値性を判定する。許容する数値誤差は事前に固定する。[原実装](https://github.com/openai/simple-evals/blob/main/browsecomp_eval.py) のモデル判定を再現した値とは区別する。固定コーパスの BrowseComp-Plus は別集計とする。

## 実行

原本と判定ファイルはリポジトリ外の非公開ディレクトリに置く。入手先、取得日時、権利、原本の SHA-256、採点基準日、対象件数、モデル、予算、採点手順を実験前に記録する。日付は `YYYY-MM-DD`。設問・解答・出典・canary・判定表を学習、公開ログ、Web 検索、製品の索引に送らない。

```sh
python3 -B benchmarks/external/qa.py freshqa "$SOURCE" \
  --sha256 "$DIGEST" --as-of "$DAY" --count "$TEST_COUNT" --grades "$GRADES"
python3 -B benchmarks/external/qa.py browsecomp "$SOURCE" \
  --sha256 "$DIGEST" --as-of "$DAY" --count 1266 --grades "$GRADES"
```

`--grades` を省くと入力点検だけを行う。各条件で同じ原本と日付を使い、採点者には条件名を伏せる。判定 CSV は 1 条件 1 ファイル、対象全件を各 1 行とする。

| 対象 | 判定 CSV のヘッダー | id |
| --- | --- | --- |
| FreshQA | `id,source_sha256,as_of,status,relaxed,strict` | 原本の id |
| BrowseComp | `id,source_sha256,as_of,status,correct` | ヘッダーを除く原本の行番号、0 始まり |

`source_sha256` は原本バイト列の小文字 16 進ダイジェスト、`as_of` は採点基準日。判定は正答 1、誤答 0。`status` が `ok` 以外の `empty`、`error`、`timeout` は全判定を 0 とし、分母に残す。出力は全体と分類別の件数、正答数、正答率（0〜1）。ID の重複・欠落、原本や基準日の不一致、判定の矛盾は集計を止める。照合だけでは原本の真正性、正解の鮮度、判定者の独立性、学習時の混入は保証できない。
