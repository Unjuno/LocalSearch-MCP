"""Explicitly opt into the fixed public Web pilot. Never accepts private queries.

Run from a fresh LocalSearch build. Outside the application dependency graph.
See docs/phase-0.md for versions, files, measurement units and limitations.
"""

import argparse
import contextlib
import hashlib
import http.client
from types import ModuleType
import json
import random
import selectors
import shutil
import statistics
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from math import ceil
from pathlib import Path
from urllib.parse import urlsplit

# Digests of published v1.7.0 inputs. Only this public set may be sent to Web providers.
RELEASE = {
    "rustxng": "d576f352a1551f447f69b9598030beade516f02596dcb89e0e35d7141bfd1a52",
    "questions": "41323a8dd84cea8201e54724edafdb6e359e7f92e7ebc90d56790c7533f45c50",
    "reference_urls": "6293482445a2c6974322e3c203b46903632db28521c90bb145495c08d9742033",
}
ROOT = Path(__file__).resolve().parents[1]


def verified(path, key):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != RELEASE[key]:
        raise ValueError("Incorrect upstream file: " + key)
    return raw


def js(x):
    return json.dumps(x, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def read(child):
    with selectors.DefaultSelector() as poll:
        poll.register(child.stdout, selectors.EVENT_READ)
        if not poll.select(75):
            raise TimeoutError("MCP timeout")
    return json.loads(child.stdout.readline())


@contextlib.contextmanager
def mcp(root, arm, web=True, *, reconnect=False, offline_home=None):
    with tempfile.TemporaryDirectory() as tmp:
        if offline_home is not None and (web or arm != "rust"):
            raise ValueError("Isolated index requires offline RustXNG")
        env = {"HOME": str(offline_home or tmp)}
        if arm == "local":
            cmd = [shutil.which("node"), str(root / "adapters/local/server.mjs")]
            if web:
                cmd.append("--web")
            env.update(LOCALSEARCH_PORT="0", LOCALSEARCH_STATE=tmp)
        else:
            cmd = [str(root), "mcp", "--profile", "standard" if web else "clean"]
        child = subprocess.Popen(
            cmd,
            env=env,
            cwd=offline_home or tmp,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            bufsize=0,
        )
        conn = None
        try:
            if arm == "local":
                startup = read(child)
                base = urlsplit(startup["mcp"])
                if base.hostname != "127.0.0.1" or startup["external_web"] is not web:
                    raise RuntimeError("launch policy")
                conn = http.client.HTTPConnection("127.0.0.1", base.port, timeout=75)
                auth = (Path(tmp) / "owner.token").read_text().strip()
            serial = 0

            def call(method, params=None, notify=False):
                nonlocal serial
                serial += 1
                req = {"jsonrpc": "2.0", "method": method, "params": params or {}}
                if not notify:
                    req["id"] = serial
                msg = js(req).encode()
                if conn:
                    conn.request(
                        "POST",
                        "/mcp",
                        msg,
                        {"Authorization": "Bearer " + auth, "Content-Type": "application/json"},
                    )
                    raw = conn.getresponse().read()
                    if reconnect:  # Another engine may outlast the HTTP keep-alive timer.
                        conn.close()
                    if notify:
                        return
                    result = json.loads(raw)
                else:
                    child.stdin.write(msg + b"\n")
                    child.stdin.flush()
                    if notify:
                        return
                    result = read(child)
                if result.get("id") != serial or "result" not in result:
                    raise RuntimeError("protocol error")
                return result["result"]

            call(
                "initialize",
                {
                    "protocolVersion": "2025-11-25",
                    "capabilities": {},
                    "clientInfo": {"name": "phase0", "version": "1"},
                },
            )
            call("notifications/initialized", notify=True)
            yield call
        finally:
            if conn:
                conn.close()
            child.stdin.close()
            if child.poll() is None:
                child.terminate()
            try:
                child.wait(5)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()


def counts(s):
    return {n: len(e.encode_ordinary(s)) for n, e in encoders.items()}


def load():
    import tiktoken

    if tiktoken.__version__ != "0.14.0":
        raise RuntimeError("Expected tiktoken 0.14.0 for this experiment")
    global encoders
    encoders = {k: tiktoken.get_encoding(k) for k in ["cl100k_base", "o200k_base"]}


def tool(c, name, **args):
    return c("tools/call", {"name": name, "arguments": args})


def payload(r):
    if r.get("isError"):
        return {}
    return (
        r["structuredContent"] if "structuredContent" in r else json.loads(r["content"][0]["text"])
    )


def measure(c, name, **args):
    start = time.perf_counter()
    r = tool(c, name, **args)
    ms = (time.perf_counter() - start) * 1000
    p = payload(r)
    items = p.get("results", [])
    if not isinstance(items, list):
        raise ValueError("unexpected results")
    row = dict(
        ms=ms,
        error=bool(r.get("isError")),
        returned=len(items),
        result=counts(js(r)),
        data=counts(js(p)),
        status=bool(p.get("partial") or p.get("unresponsive_engines")),
    )
    if len(items) > 5:
        raise ValueError("Unexpected retrieval limit")
    return row, items


def median_p95(numbers):
    seq = sorted(numbers)
    return [round(statistics.median(seq), 3), round(seq[ceil(0.95 * len(seq)) - 1], 3)]


def summary(rows):
    return dict(
        n=len(rows),
        hit1=sum(x["rank"] == 1 for x in rows),
        hit5=sum(x["rank"] > 0 for x in rows),
        mrr5=round(statistics.mean(1 / x["rank"] if x["rank"] else 0 for x in rows), 5),
        no_results=sum(not x["returned"] for x in rows),
        errors=sum(x["error"] for x in rows),
        partial_or_unresponsive=sum(x["status"] for x in rows),
        latency_ms=median_p95(x["ms"] for x in rows),
        tokens={
            field: {enc: median_p95(x[field][enc] for x in rows) for enc in rows[0][field]}
            for field in ("data", "result")
        },
    )


def paired(left, right, cutoff):
    if len(left) != len(right) or any(a["i"] != b["i"] for a, b in zip(left, right)):
        raise ValueError("Unpaired measurements")
    diffs = [
        int(0 < a["rank"] <= cutoff) - int(0 < b["rank"] <= cutoff) for a, b in zip(left, right)
    ]
    n = len(diffs)
    rng = random.Random(29122026)
    samples = sorted(sum(rng.choices(diffs, k=n)) * 100 / n for _ in range(20000))
    return dict(
        local_only=diffs.count(1),
        rust_only=diffs.count(-1),
        difference_pp=100 * sum(diffs) / n,
        bootstrap95_pp=[samples[499], samples[19499]],
    )


def single_arm(root, arm, questions, first_hit_rank):
    rows = []
    with mcp(root, arm) as c:
        defs = c("tools/list")["tools"]
        schema = counts(js(defs))
        for i, q in enumerate(questions):
            row, items = measure(
                c, "search_web" if arm == "local" else "search", query=q["query"], limit=5
            )
            urls = [item["source" if arm == "local" else "url"] for item in items]
            row.update(i=i, lang=q["lang"], rank=first_hit_rank(urls, q["gold"]) or 0)
            rows.append(row)
            if i + 1 < len(questions):
                time.sleep(1.2)
    return rows, dict(
        tools=len(defs),
        schema_tokens=schema,
        all=summary(rows),
        **{lang: summary([r for r in rows if r["lang"] == lang]) for lang in ("en", "ja")}
    )


def projections():
    with mcp(ROOT, "local", web=False) as c:
        tools = c("tools/list")["tools"]
    local = {"search_local", "read_document"}
    web = {"search_web", "read_web_page", "verify"}
    groups = {
        "all": {t["name"] for t in tools},
        "local": local,
        "web": web,
        "combined": local | web,
        "with_research": (web | {"research", "search_local"}),
    }
    return {
        name: counts(js([t for t in tools if t["name"] in group])) for name, group in groups.items()
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "--public-web",
        action="store_true",
        help="Contact public providers using only the pinned 100 published queries",
    )
    mode.add_argument(
        "--schemas",
        action="store_true",
        help="Inspect LocalSearch tool definitions only. First tiktoken use downloads public encoding data.",
    )
    for name in RELEASE:
        parser.add_argument("--" + name.replace("_", "-"), type=Path)
    args = parser.parse_args()
    if not (ROOT / "dist/index.js").is_file():
        parser.error("Build LocalSearch first")
    if args.schemas:
        load()
        print(json.dumps(projections(), indent=2))
        return
    if any(getattr(args, name) is None for name in RELEASE):
        parser.error("--public-web requires --rustxng, --questions and --reference-urls")
    rust = args.rustxng.resolve(strict=True)
    verified(rust, "rustxng")
    questions = json.loads(verified(args.questions, "questions"))["queries"]
    # Only use the pinned upstream evaluator. No search payload or question
    # is printed. Invalid files stop the experiment before any Web call.
    scorer = args.reference_urls.resolve(strict=True)
    scoring_source = verified(scorer, "reference_urls")
    if scorer.name != "reference_urls.py":
        raise ValueError("Expected reference_urls.py")
    module = ModuleType("reference_urls")
    exec(compile(scoring_source, "reference_urls.py", "exec"), module.__dict__)
    load()
    with ThreadPoolExecutor(max_workers=2) as workers:
        left = workers.submit(single_arm, ROOT, "local", questions, module.first_hit_rank)
        time.sleep(0.6)
        right = workers.submit(single_arm, rust, "rust", questions, module.first_hit_rank)
        l, local = left.result()
        r, rx = right.result()
    print(
        json.dumps(dict(local=local, rust=rx, hit1=paired(l, r, 1), hit5=paired(l, r, 5)), indent=2)
    )


if __name__ == "__main__":
    main()
