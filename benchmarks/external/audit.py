"""Aggregate-only offline question overlap audit. No retrieval or answer scores."""

import argparse
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import re
import unicodedata

from qa import private_bytes, records


def external(path):
    path = path.resolve(strict=True)
    if path.is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError("use benchmark files outside checkout")
    return path


def normalize(text):
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold()
                   if not c.isspace() and not unicodedata.category(c).startswith("P"))


def trigrams(text):
    return {text[i:i + 3] for i in range(len(text) - 2)}


def overlaps(panels):
    """Count unordered row pairs. Near pairs exclude equal normalized strings."""
    rows = [(name, text) for name, values in panels.items() for text in values]
    grams = [trigrams(text) for _, text in rows]
    freq = Counter(g for items in grams for g in items)
    postings, exact = defaultdict(list), defaultdict(list)
    counts, affected, exact_unique = defaultdict(Counter), defaultdict(set), defaultdict(set)

    def add(i, j, kind):
        names = tuple(sorted((rows[i][0], rows[j][0])))
        counts[names][kind] += 1
        if kind == "exact":
            exact_unique[names].add(rows[i][1])
        affected[names].update((i, j))

    for i, (_, text) in enumerate(rows):
        for j in exact[text]:
            add(i, j, "exact")
        exact[text].append(i)
        items = grams[i]
        # At Jaccard >= 4/5 each set can miss at most floor(size/5)
        # elements of the other. The first shared gram in global order
        # must therefore occur within both prefixes. Verify candidates fully.
        prefix = sorted(items, key=lambda g: (freq[g], g))[:len(items) // 5 + 1]
        candidates = {j for g in prefix for j in postings[g]}
        for j in candidates:
            other = grams[j]
            if rows[j][1] == text or 5 * min(len(items), len(other)) < 4 * max(len(items), len(other)):
                continue
            shared = len(items & other)
            if 5 * shared >= 4 * (len(items) + len(other) - shared):
                add(i, j, "near")
        for g in prefix:
            postings[g].append(i)
    return [{"panels": names, "exact": counts[names]["exact"], "near": counts[names]["near"],
             "exact_unique": len(exact_unique[names]),
             "affected_rows": Counter(rows[i][0] for i in affected[names])}
            for names in sorted(counts)]


def indexed(path, *, tsv=False):
    records = {}
    with external(path).open(encoding="utf-8-sig") as lines:
        for line in lines:
            if tsv:
                key, value = line.rstrip("\r\n").split("\t", 1)
            else:
                row = json.loads(line)
                key, value = str(row["_id"]), row["text"]
            text = normalize(value)
            if not key or key in records or not text:
                raise ValueError("invalid query input")
            records[key] = text
    return records


def fresh_questions(path):
    panels = {"freshqa-dev": [], "freshqa-test": []}
    seen = set()
    for row in records(private_bytes(path), {"id", "split", "question"}, sheet=True):
        key = row["split"], row["id"]
        if key[0] not in ("DEV", "TEST") or not key[1] or key in seen:
            raise ValueError("invalid FreshQA split or ID")
        seen.add(key)
        panels["freshqa-" + key[0].lower()].append(normalize(row["question"]))
    return panels


def opaque_inventory(path):
    # No de-obfuscation. Equality of encoded cells is not a text comparison.
    seen = set()
    count = 0
    for row in records(private_bytes(path), {"problem", "canary"}):
        if not row["problem"] or "canary GUID browsecomp:" not in row["canary"]:
            raise ValueError("invalid BrowseComp row")
        seen.add(row["problem"])
        count += 1
    if not count:
        raise ValueError("empty BrowseComp file")
    return {"rows": count, "unique_encoded_problems": len(seen), "text_compared": False}


def load(data, holdout, browsecomp=None, freshqa=None):
    import pyarrow.parquet as pq

    panels = {"holdout": list(indexed(holdout).values())}
    sci = data / "scifact"
    queries = indexed(sci / "queries.jsonl")
    covered = set()
    for split in ("train", "test"):
        with external(sci / "qrels" / f"{split}.tsv").open(encoding="utf-8-sig") as rows:
            if not next(rows).startswith("query-id\t"):
                raise ValueError("unknown split format")
            keys = {line.split("\t", 1)[0] for line in rows}
        covered.update(keys)
        panels["scifact-" + split] = [queries[key] for key in sorted(keys)]
    if covered != queries.keys():
        raise ValueError("unassigned SciFact queries")
    for name, tests in (("mir", ["test-a", "test-b"]), ("mr", ["test"])):
        for split in ["train", "dev", *tests]:
            rows = indexed(data / f"{name}-topics-{split}.tsv", tsv=True)
            panels[f"{name}-ja-{split}"] = list(rows.values())
    table = pq.ParquetFile(external(data / "bright-examples.parquet")).read(columns=["query"])
    panels["bright"] = [normalize(text) for text in table["query"].to_pylist()]
    if browsecomp is not None:
        panels["browsecomp-plus"] = list(indexed(browsecomp, tsv=True).values())
    if freshqa is not None:
        panels.update(fresh_questions(freshqa))
    if any(not values or not all(values) for values in panels.values()):
        raise ValueError("empty input")
    return panels


def fixture_values(item):
    if isinstance(item, dict):
        for key, value in item.items():
            if key in ("query", "question", "q") and isinstance(value, str):
                yield value
            elif key == "queries" and isinstance(value, list):
                yield from (text for text in value if isinstance(text, str))
            yield from fixture_values(value)
    elif isinstance(item, list):
        for value in item:
            yield from fixture_values(value)


def source_text(path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rb") as src:
        raw = src.read(64 * 1024 * 1024 + 1)
    if len(raw) > 64 * 1024 * 1024 or b"\0" in raw:
        return None
    try:
        return raw.decode("utf-8-sig")
    except UnicodeError:
        return None


def fixtures(name, text):
    name = name.removesuffix(".gz")
    if name.endswith(".json"):
        yield from fixture_values(json.loads(text))
    elif name.endswith(".jsonl"):
        for line in text.splitlines():
            if line.strip():
                yield from fixture_values(json.loads(line))
    elif name in ("queries.txt", "queries-engines.txt"):
        yield from text.splitlines()
    elif name.endswith((".mjs", ".js", ".ts", ".rs")):
        yield from re.findall(r'\bquery\s*[:=]\s*"([^"\n]+)"', text)
        if name == "catalog-navigation.mjs":
            yield from re.findall(r'\[\s*"([^"\n]+)"\s*,\s*"https://', text)


def source_scan(panels, project, rustxng):
    needles = {q for values in panels.values() for q in values}
    short = {q for q in needles if len(q) < 5}
    starts = defaultdict(list)
    for q in needles - short:
        starts[q[:5]].append(q)
    coverage, prior = {}, {}
    roots = (("local", project, ("lib", "data", "worker", "adapters", "tests", "benchmarks")),
             ("rustxng", rustxng, ("src", "data", "bench", "tests")))
    for engine, root, folders in roots:
        known = set()
        for folder in folders:
            base = root / folder
            if not base.is_dir() or base.is_symlink():
                raise ValueError("source tree missing")
            hits, scanned, skipped = set(), 0, 0
            for path in base.rglob("*"):
                if path.is_symlink() or "__pycache__" in path.parts:
                    skipped += 1
                    continue
                if not path.is_file():
                    continue
                raw = source_text(path)
                if raw is None:
                    skipped += 1
                    continue
                scanned += 1
                if folder in ("bench", "tests", "benchmarks"):
                    known.update(normalize(s) for s in fixtures(path.name, raw))
                text = normalize(raw)
                hits.update(q for q in short if q in text)
                for i in range(len(text) - 4):
                    choices = starts.get(text[i:i + 5])
                    if choices:
                        hits.update(q for q in choices if text.startswith(q, i))
            matches = {k: sum(q in hits for q in values) for k, values in panels.items()}
            coverage[f"{engine}/{folder}"] = {
                "files": scanned, "skipped": skipped,
                "matched_rows": {k: n for k, n in matches.items() if n}}
        prior[engine + "-prior-unique"] = sorted(known - {""})
    return coverage, prior


def audit(data, holdout, project, rustxng, browsecomp=None, freshqa=None, browsecomp_original=None):
    panels = load(data, holdout, browsecomp, freshqa)
    sources, prior = source_scan(panels, project, rustxng)
    panels.update(prior)
    report = {
        "normalization": "NFKC, casefold, remove whitespace and Unicode P*",
        "near": "character trigram set Jaccard >= 0.8 excluding exact, min 3 characters",
        "coverage": {name: {"rows": len(values), "unique": len(set(values))}
                     for name, values in panels.items()},
        "nonzero_pairs": overlaps(panels),
        "normalized_source_substrings": sources,
        "limitations": [
            "Question text only. No access to model training histories, runtime caches or unseen panels.",
            "Substring hits may be incidental. Paraphrases, translations and escaped strings can be missed.",
            "Scans UTF-8 incl gzip up to 64 MiB per file. Prior sets use selected static fixture fields.",
            "Prior sets deduplicated before comparison. Source hits count external rows once per folder.",
        ],
    }
    if browsecomp_original is not None:
        report["browsecomp_original_inventory_only"] = opaque_inventory(browsecomp_original)
        report["limitations"].append("BrowseComp original text excluded. BrowseComp-Plus derives from it.")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("data", "holdout", "project", "rustxng"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--browsecomp", type=Path, help="Optional private two-column topics TSV")
    parser.add_argument("--freshqa", type=Path, help="Optional FreshQA CSV including DEV and TEST")
    parser.add_argument("--browsecomp-original", type=Path, help="Optional encoded CSV, inventory only")
    args = parser.parse_args()
    try:
        result = audit(**vars(args))
    except Exception:
        # Input exceptions may contain plaintext questions or identifiers.
        parser.exit(2, "Audit aborted. Check paths, input formats and pyarrow.\n")
    print(json.dumps(result, ensure_ascii=True, sort_keys=True, indent=2))
