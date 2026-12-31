#!/usr/bin/env python3
"""Checks that the docs of the local API have every name that its JSON has. What a field means stands only there."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "web/site/src/content/docs/docs/reference/api.md"
# What the paths of the API take and answer. Those of the console are not for others, and are not in here.
VIEWS = ["node/api", "node/hearts", "node/net", "node/networks", "node/system"]
# A response can have several field tables. Scope reused names to the endpoint that returns them.
RESPONSES = {
    "StatusView": "GET /status", "SlowView": "GET /status",
    "PeerView": "GET /peer", "PathView": "GET /peer", "LeftOutView": "GET /peer",
    "NetworkView": "GET /network", "RefusedRouteView": "GET /network", "DropsView": "GET /network",
    "ArteryView": "GET /artery", "ArteryHeartView": "GET /artery",
    "WayView": "POST /wake",
}


def response_names(text):
    """Collect level-three sections with their subsections, ignoring headings in code examples."""
    sections = {}
    heading, code = None, False
    for line in text.splitlines():
        if line.lstrip().startswith("```"):
            code = not code
        if not code and re.match(r"^#{1,3} ", line):
            heading = line[4:] if line.startswith("### ") else None
            if heading in RESPONSES.values():
                if heading in sections:
                    sys.exit(f"duplicate API section: {heading}")
                sections[heading] = []
        elif heading in sections:
            sections[heading].append(line)
    return {heading: names_in("\n".join(lines)) for heading, lines in sections.items()}


def camel(name):
    first, *rest = name.split("_")
    return first + "".join(r.capitalize() for r in rest)


def structs(source):
    """Each struct that is JSON, with the JSON name and the type of its fields."""
    attributes, struct, out = [], None, {}
    for line in map(str.strip, source.split("\n")):
        if line.startswith("@"):
            attributes.append(line)
            continue
        if line.startswith("//") or not line:
            continue
        given = " ".join(attributes)
        if opened := re.match(r"(?:pub |priv )?(?:linear )?struct (\w+)", line):
            struct = (opened[1], "camelCase" in given) if "derive(" in given and "std.Json" in given else None
            if struct:
                out[struct[0]] = []
        elif line == "}":
            struct = None
        elif struct and (field := re.match(r"(?:pub |priv )?(\w+): ([^=]+)", line)):
            renamed = re.search(r'rename: "(\w+)"', given)
            out[struct[0]].append((renamed[1] if renamed else camel(field[1]) if struct[1] else field[1], field[2]))
        attributes = []
    return out


def names_in(text):
    return set(re.findall(r"\w+", " ".join(re.findall(r"```.*?```|`[^`\n]+`", text, re.S))))


def missing(text, every, first):
    """The fields that the docs do not name, of the structs in `first` and of all that these are made of."""
    sections, everywhere, out, todo, seen = response_names(text), names_in(text), [], list(first), set()
    while todo:
        name = todo.pop(0)
        if name in seen or name not in every:
            continue
        seen.add(name)
        said = everywhere
        if name in RESPONSES:
            heading = RESPONSES[name]
            if heading not in sections:
                sys.exit(f"missing API section: ### {heading}")
            said = sections[heading]
        for field, kind in every[name]:
            if field not in said:
                out.append(f"{name}: {field}")
            todo += re.findall(r"\b[A-Z]\w+", kind)
    return out


def main():
    every = {}
    for folder in VIEWS:
        for file in sorted((ROOT / folder).glob("*.blood")):
            if not file.name.endswith("_tests.blood"):
                every.update(structs(file.read_text()))
    first = [name for name in every if name.endswith(("View", "Body"))]
    if lost := missing(DOCS.read_text(), every, first):
        sys.exit(f"{DOCS.relative_to(ROOT)} does not say what these fields of the API mean:\n  " + "\n  ".join(lost))


if __name__ == "__main__":
    main()
