import math
import unittest

try:
    import fixed as f
except ImportError:
    from . import fixed as f


class FixedTests(unittest.TestCase):
    def test_mapping(self):
        docs = [
            dict(
                id="secret-id",
                title="x" * 159 + "🍒",
                body="text",
                explanation="hidden",
            )
        ]
        qs = [dict(q="y" * 179 + "🌐", relevant=["secret-id"], answer="hidden")]
        bank, texts, labels, stats = f.inputs(docs, qs)
        self.assertEqual(texts, ["y" * 179])
        self.assertEqual(stats["query_clipped"], 1)
        self.assertEqual(labels, [(set(bank), set())])
        self.assertNotIn("secret-id", str(bank))
        self.assertNotIn("hidden", str(bank))
        self.assertEqual(next(iter(bank.values()))["body"], "🍒\ntext")

    def test_disjoint(self):
        for q in (
            dict(q="x", relevant=[]),
            dict(q="x", relevant=["a"], excluded=["a"]),
            dict(q="x", relevant=["b"]),
            dict(q="x", relevant=["a", "a"]),
        ):
            with self.assertRaises((KeyError, ValueError)):
                f.inputs([dict(id="a", title="t", body="b")], [q])

    def test_metrics(self):
        r = f.rank(["x", "a", "b"], {"b", "c"}, {"x"})
        self.assertAlmostEqual(r["ndcg10"], 1 / (math.log2(3) + 1))
        self.assertEqual(r["mrr10"], 0.5)
        self.assertEqual(r["recall10"], 0.5)
        self.assertEqual(r["hit5"], 1)
        self.assertEqual(r["hit1"], 0)
        self.assertEqual(f.rank([], {"a"}, set())["ndcg10"], 0)
        self.assertEqual(
            f.rank(["x"] + list("abcdefghij"), {"j"}, {"x"})["recall10"], 1
        )
        with self.assertRaises(ValueError):
            f.rank(["x", "x"], {"x"}, set())

    def test_no_web(self):
        with self.assertRaises(ValueError):
            with f.p.mcp(None, "rust", web=True, offline_home="tmp"):
                self.fail()

    def test_paired(self):
        def item(found):
            return dict(
                ms=1,
                tokens=8,
                partial=0,
                empty=0,
                returned=int(found),
                error=int(not found),
                **f.rank(["b"] if found else [], {"b"}, set())
            )

        pairs = [
            dict(local=item(True), rust=item(False)),
            dict(local=item(False), rust=item(True)),
        ]
        result = f.summarize(pairs, [12, 12])
        self.assertEqual(result["groups"], 1)
        self.assertEqual(result["ci95"], [0, 0])
        self.assertEqual(result["rust"]["error"], 1)
        self.assertEqual(result["rust"]["ndcg10"], 0.5)


if __name__ == "__main__":
    unittest.main()
