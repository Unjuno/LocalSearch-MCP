"""Shared deterministic lexical shortlist. No relevance grades influence selection."""
import argparse
from collections import defaultdict
import gzip
import hashlib
import heapq
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from panels import NAMES, clip, documents, outside, panel, require, url

DEPTH = 70


def features(query):
    # Substrings, not a Japanese morphological analyzer. Fix both lanes in advance.
    terms = re.findall(r"[a-z0-9]{4,}|[ぁ-ヿ一-鿿々]+", query.lower())
    keys = {}
    for term in terms:
        if term.isascii():
            keys[term] = None
        else:
            for n in (3, 2):
                for i in range(len(term)-n+1):
                    part = term[i:i+n]
                    if re.search("[ァ-ヿ一-鿿々]", part):
                        keys[part] = None
    return list(keys)[:64]


def weighted_terms(queries):
    postings = defaultdict(list)
    for key, query in queries.items():
        for term in features(query):
            postings[term].append(key)
    for term, keys in postings.items():
        if len(keys) <= max(3, len(queries) // 12):
            yield term, min(8, len(term)) / math.sqrt(len(keys)), tuple(keys)


def pack(key, question, lanes):
    hits = []
    for engine, lane in zip(("mwmbl", "wiby"), lanes, strict=True):
        for rank, (doc, title, text) in enumerate(lane, 1):
            hits.append(dict(doc=doc, url=url(doc), title=clip(title, 160),
                             content=clip(text, 300), engine=engine, position=rank))
    return {"id": key, "query": question, "results": hits}


def shortlist(queries, corpus, seen):
    import ahocorasick
    automaton = ahocorasick.Automaton()
    for term, weight, keys in weighted_terms(queries):
        automaton.add_word(term, (term, weight, keys))
    require(len(automaton) > 0)
    automaton.make_automaton()
    heaps = {k: ([], []) for k in queries}
    for ordinal, (doc, title, text) in enumerate(corpus):
        require(doc and doc not in seen and isinstance(title, str) and isinstance(text, str))
        seen.add(doc)
        scores = {}
        for section, boost in ((title, 3), (text[:4096], 1)):
            if not section:
                continue
            # Count each distinct feature only once per field.
            matched = set()
            for _, (term, weight, keys) in automaton.iter(section.lower()):
                if term in matched:
                    continue
                matched.add(term)
                for key in keys:
                    if key not in scores:
                        scores[key] = [0., 0.]
                    scores[key][0] += weight * boost
                    scores[key][1] += weight
        norm = 1 / math.sqrt(100 + min(4096, len(text)))
        for key, (a, b) in scores.items():
            for h, score in zip(heaps[key], (a, b * norm)):
                if len(h) == DEPTH and score <= h[0][0]:
                    continue
                row = (score, -ordinal, doc, title[:170], text[:330])
                if len(h) < DEPTH:
                    heapq.heappush(h, row)
                else:
                    heapq.heapreplace(h, row)
    for key, query in queries.items():
        yield pack(key, query, [[item[2:] for item in sorted(h, reverse=True)] for h in heaps[key]])


def field_terms(queries):
    """Query-independent weights. Preserve acronyms and short numbers."""
    postings = defaultdict(list)
    for key, query in enumerate(queries.values()):
        terms = features(query)
        terms.extend(re.findall(r"(?<![a-z0-9])[a-z0-9]{2,3}(?![a-z0-9])", query.lower()))
        for term in dict.fromkeys(terms):
            postings[term].append(key)
    for term, keys in postings.items():
        yield term, 1. if term.isascii() or len(term) == 3 else .65, keys


def streamed(args, queries, inventory):
    if args.fields:
        version = subprocess.run([args.scanner, "--fields-version"], input=b"", capture_output=True,
                                 check=True, timeout=10)
        require(version.stdout.strip() == b"fields-v1")
    terms = field_terms(queries) if args.fields else weighted_terms(dict(enumerate(queries.values())))
    plan = dict(n=len(queries), depth=DEPTH, terms=list(terms), fields=args.fields)
    require(plan["terms"])
    with tempfile.TemporaryDirectory() as tmp:
        ids = Path(tmp) / "inventory"
        if args.name in ("mrtydi", "miracl"):
            names = ["mr.gz"] if args.name == "mrtydi" else [f"mir-{i}.gz" for i in range(14)]
            files = [outside(args.root / path) for path in names]
        else:
            files = [Path(tmp) / "documents.gz"]
            with gzip.open(files[0], "wt", encoding="utf8", compresslevel=1) as rows:
                for doc, title, text in documents(args.name, args.root):
                    require(doc and isinstance(title, str) and isinstance(text, str))
                    row = dict(docid=doc, title=title, text=text[:12288])
                    rows.write(json.dumps(row, ensure_ascii=False) + "\n")
        cmd = [args.scanner, ids, *files]
        with (Path(tmp) / "lanes").open("w+b") as lines:
            subprocess.run(cmd, input=json.dumps(plan).encode(), stdout=lines, stderr=subprocess.DEVNULL, check=True)
            lines.seek(0)
            for key, question in queries.items():
                yield pack(key, question, [json.loads(lines.readline()) for _ in range(2)])
            inventory["count"] = int(lines.readline())
            require(not lines.read(1))
        # Stream IDs separately after ranking. No labels reach the scanner.
        inventory["ids"] = ids
        yield None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", choices=NAMES)
    parser.add_argument("root", type=outside)
    parser.add_argument("pool", type=outside)
    parser.add_argument("--scanner", type=outside, help="Compiled streaming scanner")
    parser.add_argument("--fields", action="store_true", help="Two-pass field and passage experiment")
    args = parser.parse_args()
    require(bool(args.scanner) == (args.fields or args.name in ("miracl", "mrtydi")))
    queries, labels = panel(args.name, args.root)
    if args.name == "plus":
        gold_q, gold = panel(args.name, args.root, True)
        require(gold_q == queries)
    seen = set()
    digest = hashlib.sha256()
    os.umask(0o077)
    with args.pool.open("xb") as dest:
        inventory = {}
        rows = (streamed(args, queries, inventory) if args.scanner
                else shortlist(queries, documents(args.name, args.root), seen))
        for row in rows:
            if row is None:
                needed = {d for rel in labels.values() for d, grade in rel.items() if grade >= 0}
                if args.name == "plus":
                    needed.update(doc for rel in gold.values() for doc in rel)
                with inventory["ids"].open(encoding="utf8") as ids:
                    for line in ids:
                        needed.discard(line.rstrip("\n"))
                require(not needed)
                continue
            line = (json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
            digest.update(line)
            dest.write(line)
        if not args.scanner:
            require(all(doc in seen for v in labels.values() for doc, grade in v.items() if grade >= 0))
        if args.name == "plus" and not args.scanner:
            require(all(doc in seen for v in gold.values() for doc in v))
        footer = {"dataset": args.name, "documents": inventory.get("count", len(seen)), "queries": len(queries),
                  "pool_sha256": digest.hexdigest()}
        dest.write((json.dumps(footer) + "\n").encode())
    print(json.dumps(footer))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("Candidate generation incomplete. Check the input set, tools and fresh output path.")
