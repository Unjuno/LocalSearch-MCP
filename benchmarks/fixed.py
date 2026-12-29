"""Paired local retrieval. Only the separate public loader downloads datasets."""

import argparse
from collections import defaultdict
import hashlib
import json
import math
from pathlib import Path
import random
import statistics
import subprocess
import tempfile
import time
import unicodedata

import phase0 as p


def require(condition):
    if not condition:
        raise ValueError("Invalid benchmark input or unexpected engine state")


def clip(text, units):
    return text.encode("utf-16-le")[: units * 2].decode("utf-16-le", "ignore")


def normalized(text):
    return "".join(
        c for c in unicodedata.normalize("NFKC", text).casefold() if c.isalnum()
    )


def audit(queries):
    names = (
        subprocess.check_output(["git", "ls-files", "-z"], cwd=p.ROOT)
        .decode()
        .split("\0")
    )
    source = "\n".join(
        normalized((p.ROOT / name).read_text())
        for name in names
        if name and name.endswith((".md", ".js", ".mjs", ".ts", ".json", ".py", ".sql"))
    )
    qs = [normalized(row["q"]) for row in queries]
    require(all(qs))
    return dict(
        duplicates=len(qs) - len(set(qs)), source_matches=sum(q in source for q in qs)
    )


def inputs(docs, queries):
    # Only these three document fields and a plain query go to each engine.
    mapped = {}
    documents = {}
    truncated = 0
    for d in docs:
        ident = d["id"]
        require(isinstance(ident, str) and ident and ident not in mapped)
        source = (
            "https://example.org/d" + hashlib.sha256(ident.encode()).hexdigest()[:32]
        )
        title = d["title"].strip() or "Document"
        body = d["body"].strip() or title
        first = clip(title, 160)
        body = (title[len(first) :] + "\n" + body).strip()
        truncated += int(clip(body, 30000) != body)
        require(source not in documents and "\0" not in title + body)
        mapped[ident] = source
        documents[source] = dict(
            source=source, title=first.strip(), body=clip(body, 30000).strip()
        )
    require(documents and queries)
    labels = []
    texts = []
    for row in queries:
        rel = row["relevant"]
        excluded = set(row.get("excluded", []))
        require(len(rel) == len(set(rel)) and not excluded.intersection(rel))
        require(rel or row.get("negative") is True)
        labels.append(
            ({mapped[x] for x in rel}, {mapped[x] for x in excluded if x in mapped})
        )
        text = clip(row["q"].strip(), 180).strip()
        require(text and "\0" not in text)
        texts.append(text)
    changes = dict(
        body_clipped=truncated,
        query_clipped=sum(a != b["q"].strip() for a, b in zip(texts, queries)),
        prefix_duplicates=len(texts) - len(set(texts)),
    )
    return dict(sorted(documents.items())), texts, labels, changes


def native(indexer, folder, docs):
    path = folder / "input.jsonl"
    with path.open("w", encoding="utf-8") as f:
        for d in docs:
            print(p.js(dict(url=d["source"], title=d["title"], body=d["body"])), file=f)
    report = json.loads(
        subprocess.check_output(
            [indexer, "import", path, "--index", folder / "index-docs"],
            cwd=folder,
            env={"HOME": str(folder)},
            stderr=subprocess.DEVNULL,
        )
    )
    require(report["ok"] and report["imported"] == report["documents"] == len(docs))
    path.unlink()


def rank(ids, relevant, exclude):
    require(len(ids) == len(set(ids)))
    kept = [x for x in ids if x not in exclude][:10]
    hits = [i for i, x in enumerate(kept, 1) if x in relevant]
    first = hits[0] if hits else 0

    def dcg(ranks):
        return sum(1 / math.log2(i + 1) for i in ranks)

    return dict(
        hit1=int(first == 1),
        hit5=int(0 < first <= 5),
        mrr10=1 / first if first else 0,
        recall10=len(hits) / len(relevant) if relevant else 0,
        ndcg10=dcg(hits) / dcg(range(1, min(len(relevant), 10) + 1)) if relevant else 0,
        excluded=len(ids) - len(kept),
    )


def retrieve(call, arm, text, docs):
    name, args = (
        ("search_local", dict(mine=True))
        if arm == "local"
        else ("search", dict(mode="local_only"))
    )
    start = time.perf_counter()
    result = p.tool(call, name, query=text, limit=10, **args)
    elapsed = (time.perf_counter() - start) * 1000
    payload = p.payload(result)
    error = bool(result.get("isError"))
    items = [] if error else payload["results"]
    require(isinstance(items, list) and len(items) <= 10)
    if arm == "local" and not error:
        require(
            payload["external_requests"] == 0 and all(x["guide"] == 0 for x in items)
        )
    if arm == "rust":
        require(
            all(
                set(x["engines"]) == {"local_index"} and x["source_family"] == "local"
                for x in items
            )
        )
    ids = [x["source" if arm == "local" else "url"] for x in items]
    require(all(x in docs for x in ids))
    return (
        dict(
            ms=elapsed,
            tokens=len(p.encoders["o200k_base"].encode_ordinary(p.js(result))),
            error=int(error),
            empty=int(not items and not error),
            returned=len(ids),
            partial=int(
                bool(payload.get("partial") or payload.get("unresponsive_engines"))
            ),
        ),
        ids,
        items,
    )


