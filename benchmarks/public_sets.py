"""Pinned offline retrieval inputs. Use a private temporary work directory.

Only the publisher's fixed files are fetched. No dataset script, user input,
query, judgment or retrieval result is sent. Documents never carry labels.
The Japanese and BRIGHT pools are diagnostics, not leaderboard runs.
"""
from collections import defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import tempfile
import urllib.request
import zipfile

HF = "https://huggingface.co/datasets/"
SCI = "https://public.ukp.informatik.tu-darmstadt.de/thakur/BEIR/datasets/scifact.zip"
MIR = HF + "miracl/miracl/resolve/5be20db9509754dadad47689368639fcec739c00/miracl-v1.0-ja/"
MIR_DOCS = HF + "miracl/miracl-corpus/resolve/a7362f0b9d54dce8a8af3cd42a8cf2a5ef570475/miracl-corpus-v1.0-ja/"
TYDI = HF + "castorini/mr-tydi/resolve/1da9e1046040ae5063dccfc30183d182e14ef49d/mrtydi-v1.1-japanese/ir-format-data/"
TYDI_DOCS = HF + "castorini/mr-tydi-corpus/resolve/3a3aa212bbe94a8cc0dc858710a3dad49d532054/mrtydi-v1.1-japanese/"
BRIGHT = HF + "xlangai/BRIGHT/resolve/8c3fa985016abc6b0e914d82dd01950e0669c0b7/"
MIR_SHARDS = (
    "c205bf3cece2098f3357fdb1b096e9ed0fd257632dd52b8d9095d01e07c61172",
    "2d1b8be5ab579604ccc483bebe170dec2b5d0fdcf54a7eb4d1f3dada72795306",
    "8992797e86cb16e9be395aae7c68ee2f7be043af638863fb0d36f6cdeb7a02a8",
    "8d0f12ce5aa5b3feca45c80ba4aed6abaa4a01d754e309bd8004bd8f181ba92b",
    "c32936efa13c72a32c75986dac3737c7d85db103ffabc7d8023320fac7446c57",
    "4fbf518b8ec8f57298fa23ffe52863410641173ee368a244863e60ed8b985e62",
    "6d55eb02dfa62b79662e3829a3ef223312374699d528b5af6643e0678bd6d517",
    "fe74fbd9c3965bffc848f74296e8f3fd7db9d63c1b4c62903d1a9779276a963c",
    "0abb18418c92d8013cad727dfffcc3fa719c14f818654f9800d7ebee8748f83a",
    "1129864292948a2c8d479aef61ba020d4870cabc3d28e3baed5c8cabee07fe98",
    "859b4cce1009e965e3663ce606d49de355ee82362028f6b6ecd0bf3f237b85ec",
    "216585793ed7c836eb66a4b5c982025e79a0d0184715d24a404ce0ee009931ce",
    "92a950e46775d5c2aebe5e58f1498ddcf16e3e35dafb07f4f04fd3cd9cb64ba3",
    "98acce36aa778df24f24be39965a2654cf7fbd923c09acc9eede8d91dc2b081a",
)


def _require(ok):
    if not ok:
        raise ValueError("Unexpected benchmark data")


def _fetch(work, url, digest, limit=20_000_000):
    target = work / digest
    if target.exists():
        _require(not target.is_symlink() and target.stat().st_size <= limit)
        with target.open("rb") as src:
            _require(hashlib.file_digest(src, "sha256").hexdigest() == digest)
        return target
    with tempfile.TemporaryDirectory(dir=work) as temp:
        part = Path(temp) / "download"
        checksum = hashlib.sha256()
        with urllib.request.urlopen(url, timeout=180) as src, part.open("xb") as out:
            _require(src.status == 200 and src.url.startswith("https://"))
            while chunk := src.read(1024 * 1024):
                _require(out.tell() + len(chunk) <= limit)
                out.write(chunk)
                checksum.update(chunk)
        _require(checksum.hexdigest() == digest)
        part.replace(target)
    return target


def _questions(topics, judgments, lang, counts):
    relevant = defaultdict(list)
    seen = set()
    pool = set()
    for qid, did, grade in judgments:
        _require(qid in topics and did and grade in ("0", "1") and (qid, did) not in seen)
        seen.add((qid, did))
        pool.add(did)
        if grade == "1":
            relevant[qid].append(did)
    _require((len(relevant), len(seen), len(pool)) == counts)
    _require(set(relevant) == {qid for qid, _ in seen})
    queries = [dict(q=topics[qid], lang=lang, relevant=ids) for qid, ids in relevant.items()]
    return queries, pool


def _scifact(work):
    path = _fetch(work, SCI, "536e14446a0ba56ed1398ab1055f39fe852686ecad24a6306c80c490fa8e0165")
    with zipfile.ZipFile(path) as z:
        # Read only these named members in memory. Never extract paths or load train qrels.
        topics = {row["_id"]: row["text"] for row in map(json.loads, z.open("scifact/queries.jsonl"))}
        _require(len(topics) == 1109)
        lines = z.read("scifact/qrels/test.tsv").decode().splitlines()[1:]
        queries, _ = _questions(topics, (s.split("\t") for s in lines), "en", (300, 339, 283))
        docs = [dict(id=r["_id"], title=r["title"], body=r["text"])
                for r in map(json.loads, z.open("scifact/corpus.jsonl"))]
    _require(len(docs) == 5183)
    return docs, queries


