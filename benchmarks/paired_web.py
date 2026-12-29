"""Opt-in Linux x86-64 public Web pilot. No custom inputs or raw output.

Run on a fresh build with Python 3.12 and tiktoken 0.14.0. Downloads only
pinned public release inputs. Each product processes one request at a time.
"""

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import platform
import re
import subprocess
from tempfile import TemporaryDirectory
import time
from types import ModuleType

import phase0 as p

REPO = "RustXNG/RustXNG"
RAW = f"https://raw.githubusercontent.com/{REPO}/v1.7.0"
URLS = {
    "rustxng": f"https://github.com/{REPO}/releases/download/v1.7.0/rustxng-v1.7.0-x86_64-unknown-linux-gnu",
    "questions": RAW + "/bench/quality-questions-100-2026-12.json",
    "reference_urls": RAW + "/tools/reference_urls.py",
}
# Only allowlisted names and status categories may become output keys.
LOCAL = set(
    "arxiv bibliography crates crossref datacite directory egov epmc freeserp gdelt github hn inventory marginalia mwmbl navigation ndl npm openalex purili qiita rfc wiby wikidata wikipedia".split()
)
RUST = set(
    "artic,arxiv,crates.io,crossref,dailymotion,dblp,doc catalog,e-gov laws,europepmc,github,hackernews,hex,iconify,mdn,mixcloud,mwmbl,ndl search,npm,nuget,open_meteo,openstreetmap,openverse,osv,packagist,photon,pub.dev,repology,resolver,rubygems,semantic scholar,stack overflow,wiby,wikibooks,wikicommons,wikidata,wikinews,wikipedia,wikipedia any words,wikipedia entities,wikiquote,wikisource,wikispecies,wikiversity,wikivoyage,wiktionary".split(
        ","
    )
)
# Exclude synthetic, offline and unrecognized sources from external evidence.
RUST_WEB = RUST - {"doc catalog", "resolver"}
STATUS = set(
    "ok dns_error dns_rejected connection_error tls_error redirect_blocked response_rejected invalid_json provider_error Error TypeError SyntaxError TimeoutError AbortError local_rate_limit budget_limited early_stop service_lag response_too_large unexpected_response no_web_index".split()
)


def prepare(folder):
    files = {}
    for key, url in URLS.items():
        path = folder / key
        subprocess.run(
            [
                "curl",
                "-q",
                "-fsL",
                "--proto",
                "=https",
                "--max-time",
                "150",
                "--max-filesize",
                "35000000",
                "-o",
                str(path),
                url,
            ],
            check=True,
            stderr=subprocess.DEVNULL,
        )
        files[key] = p.verified(path, key)
    rust = folder / "rustxng"
    rust.chmod(0o700)
    data = json.loads(files["questions"])["queries"]
    if Counter(q["lang"] for q in data) != {"en": 65, "ja": 35}:
        raise ValueError("Unexpected public survey")
    scorer = ModuleType("reference_urls")
    exec(compile(files["reference_urls"], "reference_urls.py", "exec"), scorer.__dict__)
    return rust, data, scorer.first_hit_rank


def preflight():
    # Use the same DNS and HTTPS policy as LocalSearch. No query, page or
    # address is logged. HTTP reachability alone cannot certify search health.
    code = """
    import {publicFetch} from './adapters/local/egress.mjs';
    const hosts = ['api.mwmbl.org', 'wiby.me', 'en.wikipedia.org'];
    console.log(JSON.stringify(await Promise.all(hosts.map(async host => {
      try {
        const r = await publicFetch('https://' + host + '/robots.txt',
          {redirect:'manual',headers:{'User-Agent':'LocalSearchMCP/0.0.0'}});
        await r.body?.cancel();
        return r.status;
      } catch (e) {
        return ['ENOTFOUND','EAI_AGAIN','ECONNRESET','ETIMEDOUT'].includes(e.code)
          ? e.code : e.name === 'TimeoutError' ? 'timeout' : 'failed';
      }
    }))));
    """
    raw = subprocess.check_output(
        ["node", "--input-type=module", "-e", code],
        cwd=p.ROOT,
        stderr=subprocess.DEVNULL,
        timeout=30,
    )
    return dict(zip(("mwmbl", "wiby", "wikipedia"), json.loads(raw), strict=True))


