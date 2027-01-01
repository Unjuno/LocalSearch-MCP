"""Pair isolated MCP captures by frozen question order, never export text.

Each input is JSONL, one ordered array of panel response rows per line.
Each panel file is a JSON object with docs [[id,title,body], ...] and qs.
Run outside the checkout for private captures. No credentials or remote I/O.
"""
import argparse
import json
from collections import Counter
from pathlib import Path
from panels import outside, require


def read_rows(path):
    with outside(path).open(encoding="utf-8") as stream:
        for line in stream:
            batch = json.loads(line)
            require(isinstance(batch, list) and 1 <= len(batch) <= 10)
            yield from batch


def checked(row, bodies):
    require(isinstance(row, list) and len(row) == 9)
    first, previous, ranks, calls, answer, citations, truncated, gaps, state = row
    require(type(calls) is int and 1 <= calls <= 5)
    require(isinstance(ranks, list) and len(set(ranks)) == len(ranks) <= 10)
    require(all(doc in bodies for doc in ranks))
    require(all(doc is None or doc in bodies for doc in (first, previous)))
    require(type(truncated) is bool and type(gaps) is list)
    require((answer is not None) == bool(citations))
    if answer is not None:
        require(state == "candidate" and not truncated and len(answer) == 4)
        require(isinstance(answer[3], str) and bool(answer[3].strip()))
        require(answer[:3] in [c[:3] for c in citations])
    for doc, start, end, quote in citations:
        require(doc in bodies and type(start) is int and type(end) is int)
        require(0 <= start < end <= len(bodies[doc]) // 2)
        require(bodies[doc][2*start:2*end].decode("utf-16-le") == quote)


def compare(before, after, panels):
    counts = Counter()
    for path in panels:
        spec = json.loads(outside(path).read_text(encoding="utf-8"))
        bodies = {key: body.encode("utf-16-le") for key, _, body in spec["docs"]}
        require(len(bodies) == len(spec["docs"]) > 0 and len(spec["qs"]) > 0)
        for _ in spec["qs"]:
            a, b = next(before, None), next(after, None)
            checked(a, bodies)
            checked(b, bodies)
            counts["questions"] += 1
            counts["rank_changes"] += a[2] != b[2]
            counts["prior_answer_changes"] += bool(a[4]) and a[4:6] != b[4:6]
            counts["new_proposals_to_review"] += not a[4] and bool(b[4])
            counts["new_truncations"] += not a[6] and b[6]
            counts["calls"] += b[3]
            counts["citations"] += len(b[5])
    sentinel = object()
    require(next(before, sentinel) is sentinel and next(after, sentinel) is sentinel)
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("panels", type=Path, nargs="+")
    args = parser.parse_args()
    stats = compare(read_rows(args.before), read_rows(args.after), args.panels)
    print(json.dumps(stats, sort_keys=True))
    if stats["rank_changes"] or stats["prior_answer_changes"] or stats["new_truncations"]:
        raise SystemExit(1)
