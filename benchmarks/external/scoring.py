"""TREC linear-gain metrics. Empty rankings and recorded errors stay in the mean."""
from math import log2
import random
from statistics import fmean

from panels import require


def score(docids, judgments, cutoff=10):
    require(len(docids) == len(set(docids)))
    positives = sorted((x for x in judgments.values() if x > 0), reverse=True)
    require(positives and cutoff >= 10)
    grades = [judgments.get(d, 0) for d in docids[:cutoff]]
    require(all(x >= 0 for x in grades))
    ranks = [i for i, v in enumerate(grades, 1) if v > 0]

    def dcg(v):
        return sum(g / log2(i + 2) for i, g in enumerate(v[:10]))

    values = {"ndcg10": dcg(grades) / dcg(positives)}
    for n in [1, 5, 10, 100, 1000]:
        if n <= cutoff:
            hits = sum(r <= n for r in ranks)
            values[f"hit{n}"] = int(hits > 0)
            values[f"recall{n}"] = hits / len(positives)
            values[f"mrr{n}"] = 1 / ranks[0] if hits else 0
    return values


def paired(rows, ref, metric):
    diffs = [a[metric] - b[metric] for a, b in zip(rows, ref, strict=True)]
    rng = random.Random(20261230)
    bs = sorted(fmean(rng.choices(diffs, k=len(diffs))) for _ in range(2000))
    return dict(mean=fmean(diffs), wins=sum(x > 0 for x in diffs),
                losses=sum(x < 0 for x in diffs), ties=diffs.count(0),
                ci95=[bs[49], bs[1949]])


def summarize(labels, runs, cutoff):
    scores, report = {}, {"n": len(labels), "systems": {}, "paired": {}}
    for system, result in runs.items():
        require(set(result) == set(labels))
        scores[system] = rows = [score(result[q], labels[q], cutoff) for q in labels]
        report["systems"][system] = {
            **{m: fmean(x[m] for x in rows) for m in rows[0]},
            "empty": sum(not v for v in result.values()),
        }
    for system in runs:
        if system != "local":
            report["paired"]["local_minus_" + system] = {
                metric: paired(scores["local"], scores[system], metric)
                for metric in ["ndcg10", "hit5"] + (["mrr100"] if cutoff >= 100 else [])
            }
    return report
