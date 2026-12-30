"""Optional cross-check against a local build of NIST trec_eval on synthetic data."""
import os
from pathlib import Path
import random
import subprocess
from tempfile import TemporaryDirectory
import unittest

from scoring import score


class Reference(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("TREC_EVAL"), "optional NIST reference binary")
    def test_trec_eval(self):
        rng = random.Random(483)
        reference, run, expected = [], [], {}
        for i in range(100):
            docs = [str(j) for j in range(150)]
            labels = {doc: rng.randrange(4) for doc in rng.sample(docs, 16)}
            results = rng.sample(docs, 100)
            for doc, grade in labels.items():
                reference.append(f"{i} 0 {doc} {grade}\n")
            for rank, doc in enumerate(results, 1):
                run.append(f"{i} Q0 {doc} {rank} {101-rank} synthetic\n")
            actual = score(results, labels, 100)
            expected[str(i)] = dict(ndcg_cut_10=actual["ndcg10"], recall_100=actual["recall100"],
                                    recip_rank=actual["mrr100"])
        with TemporaryDirectory() as d:
            a, b = Path(d) / "qrels", Path(d) / "run"
            a.write_text("".join(reference))
            b.write_text("".join(run))
            ref = subprocess.check_output(
                [os.environ["TREC_EVAL"], "-q", "-m", "ndcg_cut.10", "-m", "recip_rank",
                 "-m", "recall.100", a, b], text=True)
        for line in ref.splitlines():
            metric, key, value = line.split()
            if key != "all":
                self.assertAlmostEqual(float(value), expected[key].pop(metric), delta=0.000051)
        self.assertFalse(any(expected.values()))


if __name__ == "__main__":
    unittest.main()
