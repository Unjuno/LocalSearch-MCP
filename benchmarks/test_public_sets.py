"""Network-free synthetic tests for public benchmark ingestion."""
import hashlib
import io
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

if __package__:
    from . import public_sets as sets
else:
    import public_sets as sets


class PublicSetsTests(unittest.TestCase):
    def test_pooled_judgments(self):
        topics = {"1": "alpha", "2": "beta", "unused": "unused"}
        rows = [("1", "x", "1"), ("1", "y", "0"), ("2", "z", "1")]
        queries, pool = sets._questions(topics, rows, "ja", (2, 3, 3))
        self.assertEqual(pool, {"x", "y", "z"})
        self.assertEqual([q["relevant"] for q in queries], [["x"], ["z"]])
        self.assertEqual([q["q"] for q in queries], ["alpha", "beta"])

    def test_judgment_mismatches(self):
        topics = {"1": "alpha", "2": "beta"}
        rows = [("1", "x", "1"), ("2", "y", "1")]
        invalid = [
            (rows, (2, 3, 2)),
            (rows + rows, (2, 4, 2)),
            (rows + [("3", "z", "1")], (3, 3, 3)),
            (rows + [("2", "x", "2")], (2, 3, 2)),
            ([rows[0], ("2", "y", "0")], (1, 2, 2)),
        ]
        for bad, counts in invalid:
            with self.assertRaises(ValueError):
                sets._questions(topics, bad, "ja", counts)

    def test_bright_selection_and_exclusions(self):
        rows = [{"id": k, "content": "text"} for k in "abcde"]
        examples = [dict(query="alpha", gold_ids=["e"], excluded_ids=["N/A", "a"],
                         reasoning="unused", gold_ids_long=["unused"])]
        docs, queries = sets._bright_pool(rows, examples, 2)
        self.assertEqual((docs, queries), sets._bright_pool(rows[::-1], examples, 2))
        distractors = sorted("abcd", key=lambda i: hashlib.sha256(i.encode()).digest())[:2]
        self.assertEqual({d["id"] for d in docs}, {"e", *distractors})
        self.assertTrue(all(d["title"] == "" and d["body"] == "text" for d in docs))
        self.assertEqual(queries, [dict(q="alpha", lang="en", relevant=["e"], excluded=["a"])])
        sets._validate(docs, queries)
        with self.assertRaises(ValueError):
            sets._bright_pool(rows[:-1], examples, 2)
        with self.assertRaises(ValueError):
            sets._bright_pool(rows, examples, 5)
        queries[0]["excluded"] = ["e"]
        with self.assertRaises(ValueError):
            sets._validate(docs, queries)

    def test_bad_document_or_query(self):
        doc = dict(id="x", title="A", body="word")
        query = dict(q="alpha", lang="en", relevant=["x"])
        for docs, q in [([doc, doc], query), ([doc], dict(query, relevant=["absent"])),
                        ([doc], dict(query, q="")), ([dict(doc, body=" ")], query)]:
            with self.assertRaises(ValueError):
                sets._validate(docs, [q])

    def test_no_arbitrary_input_or_checkout_cache(self):
        with patch.object(sets.urllib.request, "urlopen") as get:
            for name in ("unknown", "scifact"):
                with self.assertRaises(ValueError):
                    sets.prepare(name, Path(__file__).parent)
            get.assert_not_called()

    def test_digest_and_cache(self):
        good = b"synthetic"
        pin = hashlib.sha256(good).hexdigest()
        with TemporaryDirectory() as tmp, patch.object(sets.urllib.request, "urlopen") as get:
            folder = Path(tmp)
            for payload, limit in [(b"wrong", 100), (good, 2), (good, 100)]:
                source = io.BytesIO(payload)
                source.status = 200
                source.url = sets.SCI
                get.return_value = source
                if payload != good or limit < len(good):
                    with self.assertRaises(ValueError):
                        sets._fetch(folder, sets.SCI, pin, limit)
                    self.assertEqual(list(folder.iterdir()), [])
                else:
                    path = sets._fetch(folder, sets.SCI, pin, limit)
            self.assertEqual(sets._fetch(folder, sets.SCI, pin).read_bytes(), good)
            path.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                sets._fetch(folder, sets.SCI, pin)
            self.assertEqual(get.call_count, 3)

    def test_errors_do_not_expose_data(self):
        with TemporaryDirectory() as tmp, patch.object(sets, "_scifact", side_effect=ValueError("hidden")):
            with self.assertRaises(RuntimeError) as exc:
                sets.prepare("scifact", Path(tmp))
            self.assertNotIn("hidden", str(exc.exception))


if __name__ == "__main__":
    unittest.main()
