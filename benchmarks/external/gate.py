"""Check complete paired reports for benchmark-only changes. No publish or release action."""
import argparse
import json
import sys

from panels import outside, require

EXPECTED = {"scifact": (300, 5183), "miracl": (860, 6953614), "mrtydi": (720, 7000027),
            "bright": (101, 61961), "plus": (830, 100195)}


def verify_runs(reports, private_n, private_docs):
    sizes = dict(EXPECTED, private=(private_n, private_docs))
    required = {(name, "rerank") for name in sizes}
    required.update({(name, "full_index") for name in ("private", "scifact")})
    total = 0
    for report in reports:
        pair = report["dataset"], report["mode"]
        require(pair in required and report.get("rust_mode", "strict") == "strict")
        required.remove(pair)
        name, mode = pair
        n, docs = sizes[name]
        require(n > 0 and docs > 0 and report["documents"] == docs)
        require(report["depth"] == (100 if mode == "rerank" else 10))
        require(type(report["changed_rankings"]) is int and report["changed_rankings"] == 0)
        for section in (["evidence", "gold"] if name == "plus" else ["scores"]):
            values = report[section]
            require(values["n"] == n)
            systems = values["systems"]
            require(set(systems) == {"baseline", "local", "rustxng"})
            require(systems["local"] == systems["baseline"])
            for row in systems.values():
                require(0 <= row["empty"] <= n and 0 <= row["ndcg10"] <= 1)
            require(values["paired"]["local_minus_baseline"]["ndcg10"]["ties"] == n)
        total += n
    require(not required)
    return total


def verify_audit(audit, private_n):
    require(audit["coverage"]["holdout"] == {"rows": private_n, "unique": private_n})
    require(all("holdout" not in pair["panels"] for pair in audit["nonzero_pairs"]))
    sources = audit["normalized_source_substrings"]
    require(set(sources) == {"local/" + s for s in ("lib", "data", "worker", "adapters", "tests", "benchmarks")}
            | {"rustxng/" + s for s in ("src", "data", "tests", "bench")})
    for checked in sources.values():
        require(checked["files"] > 0 and not checked["skipped"] and not checked["matched_rows"].get("holdout"))
    for name, n in (("scifact-test", 300), ("mir-ja-dev", 860), ("mr-ja-test", 720),
                    ("bright", 101), ("freshqa-test", 500), ("browsecomp-plus", 830)):
        require(audit["coverage"][name]["rows"] == n)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audit", type=outside)
    parser.add_argument("reports", type=outside, nargs="+")
    parser.add_argument("--private-queries", required=True, type=int)
    parser.add_argument("--private-docs", required=True, type=int)
    args = parser.parse_args()
    try:
        verify_audit(json.loads(args.audit.read_text()), args.private_queries)
        total = verify_runs([json.loads(f.read_text()) for f in args.reports],
                            args.private_queries, args.private_docs)
    except Exception:
        sys.exit("Gate blocked. Incomplete, inconsistent or changed rankings, or unresolved holdout overlap.")
    print(json.dumps({"status": "PASS", "scope": "offline ranking parity only",
                      "paired_queries_including_reused_panels": total, "changes": 0}))
