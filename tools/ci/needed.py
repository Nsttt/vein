#!/usr/bin/env python3
"""needed.py: which parts of ci.yml the checked out commit needs, compared with its first parent. For a pull request GitHub makes a commit that merges it, and there
the first parent is main. Prints a line for each part, such as build=yes.

The lists are the `paths` of main.yml, for all that is built and tested, and of site.yml, for the site. GitHub reads the same ones after a merge. ci.yml cannot have
such a list itself: a check that has to pass before a merge would then wait for ever where GitHub leaves the workflow out.
"""
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PARTS = {"build": "main.yml", "site": "site.yml"}
# Whoever changes these needs every part, whatever the lists say. Otherwise a change to a list could leave out the tests of what comes with it.
DECIDES = (".github/workflows/", "tools/ci/")


def paths_of(workflow):
    """The one list of `paths` in a workflow."""
    lists = re.findall(r"^    paths:\n((?:      .*\n)+)", workflow, re.M)
    if len(lists) != 1:
        raise ValueError(f"expected one list of paths, and found {len(lists)}")
    return [line.strip()[2:].strip("'\"") for line in lists[0].splitlines() if not line.strip().startswith("#")]


def fits(path, pattern):
    """Whether GitHub finds `path` with `pattern`. Of what it knows, this knows ** and *."""
    if re.search(r"[?+\[\]]", pattern):
        raise ValueError(f"{pattern}: only ** and * are known here")
    words = {"**/": "(?:.*/)?", "**": ".*", "*": "[^/]*"}
    return re.fullmatch("".join(words.get(w) or re.escape(w) for w in re.split(r"(\*\*/|\*\*|\*)", pattern)), path) is not None


def needed(changed, patterns):
    """Whether one of the changed files counts, or decides what is tested. ! takes files back, and the last pattern that fits a file decides."""
    def counts(path):
        if path.startswith(DECIDES):
            return True
        out = False
        for p in patterns:
            if fits(path, p.removeprefix("!")):
                out = not p.startswith("!")
        return out
    return any(counts(c) for c in changed)


def changed():
    """The files that the commit changes, a file that has moved under both of its names."""
    out = subprocess.run(["git", "diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD"], cwd=ROOT, check=True, capture_output=True, text=True).stdout
    return [f for f in out.split("\0") if f]


if __name__ == "__main__":
    files = changed()
    for part, workflow in PARTS.items():
        print(f"{part}={'yes' if needed(files, paths_of((ROOT / '.github/workflows' / workflow).read_text())) else 'no'}")
