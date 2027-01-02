#!/usr/bin/env python3
"""Tests description.py with descriptions that are made up."""
import sys
import unittest

sys.dont_write_bytecode = True
import description as d  # noqa: E402

GOOD = "In short.\n\n## Why\nIt broke.\n\n## Proof\nThe test fails on `main`.\n\n## For you to decide\nNothing.\n\n## Not tried\n- Windows\n"


class Description(unittest.TestCase):
    def lacks(self, body, files=("docs/SPEC.md",), title="fix: a thing"):
        return len(d.missing(title, body, files))

    def test_the_four_parts(self):
        self.assertEqual(self.lacks(GOOD), 0)
        self.assertEqual(self.lacks(GOOD.replace("\n", "\r\n")), 0)
        self.assertEqual(self.lacks(""), 4)
        self.assertEqual(self.lacks(GOOD.replace("## Why", "## Reasons")), 1)
        self.assertEqual(self.lacks(GOOD.replace("- Windows", "<!-- what? -->")), 1)
        self.assertEqual(self.lacks(GOOD.replace("Nothing.\n", "")), 1)
        # A smaller heading does not end a part, and code has none.
        self.assertEqual(self.lacks(GOOD.replace("The test", "### On a Mac\nThe test")), 0)
        self.assertEqual(self.lacks(GOOD.replace("- Windows", "```sh\n## Why\n```\nWindows")), 0)

    def test_the_title_has_a_type(self):
        for title in ("Prevent two sessions", "Fix: a thing", "fix a thing", "fix:"):
            self.assertEqual(self.lacks(GOOD, title=title), 1, title)
        for title in ("feat!: a thing", "fix(core): a thing", "docs: a thing"):
            self.assertEqual(self.lacks(GOOD, title=title), 0, title)

    def test_a_picture_where_something_can_be_seen(self):
        for f in ("web/console/page/views/a.tsx", "app/linux/vein_app.py", "app/macos/Menu.swift", "web/site/src/pages/index.astro", "app/phone/src/Home.tsx", "web/demo/index.html"):
            self.assertEqual(self.lacks(GOOD, [f]), 1, f)
            self.assertEqual(self.lacks(GOOD.replace("The test", "![before](https://x/y.png) The test"), [f]), 0, f)
            self.assertEqual(self.lacks(GOOD.replace("The test", "Nothing to see: only the order of two calls\nThe test"), [f]), 0, f)
        for f in ("web/site/src/content/docs/docs/start/index.md", "app/macos/test/run.swift", "app/phone/test/a.tsx", "web/console/test/page_test.mjs", "node/main.blood"):
            self.assertEqual(self.lacks(GOOD, [f]), 0, f)
        self.assertEqual(self.lacks(GOOD.replace("The test", "Nothing to see:\nThe test"), ["web/console/page/a.tsx"]), 1)
        self.assertEqual(self.lacks(GOOD.replace("It broke", "![a](b)"), ["web/console/page/a.tsx"]), 1)

    def test_a_mutant_for_a_fix_where_others_are(self):
        self.assertEqual(self.lacks(GOOD, ["core/engine.blood"]), 1)
        self.assertEqual(self.lacks(GOOD, ["core/engine.blood"], "fix(core)!: a thing"), 1)
        self.assertEqual(self.lacks(GOOD, ["core/engine.blood", "tools/mutants.py"]), 0)
        self.assertEqual(self.lacks(GOOD.replace("The test", "**No mutant:** the compiler refuses the old way\nThe test"), ["core/engine.blood"]), 0)
        self.assertEqual(self.lacks(GOOD, ["core/engine.blood"], "refactor: a thing"), 0)
        self.assertEqual(self.lacks(GOOD, ["core/engine_tests.blood"]), 0)
        # Nobody gets in by a path that is slow.
        self.assertEqual(self.lacks(GOOD, ["core/paths/lanes.blood"]), 0)


unittest.main()
