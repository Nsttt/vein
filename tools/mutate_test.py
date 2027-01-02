#!/usr/bin/env python3
"""Tests how mutate.py picks the mutants for a change, with files that are made up."""
import sys
import unittest

sys.dont_write_bytecode = True
import mutate as m  # noqa: E402

CODE = {"core/rules.blood": "".join(f"line {n}\n" for n in range(1, 201)), "core/wire.blood": "a\nb\n"}
ALL = [{"id": i, "file": f, "what": "break it", "old": old, "new": ""} for i, f, old in (
    ("R1", "core/rules.blood", "line 10\n"), ("R2", "core/rules.blood", "line 30\n"), ("R3", "core/rules.blood", "line 190\n"), ("W1", "core/wire.blood", "b\n"))]
KNOWN = {x["id"]: dict(x) for x in ALL}


class Nearest(unittest.TestCase):
    def near(self, lines, known=KNOWN, turn=""):
        return [x["id"] for x in m.nearest(ALL, lines, known, CODE.get, turn, {*CODE, "core/rules_log.blood"})]

    def test_what_is_near_comes_first_and_what_is_far_not_at_all(self):
        self.assertEqual(self.near({"core/rules.blood": [12]}), ["R1", "R2"])
        self.assertEqual(self.near({"core/rules.blood": [28, 200]}), ["R2", "R3", "R1"])
        self.assertEqual(self.near({"core/rules.blood": [100]}), [])
        self.assertEqual(self.near({}), [])
        self.assertEqual(self.near({"core/other.blood": [1]}), [])

    def test_a_mutant_that_is_new_or_changed_comes_before_all_others(self):
        self.assertEqual(self.near({"core/rules.blood": [10]}, {i: k for i, k in KNOWN.items() if i != "W1"})[0], "W1")
        self.assertEqual(self.near({}, KNOWN | {"R3": KNOWN["R3"] | {"old": "line 191\n"}}), ["R3"])
        self.assertEqual(self.near({}, KNOWN | {"R3": KNOWN["R3"] | {"file": "core/wire.blood"}}), ["R3"])

    def test_a_change_to_the_tests_alone_tries_their_file(self):
        self.assertEqual(sorted(self.near({"core/rules_tests.blood": [1]})), ["R1", "R2", "R3"])
        self.assertEqual(sorted(self.near({"core/rules_groups_tests.blood": [1]})), ["R1", "R2", "R3"])
        self.assertEqual(self.near({"core/attack_tests.blood": [1]}), [])
        # rules_log.blood is there and has no mutants, so its tests say nothing of rules.blood.
        self.assertEqual(self.near({"core/rules_log_tests.blood": [1]}), [])
        # Also when the code has changed, but far away.
        self.assertEqual(self.near({"core/rules.blood": [12], "core/rules_tests.blood": [1]}), ["R1", "R2", "R3"])
        # Not always the same ones first, or those after the limit would never be tried.
        self.assertGreater(len({self.near({"core/rules_tests.blood": [1]}, turn=str(t))[0] for t in range(50)}), 1)

    def test_the_lines_of_a_diff(self):
        diff = "--- a/core/a.blood\n+++ b/core/a.blood\n@@ -3 +3,2 @@ fn x\n-a\n+b\n+c\n@@ -9,2 +9,0 @@\n-d\n-e\n--- a/core/b.blood\n+++ /dev/null\n@@ -1 +0,0 @@\n-f\n"
        self.assertEqual(m.lines_of(diff), {"core/a.blood": [3, 4, 9], "core/b.blood": [0]})

    def test_the_mutants_as_they_are_written(self):
        known = m.written((m.ROOT / "tools/mutants.py").read_text())
        self.assertEqual(len(known), len(m.MUTANTS))
        self.assertEqual(m.nearest(m.MUTANTS, {}, known, None, "", set()), [])


unittest.main()
