"""Offline FreshQA/BrowseComp check and aggregation of private manual verdicts."""

import argparse
import base64
import csv
from datetime import date
import hashlib
import io
import json
from pathlib import Path
import unicodedata


ROOT = Path(__file__).resolve().parents[2]
MODES = {"freshqa": ("relaxed", "strict"), "browsecomp": ("correct",)}
FRESH_GROUPS = {"never-changing", "slow-changing", "fast-changing", "false-premise"}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def private_bytes(path):
    path = path.resolve(strict=True)
    require(not path.is_relative_to(ROOT) and path.is_file(), "use files outside checkout")
    with path.open("rb") as src:
        raw = src.read(32 * 1024 * 1024 + 1)
    require(len(raw) <= 32 * 1024 * 1024 and b"\0" not in raw, "invalid CSV file")
    return raw


def records(raw, required, *, sheet=False, exact=False):
    reader = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    fields = next(reader, [])
    if sheet and fields[:3] != ["id", "split", "question"]:
        # The official spreadsheet exports two warning rows before the header.
        require(fields and fields[0].startswith("Warning:"), "unexpected preamble")
        next(reader, None)
        fields = next(reader, [])
    require(len(set(fields)) == len(fields) and all(fields), "invalid column names")
    require(required <= set(fields) and (not exact or required == set(fields)), "wrong columns")
    for cells in reader:
        require(len(cells) == len(fields), "invalid CSV row")
        yield dict(zip(fields, cells))


def load_panel(dataset, raw):
    """Keep only private row IDs and a whitelisted reporting category."""
    fresh = dataset == "freshqa"
    columns = ({"id", "split", "question", "answer_0", "fact_type", "false_premise"}
               if fresh else {"canary", "problem", "answer"})
    groups, seen = {}, set()
    for index, row in enumerate(records(raw, columns, sheet=fresh)):
        if fresh:
            require(row["split"].strip(), "missing split")
            if row["split"] != "TEST":
                continue
            key = row["id"]
            question = unicodedata.normalize("NFKC", row["question"]).casefold()
            marker = " ".join(question.split())
            require(marker and row["answer_0"].strip(), "empty question or reference")
            group = row["fact_type"].strip().casefold()
            if row["false_premise"].strip().casefold() in {"true", "yes", "1"}:
                group = "false-premise"
            if group not in FRESH_GROUPS:
                group = "other"
        else:
            # Bind to row order of the official CSV. Do not recover plaintext.
            key = str(index)
            require("canary GUID browsecomp:" in row["canary"], "missing BrowseComp canary")
            marker = base64.b64decode(row["problem"], validate=True)
            require(marker and base64.b64decode(row["answer"], validate=True), "empty payload")
            group = "test"
        require(key.strip() and key.strip() == key and key not in groups, "invalid or repeated id")
        require(marker not in seen, "repeated test question")
        groups[key] = group
        seen.add(marker)
    return groups


def aggregate(raw, panel, modes, digest, as_of):
    columns = {"id", "source_sha256", "as_of", "status", *modes}
    pending = set(panel)
    totals = {}
    for row in records(raw, columns, exact=True):
        key = row["id"]
        require(key in pending, "unexpected or repeated grade id")
        pending.remove(key)
        require(row["source_sha256"] == digest and row["as_of"] == as_of, "grade snapshot mismatch")
        status = row["status"]
        require(status in {"ok", "error", "timeout", "empty"}, "invalid status")
        require(all(row[m] in {"0", "1"} for m in modes), "grades must be 0 or 1")
        require(status == "ok" or all(row[m] == "0" for m in modes), "credit on failure")
        if "strict" in modes:
            require(row["strict"] <= row["relaxed"], "inconsistent FreshQA grades")
        for name in ("overall", panel[key]):
            bucket = totals.setdefault(name, dict.fromkeys(("n", "error", "timeout", "empty", *modes), 0))
            bucket["n"] += 1
            if status != "ok":
                bucket[status] += 1
            for mode in modes:
                bucket[mode] += int(row[mode])
    require(not pending, "incomplete verdicts")
    for bucket in totals.values():
        for mode in modes:
            bucket[mode + "_accuracy"] = bucket[mode] / bucket["n"]
    return totals


def evaluate(dataset, source, sha256, as_of, count, grades=None):
    require(date.fromisoformat(as_of).isoformat() == as_of, "expected ISO date")
    raw = private_bytes(source)
    require(hashlib.sha256(raw).hexdigest() == sha256, "source digest mismatch")
    panel = load_panel(dataset, raw)
    require(len(panel) == count > 0, "unexpected test count")
    result = {"dataset": dataset, "source_sha256": sha256, "as_of": as_of,
              "n": count, "mode": "input_check_only"}
    if grades is not None:
        result["scores"] = aggregate(private_bytes(grades), panel, MODES[dataset], sha256, as_of)
        result["mode"] = "manual_answer_grades"
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", choices=MODES)
    parser.add_argument("source", type=Path)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--as-of", required=True)
    parser.add_argument("--count", required=True, type=int)
    parser.add_argument("--grades", type=Path)
    args = parser.parse_args()
    try:
        result = evaluate(**vars(args))
    except (OSError, RuntimeError, ValueError, csv.Error):
        # CSV, Unicode, path and date parser errors may expose private content.
        parser.exit(2, "QA input rejected. Check private paths, snapshot, CSV format and verdicts.\n")
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
