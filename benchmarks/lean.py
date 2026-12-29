"""Matched payload comparison on the exact published 100 questions.
Run after npm run build. The tokenizer may download its tables on first use.
The Node helper's private pipe carries synthetic payloads. Print aggregates only.
"""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import subprocess

import phase0 as p


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--questions", type=Path, required=True)
    args = parser.parse_args()
    questions = json.loads(p.verified(args.questions, "questions"))["queries"]
    p.load()
    run = subprocess.run(
        ["node", "benchmarks/lean.mjs"],
        cwd=p.ROOT,
        input=p.js([x["query"] for x in questions]).encode(),
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        timeout=120,
    )
    if run.returncode:
        raise RuntimeError("Worker comparison failed")
    headers, *lines = run.stdout.splitlines()
    schemas = json.loads(headers)["schemas"]
    out = {"tool_arrays": {k: p.counts(p.js(v)) for k, v in schemas.items()}}
    groups = defaultdict(list)
    for raw in lines:
        item = json.loads(raw)
        group = "one_synthetic_provider" if item["populated"] else "dns_failure"
        groups[group].append(item)
    if len(groups) != 2 or any(len(rows) != 100 for rows in groups.values()):
        raise RuntimeError("Incomplete comparison")
    empty = [x for x in groups["dns_failure"] if not p.payload(x["full"])["results"]]
    if empty:
        groups["dns_empty_subset"] = empty
    for name, rows in groups.items():
        metrics = {"n": len(rows)}
        for k in ("external_requests", "candidates", "excluded"):
            metrics[k] = sum(p.payload(x["full"])[k] for x in rows)
        metrics["empty"] = sum(not p.payload(x["full"])["results"] for x in rows)
        for mode in ("full", "lean"):
            for field in ("data", "result"):
                batch = [
                    p.counts(p.js(p.payload(x[mode]) if field == "data" else x[mode]))
                    for x in rows
                ]
                metrics[mode + "_" + field] = {
                    enc: p.median_p95(x[enc] for x in batch) for enc in batch[0]
                }
        out[name] = metrics
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
