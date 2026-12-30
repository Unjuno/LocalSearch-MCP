"""Verify local files from the public source inventory, without network access."""
import argparse
import hashlib
import json
import sys
from pathlib import Path
import zipfile

from panels import outside, require


def verify(root, groups):
    assets = json.loads(Path(__file__).with_name("sources.json").read_text(encoding="utf8"))
    require(groups and all(g in assets for g in groups))
    counted = {}
    for group in groups:
        for name, asset in assets[group].items():
            with outside(root / name).open("rb") as f:
                require(hashlib.file_digest(f, "sha256").hexdigest() == asset["sha256"])
            if name == "scifact.zip":
                with zipfile.ZipFile(root / name) as z:
                    for part in ("corpus.jsonl", "queries.jsonl", "qrels/test.tsv", "qrels/train.tsv"):
                        with outside(root / "scifact" / part).open("rb") as f:
                            require(f.read() == z.read("scifact/" + part))
        if group == "plus":
            # ID, tab, question with CR/LF/TAB changed to single spaces, LF. Source order.
            with outside(root / "bc-queries.tsv").open("rb") as f:
                require(hashlib.file_digest(f, "sha256").hexdigest() ==
                        "d3d47d3cd6a8e14fa24268b75fbbda50dadd280d09c30412257978933b9c0bfa")
        counted[group] = len(assets[group])
    return counted


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=outside)
    parser.add_argument("groups", nargs="+")
    options = parser.parse_args()
    try:
        print(json.dumps(verify(options.root, options.groups)))
    except Exception:
        sys.exit("Snapshot verification failed. Check the requested groups and local file hashes.")
