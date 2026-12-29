"""Create an offline retrieval proxy from this interpreter's standard library.

Run with python3 -I -S. Pipe stdout to the local evaluator. No network or
third-party packages. The first line is held out from each indexed docstring.
"""
import ast
import collections
import hashlib
import json
import pathlib
import re
import sys
import sysconfig
import tokenize


def entries():
    root = pathlib.Path(sysconfig.get_path("stdlib"))
    packages = ("", "asyncio", "collections", "concurrent", "email", "http",
                "importlib", "json", "logging", "multiprocessing", "unittest",
                "urllib", "xml", "xmlrpc")
    for package in packages:
        for path in sorted((root / package).glob("*.py")):
            if path.is_symlink() or not path.resolve().is_relative_to(root.resolve()):
                continue
            module = path.relative_to(root).with_suffix("").as_posix().replace("/", ".")
            with tokenize.open(path) as f:
                tree = ast.parse(f.read())
            for node in tree.body:
                if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                    continue
                if node.name.startswith("_"):
                    continue
                detail = ast.get_docstring(node) or ""
                query, _, body = detail.partition("\n")
                query, body = query.strip(), body.strip()
                title = module + "." + node.name
                if not (30 <= len(query) <= 160 and 100 <= len(body) <= 4000):
                    continue
                if len(re.findall(r"[A-Za-z]+", query)) < 5 or not query.isascii():
                    continue
                if node.name.lower() in query.lower() or query.lower() in body.lower():
                    continue
                if len(title) > 150 or not re.search(r"[A-Za-z]", body) or "\x00" in detail:
                    continue
                yield query, title, body


def generate():
    pairs = list(entries())
    questions = collections.Counter(q.casefold() for q, _, _ in pairs)
    passages = collections.Counter(b.casefold() for _, _, b in pairs)
    all_text = "\n".join(b.casefold() for _, _, b in pairs)
    docs, queries = [], []
    for q, title, body in pairs:
        if questions[q.casefold()] > 1 or passages[body.casefold()] > 1 or q.casefold() in all_text:
            continue
        source = "doc" + str(len(docs))
        docs.append(dict(title=title, body=body, source=source))
        # Use one fixed partition for development. Do not inspect the final split.
        split = "dev" if hashlib.sha256(q.encode()).digest()[0] < 64 else "final"
        queries.append(dict(query=q, source=source, lang="en", split=split))
    return dict(docs=docs, queries=queries, negatives=[], version=sys.version.split()[0])


if __name__ == "__main__":
    print(json.dumps(generate(), ensure_ascii=True))