def diagnose(arm, data, counts, engines):
    if not data:
        return
    if arm == "rust":
        seen = {e for hit in data["results"] for e in hit["engines"]}
        failed = {s.partition(":")[0] for s in data["unresponsive_engines"]}
        for group, label in [(seen, "in_top5"), (failed, "failed")]:
            for name in group:
                engines[name if name in RUST else "other"][label] += 1
        counts["external_top5"] += bool(seen & RUST_WEB)
        counts["catalog_only"] += seen == {"doc catalog"}
        return
    if data.get("compact_version"):
        # Outside the timed and token-counted call. Never pass results via argv.
        decoded = subprocess.run(
            ["node", "--input-type=module", "-e", """
              import {expandCompact} from './lib/compact.ts';
              import {readFileSync} from 'node:fs';
              process.stdout.write(JSON.stringify(
                expandCompact("search_web", JSON.parse(readFileSync(0, "utf8")))));
            """],
            cwd=p.ROOT, input=p.js(data), text=True, capture_output=True,
            check=True, timeout=10,
        )
        data = json.loads(decoded.stdout)
    reports = data["engines"]
    for report in reports:
        name, status = report["engine"], report["status"]
        meter = engines[name if name in LOCAL else "other"]
        valid = status in STATUS or re.fullmatch(r"http_[1-5][0-9]{2}", status)
        meter[status if valid else "other"] += 1
        meter["with_hits"] += report["count"] > 0
    counts["cache_hit"] += bool(data["cache_hit"])
    if data["cache_hit"]:
        return
    sent = [r for r in reports if r["attempted"]]
    ok = [r for r in sent if r["status"] == "ok"]
    useful = {r["engine"] for r in ok if r["count"]}
    ranked = {e["engine"] for hit in data["results"] for e in hit["providers"]}
    counts["external_top5"] += bool(useful & ranked)
    counts["external_attempted"] += bool(sent)
    counts["external_ok"] += bool(ok)
    counts["general_ok"] += any(r["scope"] == "general" for r in ok)
    counts["external_requests"] += data["external_requests"]
    counts["external_candidates"] += bool(useful)
    counts["catalog_only"] += bool(ranked) and ranked <= {
        "inventory",
        "directory",
        "bibliography",
    }
    if not data["results"]:
        reason = (
            "no_attempt"
            if not sent
            else (
                "no_success"
                if not ok
                else "no_hits" if not useful else "post_retrieval"
            )
        )
        counts["empty_" + reason] += 1


def search(call, arm, query):
    capture = {}

    def wrapped(method, params):
        capture["start"] = time.monotonic()
        capture["raw"] = call(method, params)
        return capture["raw"]

    name = "search_web" if arm == "local" else "search"
    row, items = p.measure(wrapped, name, query=query, limit=5)
    urls = [x["source" if arm == "local" else "url"] for x in items]
    return capture["start"], row, urls, p.payload(capture["raw"])


def survey(rust, questions, score, adaptive=False):
    arms = ("local", "rust")
    rows = {a: [] for a in arms}
    meters = {a: Counter() for a in arms}
    engines = {a: defaultdict(Counter) for a in arms}
    gaps, result = [], {}
    with (
        p.mcp(p.ROOT, "local", reconnect=True, adaptive=adaptive) as left,
        p.mcp(rust, "rust") as right,
        ThreadPoolExecutor(max_workers=2) as workers,
    ):
        calls = dict(local=left, rust=right)
        for a in arms:
            tools = calls[a]("tools/list")["tools"]
            result[a] = dict(tools=len(tools), schema_tokens=p.counts(p.js(tools)))
        for i, q in enumerate(questions):
            if i:
                time.sleep(1.2)
            jobs = {}
            for a in (arms if i % 2 == 0 else arms[::-1]):
                if jobs:
                    time.sleep(0.6)
                jobs[a] = workers.submit(search, calls[a], a, q["query"])
            starts = []
            for a in arms:
                start, row, urls, data = jobs[a].result()
                starts.append(start)
                row.update(i=i, lang=q["lang"], rank=score(urls, q["gold"]) or 0)
                rows[a].append(row)
                diagnose(a, data, meters[a], engines[a])
            gaps.append(abs(starts[0] - starts[1]) * 1000)
            if (i + 1) % 10 == 0:
                print("Completed pairs:", i + 1, flush=True)
    for a in arms:
        result[a].update(
            all=p.summary(rows[a]), coverage=meters[a], providers=engines[a]
        )
        for lang in ("en", "ja"):
            result[a][lang] = p.summary([r for r in rows[a] if r["lang"] == lang])
    result["start_gap_ms"] = p.median_p95(gaps)
    result["max_gap_ms"] = round(max(gaps), 3)
    for k in (1, 5):
        result[f"hit{k}"] = p.paired(rows["local"], rows["rust"], k)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public-web", action="store_true", required=True)
    parser.add_argument("--adaptive", action="store_true")
    options = parser.parse_args()
    if platform.system() != "Linux" or platform.machine() != "x86_64":
        raise RuntimeError("Requires Linux x86-64")
    if not (p.ROOT / "dist/index.js").is_file():
        raise RuntimeError("Build LocalSearch first")
    with TemporaryDirectory() as folder:
        rust, questions, scorer = prepare(Path(folder))
        p.load()
        print("Preflight HTTPS:", p.js(preflight()), flush=True)
        print("Started UTC:", datetime.now(timezone.utc).isoformat(), flush=True)
        result = survey(rust, questions, scorer, options.adaptive)
        result["adaptive_compact"] = options.adaptive
        print("Completed UTC:", datetime.now(timezone.utc).isoformat(), flush=True)
        print(p.js(result))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Provider responses, subprocess arguments and tracebacks may contain
        # text not authorized for publication. Never score an interrupted run.
        raise SystemExit("Incomplete pilot: " + type(exc).__name__) from None