def run(docs, queries, rx, indexer, build=native):
    p.verified(rx, "rustxng")
    documents, texts, labels, changes = inputs(docs, queries)
    rows = []
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        build(indexer, work, list(documents.values()))
        state = json.loads(
            subprocess.check_output(
                [rx, "--profile", "clean", "--check-config"],
                cwd=work,
                env={"HOME": tmp},
                stderr=subprocess.DEVNULL,
            )
        )
        require(
            state["ready"]
            and state["local_index"]
            and state["engines"] == 0
            and state["profile"] == "clean"
        )
        with p.mcp(p.ROOT, "local", False, reconnect=True) as local, p.mcp(
            rx, "rust", False, offline_home=work
        ) as rust:
            require(p.payload(p.tool(local, "index_stats"))["mine"] == 0)
            for document in documents.values():
                require(
                    p.payload(p.tool(local, "admin_index_document", **document))[
                        "created"
                    ]
                )
            require(p.payload(p.tool(local, "index_stats"))["mine"] == len(documents))
            for i, text in enumerate(texts):
                rel, excluded = labels[i]
                pair = {}
                arms = [("local", local), ("rust", rust)]
                for arm, call in arms[:: 1 if i % 2 == 0 else -1]:
                    stats, ids, items = retrieve(call, arm, text, documents)
                    stats.update(rank(ids, rel, excluded))
                    answer = queries[i].get("answer")
                    if answer:
                        stats["excerpt"] = int(
                            any(
                                d in rel and answer in x.get("snippet", "")
                                for d, x in zip(ids, items)
                            )
                        )
                        if arm == "local":
                            for d, x in zip(ids, items):
                                if d in rel:
                                    original = p.payload(
                                        p.tool(local, "read_document", id=x["id"])
                                    )
                                    require(
                                        original["body"] == documents[d]["body"]
                                        and original["source"] == d
                                        and answer in original["body"]
                                    )
                    pair[arm] = stats
                rows.append(pair)
    return rows, changes


def summarize(rows, clusters=None, negative=False):
    require(rows)
    out = dict(n=len(rows))
    for arm in ("local", "rust"):

        def values(key):
            return [r[arm][key] for r in rows]

        info = {k: sum(values(k)) for k in ("error", "empty", "excluded", "partial")}
        info.update({k: p.median_p95(values(k)) for k in ("ms", "tokens", "returned")})
        if not negative:
            info.update(
                {
                    k: round(statistics.fmean(values(k)), 6)
                    for k in ("ndcg10", "mrr10", "recall10", "hit1", "hit5", "excerpt")
                    if k in rows[0][arm]
                }
            )
        out[arm] = info
    if negative:
        return out
    bygroup = defaultdict(list)
    gains = []
    if clusters is None:
        clusters = range(len(rows))
    for key, r in zip(clusters, rows, strict=True):
        delta = r["local"]["ndcg10"] - r["rust"]["ndcg10"]
        gains.append(delta)
        bygroup[key].append(delta)
    pairs = [(sum(d), len(d)) for d in bygroup.values()]
    rng = random.Random(20261229)
    samples = []
    for _ in range(5000):
        draw = rng.choices(pairs, k=len(pairs))
        sums, sizes = zip(*draw)
        samples.append(sum(sums) / sum(sizes))
    samples.sort()
    out.update(
        groups=len(pairs),
        wins=sum(v > 0 for v in gains),
        losses=sum(v < 0 for v in gains),
        delta=round(statistics.fmean(gains), 6),
        ci95=[round(samples[i], 6) for i in (124, 4874)],
    )
    return out


if __name__ == "__main__":
    from public_sets import prepare

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--public",
        choices=["scifact", "miracl-ja", "mrtydi-ja", "bright"],
        required=True,
    )
    parser.add_argument("--rustxng", type=Path, required=True)
    parser.add_argument("--indexer", type=Path, required=True)
    args = parser.parse_args()
    stage = "dependencies"
    try:
        p.load()
        stage = "dataset"
        with tempfile.TemporaryDirectory() as tmp:
            docs, queries = prepare(args.public, Path(tmp))
        stage = "overlap"
        overlap = audit(queries)
        require(all(q["relevant"] for q in queries))
        stage = "paired"
        rows, changes = run(
            docs, queries, args.rustxng.resolve(), args.indexer.resolve()
        )
        stage = "summary"
        print(
            "FIXED",
            args.public,
            p.js(dict(documents=len(docs), **overlap, **changes, **summarize(rows))),
        )
    except Exception as exc:
        # Never forward child output, filenames, URLs, queries or judgments.
        import traceback

        frames = [
            f.lineno
            for f in traceback.extract_tb(exc.__traceback__)
            if Path(f.filename).name in {"fixed.py", "phase0.py", "public_sets.py"}
        ]
        raise SystemExit(
            f"Stopped at {stage} ({type(exc).__name__}, lines {frames})"
        ) from None
