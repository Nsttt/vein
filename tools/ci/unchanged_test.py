#!/usr/bin/env python3
"""Tests unchanged.py with a GitHub that is made up, and that it finds each of its jobs in build.yml."""
import os
import sys
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
import unchanged as u  # noqa: E402

BUILD = (Path(__file__).resolve().parents[2] / ".github/workflows/build.yml").read_text()
NOW = u.datetime.datetime.now(u.datetime.timezone.utc)
MINE, THEIRS = "a" * 40, "b" * 40
FILES = {".github/workflows/build.yml": "1", "core/engine.blood": "1", "node/main.blood": "1", "lab/lib.sh": "1", "app/phone/App.tsx": "1", "docs/SPEC.md": "1"}


class Unchanged(unittest.TestCase):
    def look(self, changed, ends="success", days=0, repo="o/r", title=f"a title {THEIRS}", without=()):
        """What is left out when an earlier run had `changed` in place of our files, and its jobs ended with `ends`."""
        os.environ["GITHUB_REPOSITORY"] = "o/r"
        names = u.names_of(BUILD)
        run = {"id": 7, "event": "pull_request", "head_sha": "c" * 40, "display_title": title, "html_url": "run", "head_repository": {"full_name": repo},
               "created_at": (NOW - u.datetime.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")}

        def ask(path):
            if "workflows/ci.yml/" in path:
                return {"workflow_runs": [run]}
            if "workflows/main.yml/" in path:
                return {"workflow_runs": []}
            if "/jobs" in path:
                return {"jobs": [{"name": "build / " + n, "conclusion": ends} for l in names.values() for n in l if n not in without]}
            there = {**FILES, **(changed if THEIRS in path else {})}
            return {"truncated": False, "tree": [{"path": p, "mode": "100644", "sha": s, "type": "blob"} for p, s in there.items() if s]}

        u.ask = ask
        return set(u.look(MINE, names))

    def test_names(self):
        names = u.names_of(BUILD)
        self.assertEqual(names["ios"], ["iOS app"])
        self.assertEqual(names["macos-tests"], ["macOS tests 1/2", "macOS tests 2/2"])
        self.assertGreater(len(names["labs"]), 1)
        for key in u.UNREAD:
            self.assertIn(f"contains(needs.plan.outputs.passed, ' {key} ')", BUILD)
            self.assertIn(f"unchanged.py --remove {key}\n", BUILD)

    def test_same_files(self):
        self.assertEqual(self.look({}), set(u.UNREAD))
        self.assertEqual(self.look({"docs/SPEC.md": "2"}), set(u.UNREAD))

    def test_only_what_reads_it_runs(self):
        self.assertEqual(set(u.UNREAD) - self.look({"app/phone/App.tsx": "2"}), {"ios", "android"})
        self.assertEqual(set(u.UNREAD) - self.look({"lab/lib.sh": "2"}), {"labs", "unit"})
        self.assertEqual(self.look({"core/engine.blood": "2"}), {"windows-app", "bombadil"})
        self.assertEqual(set(u.UNREAD) - self.look({"web/site/src/content/docs/docs/reference/api.md": "2"}), {"unit"})
        self.assertEqual(set(u.UNREAD) - self.look({"web/bombadil/kit.ts": "2"}), {"bombadil"})
        # The app for Windows draws its icon from this one.
        self.assertNotIn("windows-app", self.look({"web/console/page/icon.svg": "2"}))

    def test_everything_runs(self):
        for what in ({".github/workflows/ci.yml": "2"}, {"something/new": "1"}, {".github/workflows/build.yml": None}):
            self.assertEqual(self.look(what), set(), what)
        for how in ({"ends": "failure"}, {"ends": "skipped"}, {"ends": None}, {"days": 8}, {"repo": "fork/r"}, {"title": "no commit"}):
            self.assertEqual(self.look({}, **how), set(), how)

    def test_one_part_is_missing(self):
        self.assertEqual(set(u.UNREAD) - self.look({}, without=("macOS tests 2/2",)), {"macos-tests"})


unittest.main()
