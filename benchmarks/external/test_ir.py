import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from candidates import features, pack
from evaluate import check_footer, clean, wire
from panels import clip, outside, panel, url
from scoring import score, summarize
from verify import verify


class Metrics(unittest.TestCase):
    def test_linear_trec_gains_and_denominator(self):
        # A relevant document missing from the retrieved pool still affects IDCG and recall.
        s = score(["b", "a"], {"a": 3, "b": 1, "c": 2})
        self.assertAlmostEqual(s["ndcg10"], (1 + 3/math.log2(3)) / (3 + 2/math.log2(3) + 0.5))
        self.assertEqual(s["recall10"], 2/3)
        self.assertNotIn("mrr100", s)

    def test_cutoffs_and_empty(self):
        s = score([str(i) for i in range(100)], {"99": 1}, 100)
        self.assertEqual(s["mrr100"], 0.01)
        self.assertEqual(s["ndcg10"], 0)
        self.assertNotIn("recall1000", s)
        self.assertTrue(all(v == 0 for v in score([], {"d": 1}).values()))

    def test_disallowed_records(self):
        for run, labels in [(["a", "a"], {"a": 1}), (["a"], {"a": 0}), (["b"], {"a": 1, "b": -1})]:
            with self.assertRaises(ValueError):
                score(run, labels)

    def test_exclusion_before_cutoff(self):
        self.assertEqual(clean("bright", "1", ["x", "z", "2"], {"1": {"x": -1, "2": 1}}, 2),
                         ["z", "2"])
        self.assertEqual(clean("scifact", "1", ["1", "2"], {"1": {"2": 1}}, 1), ["2"])

    def test_pairs_and_missing(self):
        runs = {"local": {"a": ["1"], "b": []}, "ref": {"b": ["2"], "a": []}}
        labels = {"a": {"1": 1}, "b": {"2": 1}}
        result = summarize(labels, runs, 10)
        self.assertEqual(result["systems"]["local"]["ndcg10"], 0.5)
        diff = result["paired"]["local_minus_ref"]["ndcg10"]
        self.assertEqual((diff["wins"], diff["losses"], diff["ties"]), (1, 1, 0))
        del runs["ref"]["b"]
        with self.assertRaises(ValueError):
            summarize(labels, runs, 10)


class Boundaries(unittest.TestCase):
    def test_private_panel_validation(self):
        with TemporaryDirectory() as raw:
            d = Path(raw)
            row = '{"_id":"1","text":"sample"}\n'
            (d / "queries.jsonl").write_text(row)
            path = d / "qrels.tsv"
            header = "query-id\tcorpus-id\tscore\n"
            for invalid in ["", "1\td\t0\n", "2\td\t1\n", "1\td\t1\n"*2]:
                path.write_text(header + invalid)
                with self.assertRaises(ValueError):
                    panel("private", d)
            path.write_text(header + "1\td\t1\n")
            self.assertEqual(panel("private", d), ({"1": "sample"}, {"1": {"d": 1}}))
            (d / "queries.jsonl").write_text(row * 2)
            with self.assertRaises(ValueError):
                panel("private", d)

    def test_collision_and_drift(self):
        with patch("panels.topics", return_value=[("a", "text")]), \
                patch("panels.judgments", return_value=[("a", "x", 1), ("a", "x", -1)]):
            with self.assertRaises(ValueError):
                panel("bright", None)
        with TemporaryDirectory() as tmp:
            (Path(tmp) / "fresh.csv").write_text("tampered")
            with self.assertRaises(ValueError):
                verify(Path(tmp), ["freshqa"])

    def test_normalization_and_lengths(self):
        self.assertEqual(clip("a🙂b", 2), "a")
        self.assertEqual(clip("a🙂b", 3), "a🙂")
        self.assertEqual(features("WIND wind 日本語"), ["wind", "日本語", "日本", "本語"])
        self.assertNotIn("private-key", url("private-key"))
        f = pack("q", "query", [[("doc", "a"*300, "b"*800)], []])
        hit = f["results"][0]
        self.assertEqual((len(hit["title"]), len(hit["content"])), (160, 300))
        self.assertEqual(json.loads(wire(f)), f)

    def test_no_untrusted_footer_passthrough(self):
        row = dict(dataset="demo", documents=10, queries=1, pool_sha256="abc")
        check_footer(row, "demo", 1, "abc")
        for changes in [dict(documents=False), dict(extra="private"), dict(queries=0),
                        dict(pool_sha256="wrong"), dict(dataset="other")]:
            with self.assertRaises(ValueError):
                check_footer(dict(row, **changes), "demo", 1, "abc")

    def test_checkout_exclusion(self):
        with self.assertRaises(ValueError):
            outside(__file__)


if __name__ == "__main__":
    unittest.main()
