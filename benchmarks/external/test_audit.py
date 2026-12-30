"""Offline synthetic tests for aggregate-only leakage checks."""

from collections import Counter
import gzip
from itertools import combinations
import json
from pathlib import Path
import random
import tempfile
import unittest

import audit


class OverlapAudit(unittest.TestCase):
    def test_normalized_rows_and_threshold(self):
        self.assertEqual(audit.normalize("  ＡＢ， Straße\nガ？"), "abstrasseガ")
        result = audit.overlaps({"a": ["abcdef", "abcdef"], "b": ["abcdefg", "abcdef"]})
        by_pair = {record["panels"]: record for record in result}
        self.assertEqual(by_pair["a", "a"]["exact"], 1)
        self.assertEqual(by_pair["a", "b"]["exact"], 2)
        self.assertEqual(by_pair["a", "b"]["exact_unique"], 1)
        self.assertEqual(by_pair["a", "b"]["near"], 2)  # Four of five trigrams.
        self.assertEqual(by_pair["a", "b"]["affected_rows"], {"a": 2, "b": 2})
        self.assertEqual(audit.overlaps({"a": ["abcdef", "abcdefgh", "a", "b"]}), [])

    def test_candidate_pruning_matches_exhaustive(self):
        rng = random.Random(84)
        base = ["".join(rng.choices("abcdef日月", k=rng.randint(1, 50))) for _ in range(30)]
        panels = {"a": base + base[:3], "b": [s + "q" for s in base] + base[1:7]}
        expected = Counter()
        rows = [(p, s, audit.trigrams(s)) for p, values in panels.items() for s in values]
        for (p, a, x), (q, b, y) in combinations(rows, 2):
            if a == b:
                expected[p, q, "exact"] += 1
            elif x and y and len(x & y) / len(x | y) >= 0.8:
                expected[p, q, "near"] += 1
        found = Counter()
        for record in audit.overlaps(panels):
            for kind in ("near", "exact"):
                found[(*record["panels"], kind)] = record[kind]
        self.assertEqual(expected, found)

    def test_source_scan_and_fixture_extraction(self):
        with tempfile.TemporaryDirectory() as tmp:
            local, rust = Path(tmp) / "local", Path(tmp) / "rust"
            for name in ("lib", "data", "worker", "adapters", "tests", "benchmarks"):
                (local / name).mkdir(parents=True)
            for name in ("src", "data", "bench", "tests"):
                (rust / name).mkdir(parents=True)
            (local / "worker" / "test.ts").write_text('call("Ｚ-Ｚ Test!")')
            (local / "tests" / "example.mjs").write_text('const query = "Foo";')
            (rust / "bench" / "data.json.gz").write_bytes(
                gzip.compress(b'{"queries":[{"query":"ZZtest","answer":"hidden"},{"q":"check"}]}'))
            (rust / "data" / "binary").write_bytes(b"\0Test")
            sources, prior = audit.source_scan({"holdout": ["zztest", "foo"]}, local, rust)
            self.assertEqual(sources["local/worker"]["matched_rows"], {"holdout": 1})
            self.assertEqual(sources["rustxng/bench"]["matched_rows"], {"holdout": 1})
            self.assertEqual(sources["rustxng/data"]["skipped"], 1)
            self.assertEqual(prior, {"local-prior-unique": ["foo"],
                                     "rustxng-prior-unique": ["check", "zztest"]})
            self.assertNotIn("zztest", json.dumps(sources))
            self.assertNotIn("zztest", json.dumps(audit.overlaps({"a": ["zztest", "zztest"]})))

    def test_invalid_or_repeated_input(self):
        with self.assertRaises(ValueError):
            audit.external(Path(audit.__file__))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "topics.tsv"
            for raw in ("1\t!?\n", "1\ta\n1\tb\n", "missing-tab"):
                path.write_text(raw)
                with self.assertRaises(ValueError):
                    audit.indexed(path, tsv=True)

    def test_separate_qa_and_opaque_coverage(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sheet.csv"
            path.write_text("Warning: sample\n^\nid,split,question,answer_0\n"
                            "1,DEV,Alpha?,secret\n2,TEST,ａｌｐｈａ,private\n")
            panels = audit.fresh_questions(path)
            self.assertEqual(panels, {"freshqa-dev": ["alpha"], "freshqa-test": ["alpha"]})
            self.assertEqual(audit.overlaps(panels)[0]["exact"], 1)
            path.write_text("problem,canary\n" + "eQ==,canary GUID browsecomp:fake\n" * 2)
            self.assertEqual(audit.opaque_inventory(path),
                             {"rows": 2, "unique_encoded_problems": 1, "text_compared": False})


if __name__ == "__main__":
    unittest.main()
