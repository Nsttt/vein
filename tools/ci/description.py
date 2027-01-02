#!/usr/bin/env python3
"""description.py: whether the description of a pull request has what the owner needs to say yes or no, as AGENTS.md asks for it. TITLE and BODY are its title and
its text. The checked out commit is the pull request, merged, so what it changes is what differs from its first parent.
"""
import os
import re
import sys
from pathlib import Path

from needed import changed

sys.path.append(str(Path(__file__).resolve().parents[1]))
from mutants import MUTANTS  # noqa: E402

PARTS = ["Why", "Proof", "For you to decide", "Not tried"]
TYPED = re.compile(r"(feat|fix|refactor|build|ci|chore|docs|style|perf|test)(\([^)]+\))?!?: \S")
# What somebody can see: the console, the site and the apps. The text of a page of the docs is no picture.
SEEN = re.compile(r"web/console/page/|web/demo/index\.html$|web/site/(src|public)/|app/(linux|macos|windows|phone)/.*\.(py|swift|cs|tsx)$|app/android/app/src/main/res/")
UNSEEN = re.compile(r"\.md$|(^|/)[Tt]ests?/|web/site/src/(data|pages/\.well-known)/")
PICTURE = re.compile(r"!\[[^\]]*\]\(\S|<img\s|https://github\.com/user-attachments/assets/")


def parts_of(body):
    """The text below each heading, by the heading in small letters. What is below a smaller heading belongs to the larger one as well."""
    body = re.sub(r"<!--.*?-->", "", body.replace("\r\n", "\n"), flags=re.S)
    # A line of code may start with # too.
    bare = re.sub(r"^(```|~~~).*?^\1", lambda m: re.sub(r"^#", " ", m[0], flags=re.M), body, flags=re.S | re.M)
    heads = [(m.start(), m.end(), len(m[1]), m[2].strip(" :*").lower()) for m in re.finditer(r"^(#{1,6}) +(.+)$", bare, re.M)]
    out = {}
    for i, (_, end, level, name) in enumerate(heads):
        stop = next((s for s, _, l, _ in heads[i + 1:] if l <= level), len(body))
        out.setdefault(name, body[end:stop].strip())
    return out


def says(text, words):
    """Whether a line starts with these words and a colon, and goes on with a reason."""
    return re.search(rf"^[-* \t]*{words}:[* \t]*\w.{{9,}}", text, re.M | re.I) is not None


def missing(title, body, files):
    """What the description lacks, a sentence for each."""
    parts = parts_of(body)
    out = [f'"## {p}" is missing, or has nothing below it' for p in PARTS if not re.search(r"\w", parts.get(p.lower(), ""))]
    if not TYPED.match(title):
        out.append("the title has no type, such as fix: or feat:")
    proof = parts.get("proof", "")
    if any(SEEN.match(f) and not UNSEEN.search(f) for f in files) and not PICTURE.search(proof) and not says(proof, "Nothing to see"):
        out.append('this changes files of the console, the site or an app: "## Proof" needs a picture before and after, or one of what is new, or a line "Nothing to see: " with the reason')
    # The files of core/ that already have one are those where something is promised to keep others out.
    guarded = {m["file"] for m in MUTANTS if m["file"].startswith("core/")} & set(files)
    if re.match(r"fix\b", title) and guarded and "tools/mutants.py" not in files and not says(proof, "No mutant"):
        out.append(f'this mends {min(guarded)}, which has mutants. If it mends something that docs/THREATS.md promises, it needs one in tools/mutants.py that the new test catches. If not, say so in a line "No mutant: " in "## Proof"')
    return out


if __name__ == "__main__":
    lacks = missing(os.environ["TITLE"], os.environ["BODY"], changed())
    for what in lacks:
        print(f"::error::{what}")
    if lacks:
        print("AGENTS.md says what goes where, under Pull requests. Change the description, and this looks again by itself.")
    sys.exit(1 if lacks else 0)
