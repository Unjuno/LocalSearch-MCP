"""Run the external adapters offline on synthetic probes, including invalid inputs."""
import json
import subprocess
import sys
from pathlib import Path

base = Path(sys.argv[1]).resolve()

def run(binary, rows, *args, reject=False):
    data = "".join(json.dumps(row) + "\n" for row in rows)
    proc = subprocess.run([base / binary, *args], input=data, text=True,
                          capture_output=True, timeout=30)
    if reject:
        if proc.returncode == 0:
            raise AssertionError(f"{binary} accepted invalid input")
        return
    if proc.returncode:
        raise RuntimeError(proc.stderr)
    return [json.loads(line) for line in proc.stdout.splitlines()]

a = {"url": "https://a.example/1", "title": "Telescope", "content": "Lunar telescope"}
b = {"url": "https://b.example/2", "title": "望遠鏡", "content": "天体望遠鏡と観測"}
docs = [{"type": "doc", **d} for d in (a, b)]
queries = [{"id": i, "type": "query", "query": q} for i, q in enumerate(("telescope", "望遠鏡"))]
expected = [{"id": i, "urls": [d["url"]]} for i, d in enumerate((a, b))]
for args in [(), ("--limit", "1")]:
    if run("localindex", docs + queries, *args) != expected:
        raise AssertionError("index mismatch")
run("localindex", docs * 2 + queries, reject=True)
run("localindex", docs + queries + [dict(a, type="doc")], reject=True)
run("localindex", docs + [dict(queries[0], gold="forbidden")], reject=True)
results = [dict(b, engine="a", position=17), dict(a, engine="a", position=1),
           dict(a, engine="b", position=1)]
record = {"id": "x", "query": "telescope", "results": results}
expected = [{"id": "x", "urls": [a["url"], b["url"]]}]
if run("replay", [record]) != expected:
    raise AssertionError("fusion or deduplication mismatch")
run("replay", [dict(record, gold="forbidden")], reject=True)
run("replay", [dict(record, results=results * 2)], reject=True)
run("replay", [dict(record, results=[dict(results[0], position=0)])], reject=True)
print("OK: bilingual retrieval, fusion, rank gaps, invalid-input rejection")

# Make sure the optional diagnostic never alters the default local index path.
long_query = {"type": "query", "id": 7, "query": "telescope triangulation nebular object surface"}
probe = docs + [long_query]
if run("localindex", probe) != [{"id":7, "urls":[]}]:
    raise AssertionError("strict mode changed")
if run("localindex", probe, "--relaxed", "--limit", "1") != [{"id":7, "urls":[a["url"]]}]:
    raise AssertionError("diagnostic path failed")
print("OK: strict vs. relaxed sensitivity probe")
