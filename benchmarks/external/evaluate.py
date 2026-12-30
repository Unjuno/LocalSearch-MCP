"""Matched offline retrieval. No remote provider or Site connection."""
import argparse
import contextlib
import hashlib
import json
from pathlib import Path
import selectors
import shutil
import subprocess
import sys
import tempfile

from panels import NAMES, ROOT, clip, documents, outside, panel, require, url
from scoring import summarize

sys.path.insert(0, str(ROOT / "benchmarks"))
from phase0 import mcp, payload, tool  # noqa: E402


def wire(row):
    return (json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


@contextlib.contextmanager
def process(cmd):
    with tempfile.TemporaryDirectory() as tmp:
        child = subprocess.Popen(cmd, cwd=tmp, env={"HOME": tmp, "TMPDIR": tmp},
                                 stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                 stderr=subprocess.DEVNULL)
        try:
            yield child
            child.stdin.close()
            require(child.wait(timeout=75) == 0 and not child.stdout.read(1))
        finally:
            if child.poll() is None:
                child.kill()
            child.wait()
            child.stdout.close()
            child.stdin.close()


def ask(child, data, key, ids):
    child.stdin.write(data)
    child.stdin.flush()
    with selectors.DefaultSelector() as poller:
        poller.register(child.stdout, selectors.EVENT_READ)
        require(poller.select(75))
    answer = json.loads(child.stdout.readline())
    require(answer["id"] == key and isinstance(answer["urls"], list))
    ranking = [ids[u] for u in answer["urls"]]
    require(len(set(ranking)) == len(ranking))
    return ranking


def clean(name, key, rank, labels, depth):
    # Exclude only after ranking, prior to the metric cutoff.
    return [d for d in rank if not (name == "scifact" and key == d)
            and labels[key].get(d, 0) != -1][:depth]


def check_footer(footer, name, n, digest):
    require(set(footer) == {"pool_sha256", "queries", "dataset", "documents"})
    require(footer["pool_sha256"] == digest and footer["dataset"] == name)
    require(type(footer["queries"]) is int and footer["queries"] == n)
    require(type(footer["documents"]) is int and footer["documents"] > 0)


def replay(args, queries, labels):
    runners = {"local": [shutil.which("node"), str(ROOT / "benchmarks/external/replay.mjs")],
               "rustxng": [str(args.rust / "replay")]}
    runners["baseline"] = [shutil.which("node"), str(ROOT / "benchmarks/external/replay.mjs"), str(args.baseline)]
    runs = {s: {} for s in runners}
    checksum = hashlib.sha256()
    sent = hashlib.sha256()
    coverage = []
    with contextlib.ExitStack() as stack, args.pool.open("rb") as f:
        children = {s: stack.enter_context(process(cmd)) for s, cmd in runners.items()}
        for i, (key, question) in enumerate(queries.items()):
            raw = f.readline()
            checksum.update(raw)
            row = json.loads(raw)
            require(set(row) == {"id", "query", "results"})
            require(row["id"] == key and row["query"] == question)
            require(isinstance(row["results"], list) and len(row["results"]) <= 140)
            lanes = {"mwmbl": set(), "wiby": set()}
            ids = {}
            hits = []
            for hit in row["results"]:
                require(set(hit) == {"doc", "url", "title", "content", "position", "engine"})
                doc = hit["doc"]
                lane = lanes[hit["engine"]]
                require(doc not in lane and hit["position"] == len(lane) + 1 and len(lane) < 70)
                lane.add(doc)
                require(hit["url"] == url(doc) and hit["engine"] in ("mwmbl", "wiby"))
                ids[hit["url"]] = doc
                hits.append({k: hit[k] for k in ("url", "title", "content", "position", "engine")})
            coverage.append(len(ids))
            # Only these bytes reach either program. No label-derived filtering or original IDs.
            msg = wire(dict(id=i, query=question, results=hits))
            sent.update(msg)
            for arm in list(children)[::(-1 if i % 2 else 1)]:
                order = ask(children[arm], msg, i, ids)
                runs[arm][key] = clean(args.name, key, order, labels, 100)
        footer = json.loads(f.readline())
        require(not f.read(1))
        check_footer(footer, args.name, len(queries), checksum.hexdigest())
    return runs, dict(footer, unique_candidates=[min(coverage), max(coverage)],
                      input_sha256=sent.hexdigest(), mode="rerank", depth=100)


def local_call(c, name, **kwargs):
    result = tool(c, name, **kwargs)
    require(not result.get("isError"))
    return payload(result)


def full(args, queries, labels):
    require(args.name in ("scifact", "private"))
    roots = {"local": ROOT, "baseline": args.baseline}
    ids, runs = {}, {k: {} for k in [*roots, "rustxng"]}
    digest = hashlib.sha256()
    truncated = dict(title=0, body=0, query=0)
    with contextlib.ExitStack() as stack:
        clients = {k: stack.enter_context(mcp(v, "local", web=False, reconnect=True))
                   for k, v in roots.items()}
        rust = stack.enter_context(process([str(args.rust / "localindex")] + (["--relaxed"] if args.relaxed else [])))
        for c in clients.values():
            require(local_call(c, "index_stats")["mine"] == 0)
        for doc, title, body in documents(args.name, args.root):
            source = url(doc)
            require(doc and source not in ids)
            ids[source] = doc
            t, b = clip(title, 160), clip(body, 30000)
            require(t and b)
            truncated["title"] += t != title.strip()
            truncated["body"] += b != body.strip()
            msg = wire(dict(type="doc", url=source, title=t, content=b))
            digest.update(msg)
            rust.stdin.write(msg)
            for c in clients.values():
                require(local_call(c, "admin_index_document", source=source, title=t, body=b)["created"])
        for c in clients.values():
            stats = local_call(c, "index_stats")
            require(stats["mine"] == len(ids) and not stats["pending_reindex"])
        require(all(url(d) in ids for rel in labels.values() for d in rel))
        for i, (key, question) in enumerate(queries.items()):
            query = clip(question, 180)
            truncated["query"] += query != question
            msg = wire(dict(type="query", id=i, query=query))
            digest.update(msg)
            arms = list(runs)
            for arm in arms[i % len(arms):] + arms[:i % len(arms)]:
                if arm == "rustxng":
                    order = ask(rust, msg, i, ids)
                else:
                    out = local_call(clients[arm], "search_local", query=query, mine=True, limit=10)
                    require(out["external_requests"] == 0 and out["mode"] == "local_only")
                    order = [ids[x["source"]] for x in out["results"]]
                require(len(order) <= 10)
                runs[arm][key] = clean(args.name, key, order, labels, 10)
    return runs, dict(documents=len(ids), input_sha256=digest.hexdigest(), mode="full_index",
                      depth=10, truncated=truncated, rust_mode="loose" if args.relaxed else "strict")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("name", choices=NAMES)
    p.add_argument("root", type=outside)
    p.add_argument("--rust", type=outside, required=True)
    p.add_argument("--pool", type=outside)
    p.add_argument("--relaxed", action="store_true", help="RustXNG full index sensitivity only")
    p.add_argument("--baseline", type=outside, required=True)
    args = p.parse_args()
    require(not (args.pool and args.relaxed))
    queries, labels = panel(args.name, args.root)
    runs, meta = (replay if args.pool else full)(args, queries, labels)
    report = {"dataset": args.name, **meta, "evidence" if args.name == "plus" else "scores":
              summarize(labels, runs, meta["depth"])}
    if args.name == "plus":
        q, gold = panel(args.name, args.root, True)
        require(q == queries)
        report["gold"] = summarize(gold, runs, meta["depth"])
    report["changed_rankings"] = sum(runs["baseline"][k] != runs["local"][k] for k in queries)
    print(json.dumps(report, sort_keys=True))
    if report["changed_rankings"]:
        sys.exit(1)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("Evaluation incomplete. Check the frozen inputs, offline builds and adapter versions.")
