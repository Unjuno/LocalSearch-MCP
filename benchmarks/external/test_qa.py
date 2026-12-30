"""Synthetic format checks. No real questions, answers or canaries."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import qa


AS_OF = "2026-04-21"
HEADER = "id,split,question,answer_0,fact_type,false_premise\n"
SHEET = ("Warning: synthetic\n^\n" + HEADER +
         '0,TEST,"private,\ntext",ref_value,fast-changing,\n'
         "1,TEST,token_B,ref_value,slow-changing,TRUE\n"
         "2,DEV,token_C,ref_value,never-changing,\n")
OPAQUE = "canary,problem,answer\ncanary GUID browsecomp:fake,eA==,eQ==\n"


class OfflineQA(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.source = Path(tmp.name) / "snapshot.csv"
        self.grades = Path(tmp.name) / "manual.csv"

    def run_case(self, source=SHEET, *, fresh=True, count=2, verdicts=None):
        self.source.write_text(source, encoding="utf-8-sig")
        digest = hashlib.sha256(self.source.read_bytes()).hexdigest()
        if verdicts is not None:
            columns = "relaxed,strict" if fresh else "correct"
            self.grades.write_text(
                f"id,source_sha256,as_of,status,{columns}\n"
                + verdicts.replace("@", f"{digest},{AS_OF}"), encoding="utf-8")
        return qa.evaluate("freshqa" if fresh else "browsecomp", self.source, digest,
                           AS_OF, count, None if verdicts is None else self.grades)

    def test_sheet_preamble_and_grades(self):
        result = self.run_case(verdicts="1,@,timeout,0,0\n0,@,ok,1,0\n")
        scores = result["scores"]
        self.assertEqual(scores["overall"]["relaxed_accuracy"], 0.5)
        self.assertEqual(scores["overall"]["strict_accuracy"], 0)
        self.assertEqual(scores["false-premise"]["timeout"], 1)
        self.assertEqual(scores["fast-changing"]["n"], 1)
        for value in ("private", "ref_value", "token_B", "token_C"):
            self.assertNotIn(value, json.dumps(result))

    def test_source_only_is_not_accuracy(self):
        result = self.run_case(SHEET.split("^\n")[1])
        self.assertEqual(result["mode"], "input_check_only")
        self.assertNotIn("scores", result)

    def test_opaque_reference(self):
        result = self.run_case(OPAQUE, fresh=False, count=1, verdicts="0,@,ok,1\n")
        self.assertEqual(result["scores"]["overall"]["correct_accuracy"], 1)
        for token in ("eA==", "eQ==", "fake", "canary"):
            self.assertNotIn(token, json.dumps(result))
        for bad in ("canary GUID browsecomp:", "eA==", "eQ=="):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.run_case(OPAQUE.replace(bad, "!"), fresh=False, count=1)

    def test_incomplete_or_inconsistent_grades(self):
        for rows in ("", "1,@,ok,1,1\n", "2,@,ok,1,1\n",
                     "0,@,ok,0,1\n", "0,@,ok,1,2\n", "0,@,error,1,1\n", "0,@,unknown,0,0\n",
                     "0,wrong,2026-04-21,ok,1,1\n", "0,@,ok,1,1,unexpected\n"):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                self.run_case(verdicts=rows + "1,@,ok,1,1\n")

    def test_source_validation(self):
        for bad in (SHEET.replace("1,TEST", "0,TEST"), SHEET.replace("1,TEST", "1,DEV"),
                    SHEET.replace("token_B", '"Ｐrivate, TEXT"'), SHEET.replace("ref_value", ""),
                    SHEET.replace("answer_0", "id"), SHEET.replace("TRUE", "TRUE,extra")):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.run_case(bad)
        with self.assertRaises(ValueError):
            qa.private_bytes(Path(qa.__file__))

    def test_frozen_inputs(self):
        self.run_case(verdicts="0,@,ok,1,1\n1,@,ok,1,1\n")
        digest = hashlib.sha256(self.source.read_bytes()).hexdigest()
        for pin, day in ((digest, "2026-04-22"), (digest, "2026-02-30"), ("0" * 64, AS_OF)):
            with self.subTest(day=day), self.assertRaises(ValueError):
                qa.evaluate("freshqa", self.source, pin, day, 2, self.grades)

    def test_cli_error_hides_input(self):
        self.source.write_bytes(b"private-failure\xff")
        digest = hashlib.sha256(self.source.read_bytes()).hexdigest()
        proc = subprocess.run([sys.executable, "-B", qa.__file__, "freshqa", str(self.source),
                               "--sha256", digest, "--as-of", AS_OF, "--count", "2"],
                              capture_output=True, text=True)
        self.assertEqual(proc.returncode, 2)
        self.assertFalse(proc.stdout)
        self.assertNotIn("private-failure", proc.stderr)
        self.assertNotIn(str(self.source), proc.stderr)


if __name__ == "__main__":
    unittest.main()
