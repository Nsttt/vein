#!/usr/bin/env python3
"""Tests needed.py with the lists that the workflows really have, and that ci.yml asks for each part."""
import sys
import unittest

sys.dont_write_bytecode = True
import needed as n  # noqa: E402


def text(name):
    return (n.ROOT / ".github/workflows" / name).read_text()


class Needed(unittest.TestCase):
    def test_what_each_change_needs(self):
        for files, want in (
            (["core/engine.blood"], {"build"}),
            (["AGENTS.md"], {"site"}),
            (["docs/THREATS.md"], {"site"}),
            (["docs/SPEC.md"], {"build", "site"}),
            (["web/site/src/styles/a.css"], {"site"}),
            (["web/site/src/content/docs/docs/network/own-page.md"], {"build", "site"}),
            (["web/site/src/content/docs/docs/reference/api.md"], {"build", "site"}),
            (["web/console/DESIGN.md", "core/engine.blood"], {"build", "site"}),
            (["something/new"], {"build"}),
            (["packaging/get/install.sh"], {"build", "site"}),
            ([".github/workflows/ci.yml"], {"build", "site"}),
            (["tools/ci/needed.py"], {"build", "site"}),
            ([".github/workflows/site.yml"], {"build", "site"}),
            ([], set()),
        ):
            got = {part for part, w in n.PARTS.items() if n.needed(files, n.paths_of(text(w)))}
            self.assertEqual(got, want, files)

    def test_nobody_leaves_out_what_they_change(self):
        for own in (".github/workflows/main.yml", "tools/ci/needed.py"):
            self.assertTrue(n.needed(["node/api/api.blood", own], ["**", "!node/api/**", "!.github/**", "!tools/ci/**"]), own)
        self.assertFalse(n.needed(["node/api/api.blood"], ["**", "!node/api/**"]))

    def test_patterns(self):
        self.assertTrue(n.fits("README.md", "**/*.md") and n.fits("a/b/c.md", "**/*.md") and n.fits("a/b", "a/**") and n.fits("a/b", "a/*"))
        self.assertFalse(n.fits("a/b/c", "a/*") or n.fits("ab", "a/**") or n.fits("aXb", "a.b"))
        with self.assertRaises(ValueError):
            n.fits("a", "[ab]")
        with self.assertRaises(ValueError):
            n.paths_of("on: push\n")

    def test_ci_asks_for_each(self):
        ci = text("ci.yml")
        for part in n.PARTS:
            self.assertIn(f"if: ${{{{ needs.look.outputs.{part} == 'yes' }}}}", ci)
        self.assertIn("if: ${{ needs.look.outputs.mutants == 'yes' }}", ci)
        self.assertIn(f"needs: [look, {', '.join(n.PARTS)}, mutants]", ci)
        self.assertNotIn("paths:", ci)
        # The name that main asks for is not given to a pull request for another branch.
        self.assertIn("name: ${{ github.base_ref == 'main' && 'all checks' || 'all checks, but not for main' }}", ci)


unittest.main()
