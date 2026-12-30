"""Apply an experimental fusion to three offline rankings. No documents or judgments."""
import argparse
import json
import sys

from panels import require
from study import GRID, blend


def apply(row, config):
    require(set(row) == {"balanced", "first", "second"})
    for key, ids in row.items():
        require(isinstance(ids, list) and len(ids) <= (140 if key == "balanced" else 70))
        require(all(isinstance(d, str) and d for d in ids) and len(ids) == len(set(ids)))
    require(set(row["balanced"]) == set(row["first"]) | set(row["second"]))
    lanes = [{d: i for i, d in enumerate(row[k], 1)} for k in ("first", "second")]
    positions = {d: tuple(lane.get(d) for lane in lanes) for d in row["balanced"]}
    require(tuple(config) in GRID)
    return blend(row["balanced"], positions, config)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--config", type=int, nargs=3, required=True, metavar=("OFFSET", "MASS", "SHARE"))
    args = p.parse_args()
    try:
        for line in sys.stdin:
            print(json.dumps(apply(json.loads(line), args.config)))
    except Exception:
        sys.exit("Invalid offline rankings or configuration. Discard partial output.")
