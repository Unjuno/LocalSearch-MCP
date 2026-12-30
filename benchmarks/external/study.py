"""Offline-only rank fusion study. Public folds are for development, never blind claims."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
from statistics import fmean
import sys

from audit import normalize, trigrams
from evaluate import ask, check_footer, clean, process, wire
from panels import NAMES, outside, panel, require, url
from scoring import score, summarize

PUBLIC = NAMES[:-1]
BASE = (0, 0, 0)
GRID = [BASE] + [(k, a, b) for k in (0, 4, 16, 60)
                 for a in (20, 40, 60, 80, 95, 100) for b in (0, 25, 50, 75, 100)]


def split(panels):
    """Assign connected components of normalized near duplicates as a unit."""
    texts = sorted({normalize(q) for qs in panels.values() for q in qs.values()})
    require(texts and texts[0])
    grams = [trigrams(t) for t in texts]
    groups = list(range(len(texts)))

    def root(i):
        while groups[i] != i:
            groups[i] = groups[groups[i]]
            i = groups[i]
        return i

    for i, a in enumerate(grams):
        for j in range(i):
            b = grams[j]
            if not a or 5 * min(len(a), len(b)) < 4 * max(len(a), len(b)):
                continue
            shared = len(a & b)
            if 5 * shared >= 4 * (len(a) + len(b) - shared):
                low, high = sorted((root(j),root(i)))
                groups[high] = low
    by_text = {t: hashlib.sha256(texts[root(i)].encode()).digest()[0] % 2 for i, t in enumerate(texts)}
    return {n: {k: by_text[normalize(q)] for k, q in qs.items()} for n, qs in panels.items()}


def blend(order, positions, config):
    """Mix reciprocal ranks. Missing lane = no vote. Stable ties follow balanced."""
    offset, mass, share = config
    if not mass:
        return order

    def weight(rank, amount):
        return amount / (offset + rank) if rank else 0.

    def value(pair):
        rank, doc = pair
        first, second = positions[doc]
        return (weight(rank, (100 - mass)*100) + weight(first, mass*share)
                + weight(second, mass*(100 - share)))

    return [doc for _, doc in sorted(enumerate(order, 1), key=value, reverse=True)]


def read_pool(name, path, questions, include, checkout):
    digest = hashlib.sha256()
    sent = hashlib.sha256()
    rows = {}
    with path.open("rb") as source, process([shutil.which("node"), str(Path(__file__).with_name("replay.mjs")),
                                             str(checkout)]) as child:
        for i, (key, question) in enumerate(questions.items()):
            raw = source.readline()
            digest.update(raw)
            row = json.loads(raw)
            require(row["id"] == key and row["query"] == question)
            if key not in include:
                continue
            lanes = {"mwmbl": {}, "wiby": {}}
            ids, hits = {}, []
            for hit in row["results"]:
                lane = lanes[hit["engine"]]
                doc = hit["doc"]
                require(hit["url"] == url(doc) and doc not in lane and len(lane) < 70)
                require(hit["position"] == len(lane) + 1)
                lane[doc] = hit["position"]
                ids[hit["url"]] = doc
                hits.append({k: hit[k] for k in ("url", "title", "content", "position", "engine")})
            msg = wire(dict(id=i, query=question, results=hits))
            sent.update(msg)
            order = ask(child, msg, i, ids)
            require(len(order) == len(ids))
            rows[key] = order, {d: tuple(lane.get(d) for lane in lanes.values()) for d in order}
        footer = json.loads(source.readline())
        require(not source.read(1) and len(rows) == len(include))
        check_footer(footer, name, len(questions), digest.hexdigest())
    return rows, dict(footer, input_sha256=sent.hexdigest())


def ranks(name, rows, labels, config):
    return {k: clean(name, k, blend(order, pos, config), labels, 100)
            for k, (order, pos) in rows.items()}


def select(inputs):
    reports = []
    for config in GRID:
        values = {}
        for name, (rows, labels) in inputs.items():
            metric = "mrr100" if name == "mrtydi" else "ndcg10"
            runs = ranks(name, rows, labels, config)
            values[name] = fmean(score(run, labels[k], 100)[metric] for k, run in runs.items())
        reports.append(dict(config=config, macro=fmean(values.values()), scores=values))
    return sorted(reports, key=lambda x: x["macro"], reverse=True)


def fingerprint(checkout, panels, folds, root):
    code = hashlib.sha256()
    here = Path(__file__).resolve().parent
    files = [here / f for f in ("study.py", "audit.py", "scoring.py", "panels.py", "evaluate.py", "replay.mjs")]
    files.extend(sorted((checkout / "lib").rglob("*.ts")))
    files.append(checkout / "package-lock.json")
    for f in files:
        code.update(hashlib.sha256(f.read_bytes()).digest())
    payload = [panels, folds]
    if "plus" in panels:
        payload.append(panel("plus", root, True)[1])
    data = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    return dict(code=code.hexdigest(), data=data, utc_year=datetime.now(timezone.utc).year)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("root", type=outside)
    p.add_argument("pools", type=outside)
    p.add_argument("checkout", type=Path)
    p.add_argument("--locked", type=outside, help="Selection report frozen before confirmation")
    p.add_argument("--private", action="store_true", help="Use only with a locked report")
    args = p.parse_args()
    require(not args.private or args.locked)
    lock = json.loads(args.locked.read_text()) if args.locked else None
    if args.locked:
        require(lock["stage"] == "select")
    names = ("private",) if args.private else PUBLIC
    panels = {n: panel(n, args.root / n if n == "scifact" else args.root) for n in names}
    folds = {} if args.private else split({n: q for n, (q, _) in panels.items()})
    report = dict(stage="private" if args.private else "confirm" if lock else "select", inputs={}, n={})
    report["fingerprint"] = fingerprint(args.checkout, panels, folds, args.root)
    if lock:
        for field in ("code", "utc_year") if args.private else ("code", "utc_year", "data"):
            require(lock["fingerprint"][field] == report["fingerprint"][field])
        for family in ("pool", "fields"):
            require({tuple(t["config"]) for t in lock[family]} == set(GRID) and len(lock[family]) == len(GRID))
            require(lock[family][0]["macro"] == max(t["macro"] for t in lock[family]))
    families = {}
    for family in ("pool", "fields"):
        inputs = {}
        for name, (queries, labels) in panels.items():
            target = {k: v for k, v in labels.items() if args.private or folds[name][k] == int(bool(lock))}
            require(target)
            file = name + "." + family
            rows, meta = read_pool(name, outside(args.pools / file), queries, target, args.checkout.resolve())
            if lock and not args.private:
                require(meta["pool_sha256"] == lock["inputs"][file]["pool_sha256"])
            report["inputs"][file] = meta
            report["n"][name] = len(target)
            inputs[name] = rows, target
        if lock:
            families[family] = inputs
        else:
            report[family] = select(inputs)
    if lock:
        report["configs"] = {key: lock[key][0]["config"] for key in families}
        require(all(tuple(c) in GRID for c in report["configs"].values()))
        for name in names:
            labels = families["pool"][name][1]
            runs = {}
            for key, sets in families.items():
                rows = sets[name][0]
                runs[key] = ranks(name, rows, labels, BASE)
                runs[key+"_blend"] = ranks(name, rows, labels, report["configs"][key])
            for section in ([name, "gold"] if name == "plus" else [name]):
                if section == "gold":
                    gold = panel(name, args.root, True)[1]
                    labels = {k: gold[k] for k in labels}
                report[section] = summarize(labels, {"local": runs["fields_blend"],
                                                     **{k: v for k, v in runs.items() if k != "fields_blend"}}, 100)
    print(json.dumps(report, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("Study incomplete. Check inputs, frozen settings and the offline build.")
