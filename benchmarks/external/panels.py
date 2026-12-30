"""Read frozen public splits or an externally authored private BEIR-style panel."""
from collections import defaultdict
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NAMES = ("scifact", "miracl", "mrtydi", "bright", "plus", "private")


def outside(path):
    path = Path(path).resolve()
    if path.is_relative_to(ROOT):
        raise ValueError("Use a private directory outside the checkout")
    return path


def require(ok):
    if not ok:
        raise ValueError("Invalid panel or run, no scores issued")


def parquet(path, columns):
    import pyarrow.parquet as pq
    for batch in pq.ParquetFile(outside(path)).iter_batches(batch_size=256, columns=columns):
        yield from batch.to_pylist()


def topics(name, root):
    if name in ("private", "scifact"):
        with outside(root / "queries.jsonl").open(encoding="utf8") as f:
            for line in f:
                row = json.loads(line)
                yield row["_id"], row["text"]
    elif name == "bright":
        for row in parquet(root / "bright-examples.parquet", ["id", "query"]):
            yield row["id"], row["query"]
    else:
        path = {"miracl": "mir-topics-dev.tsv", "mrtydi": "mr-topics-test.tsv",
                "plus": "bc-queries.tsv"}[name]
        with outside(root / path).open(encoding="utf8") as f:
            for line in f:
                yield line.rstrip("\r\n").split("\t", 1)


def judgments(name, root, gold=False):
    """Only the evaluator reads grades. BEIR's query file spans multiple splits."""
    if name == "bright":
        for row in parquet(root / "bright-examples.parquet", ["id", "gold_ids", "excluded_ids"]):
            for doc in row["gold_ids"]:
                yield row["id"], doc, 1
            for doc in row["excluded_ids"]:
                yield row["id"], doc, -1
        return
    path = {"scifact": "qrels/test.tsv", "private": "qrels.tsv", "miracl": "mir-qrels-dev.tsv",
            "mrtydi": "mr-qrels-test.tsv", "plus": "qrel_golds.txt" if gold else "qrel_evidence.txt"}[name]
    with outside(root / path).open(encoding="utf8") as f:
        if name in ("private", "scifact"):
            rows = csv.reader(f, delimiter="\t")
            require(next(rows) == ["query-id", "corpus-id", "score"])
            for qid, doc, grade in rows:
                require(int(grade) >= 0)
                yield qid, doc, int(grade)
        else:
            for line in f:
                qid, _, doc, grade = line.split()
                require(int(grade) >= 0)
                yield qid, doc, int(grade)


def panel(name, root, gold=False):
    q = {}
    for key, value in topics(name, root):
        key = str(key)
        require(key and key not in q and isinstance(value, str) and value.strip())
        q[key] = value.strip()
    labels = defaultdict(dict)
    for key, doc, grade in judgments(name, root, gold):
        key, doc = str(key), str(doc)
        require(key in q and doc and doc not in labels[key])
        labels[key][doc] = grade
    if name == "scifact":
        q = {k: v for k, v in q.items() if k in labels}
    require(q and set(q) == set(labels) and all(max(v.values()) > 0 for v in labels.values()))
    expected = {"scifact": 300, "miracl": 860, "mrtydi": 720, "bright": 101, "plus": 830}
    require(len(q) == expected.get(name, len(q)))
    return q, dict(labels)


def documents(name, root):
    if name in ("scifact", "private"):
        with outside(root / "corpus.jsonl").open(encoding="utf8") as f:
            for line in f:
                x = json.loads(line)
                yield str(x["_id"]), x.get("title", ""), x["text"]
    elif name == "bright":
        for x in parquet(root / "bright-documents.parquet", ["id", "content"]):
            yield str(x["id"]), "", x["content"]
    elif name == "plus":
        for i in range(7):
            for x in parquet(root / f"bcdoc-{i}.parquet", ["docid", "text"]):
                yield str(x["docid"]), "", x["text"]
    else:
        raise ValueError("Use the streaming Japanese scanner")


def clip(text, n):
    """Prefix in UTF-16 code units. Never split a surrogate pair."""
    return text.encode("utf-16-le")[:2*n].decode("utf-16-le", errors="ignore").strip()


def url(doc):
    from hashlib import sha256
    return "https://d" + sha256(doc.encode()).hexdigest()[:24] + ".example.org/"
