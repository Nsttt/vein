"""Reads what lab/speed/compare.sh measured, and says which differences between the two programs are more than chance.

The test: in each line the rounds are ranked by how far apart the two programs were, and the ranks of the rounds that the new one won are
weighed against those that it lost. If the two were the same, each round could as well have gone the other way, so we try all those ways and
believe a difference only if fewer than 1 in 100 have one as clear anywhere in the table.

(This is Wilcoxon's signed-rank test, with one limit for all lines. A second in which the machine did something else is one lost round, however
bad it was.)
"""
import itertools, math, sys

ALPHA = 0.01

def ranks(row):
    """The rank of each number by its size, with its sign. Equal ones share the middle of their ranks, and 0 counts for nobody."""
    sizes = sorted(abs(x) for x in row)
    middle = {s: sizes.index(s) + (sizes.count(s) + 1) / 2 for s in sizes}
    return [math.copysign(middle[abs(x)], x) if x else 0.0 for x in row]

def critical(rows, alpha=ALPHA):
    """What the clearest line in a table comes to by chance. `rows` has the ranks of each line, and the same round in the same place."""
    # All signs turned round give the same again, so the first one stays.
    clearest = sorted((max(abs(sum(map(float.__mul__, r, signs))) for r in rows)
                       for signs in itertools.product((1.0,), *[(1.0, -1.0)] * (len(rows[0]) - 1))), reverse=True)
    return clearest[int(alpha * len(clearest))]

def judge(row, limit):
    """The change, and the least and the most that it could be. It is more than chance if 0 is not between those."""
    # The means of all pairs of rounds. As many of them are above 0 as the ranks of the rounds that were won add up to.
    means = sorted((x + y) / 2 for i, x in enumerate(row) for y in row[i:])
    n = len(means)
    need = math.floor((n + limit) / 2) + 1
    if need > n: raise ValueError("too few rounds to tell anything from chance")
    return (means[(n - 1) // 2] + means[n // 2]) / 2, means[n - need], means[need - 1]

def read(path):
    """{(way, what): [(old, new) for each round]}"""
    runs = {}
    for line in open(path):
        r, which, way, to, *numbers = line.split()
        runs[int(r), which, way, to] = [float(x) for x in numbers]
    table = {}
    for r, way in dict.fromkeys((r, way) for r, _, way, _ in runs):
        # Of each run: Mbit/s, seconds of processor time for each GB, and the ping.
        out, back = ([runs[r, which, way, to] for which in ("old", "new")] for to in ("out", "in"))
        put = lambda what, f: table.setdefault((way, what), []).append(tuple(f(o, b) for o, b in zip(out, back)))
        put("Mbit/s out", lambda o, b: o[0])
        put("Mbit/s in", lambda o, b: b[0])
        put("ping under load, ms", lambda o, b: math.sqrt(o[2] * b[2]))
        put("processor s per GB", lambda o, b: (o[1] + b[1]) / 2)
    return table

def report(table):
    """The lines to print, and whether something got worse."""
    percent = lambda x: 100 * (math.exp(x) - 1)
    logs = {k: [math.log(new / old) for old, new in t] for k, t in table.items()}
    limit = critical([ranks(row) for row in logs.values()])
    lines, found = [f"{'':28}{'old':>9}{'new':>9}{'change':>9}   between"], []
    for key, row in logs.items():
        way, what = key
        change, least, most = judge(row, limit)
        old, new = (sorted(pair[i] for pair in table[key])[len(row) // 2] for i in (0, 1))
        word = ""
        if least > 0 or most < 0:
            word = "BETTER" if (change > 0) == what.startswith("Mbit") else "WORSE"
            found.append(f"{word}: {way}, {what}, {percent(change):+.1f}%")
        digits = 0 if old >= 100 else 2
        lines.append(f"{way + ', ' + what:28}{old:9.{digits}f}{new:9.{digits}f}{percent(change):+8.1f}%   {percent(least):+.1f}% and {percent(most):+.1f}%  {word}".rstrip())
    return lines + (found or ["No difference that can be seen."]), any(f.startswith("WORSE") for f in found)

if __name__ == "__main__":
    lines, worse = report(read(sys.argv[1]))
    print("\n".join(lines))
    # Not 1, which is what Python says when it breaks.
    sys.exit(3 if worse else 0)
