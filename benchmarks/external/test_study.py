import unittest

from candidates import field_terms
from blend import apply
from evaluate import clean
from study import BASE, GRID, blend, ranks, select, split


class Study(unittest.TestCase):
    def test_components_are_order_independent_and_transitive(self):
        base = 'abcdefghijklmnopqrstu'
        panels = {"one": {"1": base + "xyz", "2": base + "x"},
                  "two": {"3": base.upper() + "ＸＹＺ?!", "4": base + "xyzuvw"}}
        a = split(panels)
        self.assertEqual(a, split(dict(reversed(list(panels.items())))))
        self.assertEqual(len({v for panel in a.values() for v in panel.values()}), 1)

    def test_other_questions_cannot_change_weights(self):
        query = "City GPS 42 東京駅 GPS"
        first = list(field_terms({"a": query}))
        both = list(field_terms({"a": query, "b": "Tokyo GPS"}))
        self.assertEqual(dict((t, w) for t, w, _ in first),
                         dict((t, w) for t, w, keys in both if 0 in keys))
        self.assertIn(("gps", 1., [0, 1]), both)
        self.assertIn(("42", 1., [0]), first)
        self.assertIn(("東京", .65, [0]), first)

    def test_lane_mix_and_exclusions(self):
        docs = ["a", "b", "c"]
        pos = {"b": (1, None), "c": (None, 1), "a": (2, 2)}
        self.assertEqual(blend(docs, pos, BASE), docs)
        self.assertEqual(blend(docs, pos, (0, 100, 50)), docs)
        self.assertEqual(blend(docs, pos, (0, 100, 100)), ["b", "a", "c"])
        self.assertEqual(blend(docs, pos, (0, 100, 0)), ["c", "a", "b"])
        labels = {"q": {"b": -1, "c": 1}}
        rows = {"q": (docs, pos)}
        result = ranks("bright", rows, labels, (0, 100, 100))
        self.assertEqual(result["q"], clean("bright", "q", ["b", "a", "c"], labels, 100))
        self.assertEqual(len(set(GRID)), 121)
        choices = select({"bright": (rows, labels)})
        self.assertEqual(choices[0]["macro"], 1)
        self.assertGreater(choices[0]["macro"], choices[-1]["macro"])

    def test_offline_ids(self):
        row = dict(balanced=["a", "b"], first=["b"], second=["a"])
        self.assertEqual(apply(row, (0, 100, 100)), ["b", "a"])
        for invalid in [dict(row, first=[]), dict(row, first=["b", "b"]), dict(row, grade=1)]:
            with self.assertRaises(ValueError):
                apply(invalid, BASE)
        with self.assertRaises(ValueError):
            apply(row, (-1, 20, 75))

    def test_missing_results_are_not_dropped(self):
        rows = {"q": ([], {})}
        labels = {"q": {"b": 1}}
        self.assertEqual(select({"private": (rows, labels)})[0]["macro"], 0)