def _japanese(name, work):
    if name == "miracl-ja":
        topics = _fetch(work, MIR + "topics/topics.miracl-v1.0-ja-dev.tsv",
                        "1904b9bf0fc52e1b684daa7539b2bcfdd90122e603ffbcf6b5065a0e210525b0")
        qrels = _fetch(work, MIR + "qrels/qrels.miracl-v1.0-ja-dev.tsv",
                       "1e2a60ba96b889bd076adea950e7e83a2d083f671955a5ab3e9bdc332b492e5f")
        shards = [(MIR_DOCS + f"docs-{i}.jsonl.gz", pin) for i, pin in enumerate(MIR_SHARDS)]
        counts = (860, 8354, 8066)
    else:
        topics = _fetch(work, TYDI + "topics.test.txt",
                        "c3337fba36d2e12cc6c5138d3d85f8f5aa5b17d7478b8a6ebf0d49efdaf4b061")
        qrels = _fetch(work, TYDI + "qrels.test.txt",
                       "669c6e24df07d6dc65cbe1a53de45a58eee1438e367c957e7dab2c9ef1d6a663")
        shards = [(TYDI_DOCS + "corpus.jsonl.gz",
                   "51c19472cbdd4a36e84548dec3db0667a5c05747d356c696a6c61c1c29fbb4eb")]
        counts = (720, 923, 880)
    lines = topics.read_text("utf-8").splitlines()
    questions = dict(line.split("\t", 1) for line in lines)
    _require(len(questions) == len(lines) == counts[0])
    rows = (line.split() for line in qrels.read_text("utf-8").splitlines())
    queries, pool = _questions(questions, ((q, d, g) for q, _, d, g in rows), "ja", counts)
    docs = []
    for url, pin in shards:
        path = _fetch(work, url, pin, 1_100_000_000)
        with gzip.open(path, "rb") as src:
            for row in map(json.loads, src):
                if row["docid"] in pool:
                    docs.append(dict(id=row["docid"], title=row["title"], body=row["text"]))
    _require(len(docs) == len(pool) and {r["id"] for r in docs} == pool)
    return docs, queries


def _bright_pool(rows, examples, extra):
    queries = []
    gold = set()
    for r in examples:
        excluded = [i for i in r["excluded_ids"] if i != "N/A"]
        queries.append(dict(q=r["query"], lang="en", relevant=r["gold_ids"], excluded=excluded))
        gold.update(r["gold_ids"])
    corpus = {r["id"]: r["content"] for r in rows}
    _require(len(corpus) == len(rows) and gold <= corpus.keys())
    _require(all(set(q["excluded"]) <= corpus.keys() for q in queries))
    distractors = sorted(corpus.keys() - gold, key=_order)[:extra]
    _require(len(distractors) == extra)
    # Neither the path-like id nor the reference reasoning is a searchable field.
    docs = [dict(id=i, title="", body=corpus[i]) for i in sorted(gold.union(distractors), key=_order)]
    return docs, queries


def _bright(work):
    from pyarrow import parquet
    suffix = "/economics-00000-of-00001.parquet"
    ex = _fetch(work, BRIGHT + "examples" + suffix,
                "2a79f0f3a881c7c03a258cf8ef8ac2db1ca9080963252d9a020bb45a264aa037")
    doc = _fetch(work, BRIGHT + "documents" + suffix,
                 "f3ba8a0fbc9a9aed07b4970cc686e32cfefcd06d6922402587adf871f006394c")
    examples = parquet.read_table(ex, columns=["id", "query", "gold_ids", "excluded_ids"]).to_pylist()
    rows = parquet.read_table(doc, columns=["id", "content"]).to_pylist()
    _require(len(examples) == len({r["id"] for r in examples}) == 103 and len(rows) == 50220)
    docs, queries = _bright_pool(rows, examples, 2000)
    _require(len(docs) == 2800)
    return docs, queries


def _order(key):
    return hashlib.sha256(key.encode()).digest()


def _validate(docs, queries):
    ids = {d["id"] for d in docs}
    _require(len(ids) == len(docs) and ids and queries)
    for d in docs:
        _require(isinstance(d["id"], str) and d["id"] and isinstance(d["title"], str))
        _require(isinstance(d["body"], str) and d["body"].strip())
    for q in queries:
        relevant = set(q["relevant"])
        _require(isinstance(q["q"], str) and q["q"].strip() and q["lang"] in ("en", "ja"))
        _require(relevant and relevant <= ids and len(relevant) == len(q["relevant"]))
        _require(relevant.isdisjoint(q.get("excluded", [])))


def prepare(name, work: Path):
    """Return documents and separate evaluator inputs. Caller removes work after use."""
    if name not in ("scifact", "miracl-ja", "mrtydi-ja", "bright"):
        raise ValueError("Unknown public set")
    _require(not work.resolve().is_relative_to(Path(__file__).resolve().parents[1]))
    work.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        if name == "scifact":
            docs, queries = _scifact(work)
        elif name == "bright":
            docs, queries = _bright(work)
        else:
            docs, queries = _japanese(name, work)
        _validate(docs, queries)
        return sorted(docs, key=lambda d: _order(d["id"])), queries
    except ImportError:
        raise RuntimeError("Install pyarrow for BRIGHT") from None
    except Exception as exc:
        # Network exceptions may include signed redirects. Never print them or raw rows.
        raise RuntimeError(f"Public set preparation failed ({type(exc).__name__})") from None
