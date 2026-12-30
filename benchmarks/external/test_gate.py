from copy import deepcopy
import unittest

import gate


def fixture():
    expected = dict(gate.EXPECTED, private=(4, 8))
    for name, (n, docs) in expected.items():
        metrics = {"n": n, "systems": {k: {"empty": 0, "ndcg10": .5}
                                      for k in ["local", "baseline", "rustxng"]},
                   "paired": {"local_minus_baseline": {"ndcg10": {"ties": n}}}}
        results = {"scores": metrics} if name != "plus" else {"evidence": metrics, "gold": metrics}
        yield dict(dataset=name, documents=docs, changed_rankings=0,
                   mode="rerank", depth=100, **results)
        if name in ("private", "scifact"):
            yield dict(dataset=name, documents=docs, changed_rankings=0,
                       mode="full_index", depth=10, **results)


class GateTests(unittest.TestCase):
    def test_reports(self):
        rows = list(fixture())
        self.assertEqual(gate.verify_runs(rows, 4, 8), 3119)
        for bad in [rows[:-1], rows + rows[:1]]:
            with self.assertRaises(ValueError):
                gate.verify_runs(bad, 4, 8)
        for key, value in (("documents", 2), ("depth", 5), ("changed_rankings", 1)):
            bad = deepcopy(rows)
            bad[0][key] = value
            with self.assertRaises(ValueError):
                gate.verify_runs(bad, 4, 8)
        del rows[0]["scores"]["systems"]["baseline"]
        with self.assertRaises(ValueError):
            gate.verify_runs(rows, 4, 8)
