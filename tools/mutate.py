#!/usr/bin/env python3
"""Checks that the tests can fail: breaks the code one small way at a time and runs them.

    tools/mutate.py                          every mutant in tools/mutants.py
    tools/mutate.py --only E01,S03           some of them
    tools/mutate.py --check                  only whether each still finds its place in the code
    tools/mutate.py --out after.json         also save the results
    tools/mutate.py --table first.json after.json    print the table of docs/MUTATIONS.md

The nearest tests of the changed file run first, and all others only for a mutant that these miss. One that only ran out of time runs again, alone.

Each worker has its own copy of the workspace in a temporary directory, so the checkout is only read. The first copy is checked,
and the others are copies of that one, with what Blood knows about it. That is kept beside each copy and not in Blood's cache, which
never drops the store of a directory that is gone.
`blood` must be on PATH. The exit status is 0 when the only survivors are the ones marked equivalent.
"""
import argparse
import json
import os
import queue
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.dont_write_bytecode = True
from mutants import MUTANTS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CHECK_LIMIT = 180
TEST_LIMIT = 300
# A mutant that loops forever fails every test it reaches, at this many seconds each.
ONE_TEST_LIMIT = 90
TIMED_OUT = "(the run timed out)"


def store(tree):
    """Where Blood keeps what it knows about a copy. It has to be outside of that."""
    return tree.with_name(tree.name + ".store")


def run(args, cwd, limit):
    """Runs a command in its own process group, so a timeout also ends the test binaries it started.
    Returns (exit status or None on timeout, stdout, stderr)."""
    env = dict(os.environ, BLOOD_NO_VERDICT_CACHE="1", BLOOD_DB=str(store(cwd)))
    p = subprocess.Popen(args, cwd=cwd, env=env, text=True, start_new_session=True,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        out, err = p.communicate(timeout=limit)
        return p.returncode, out, err
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        out, err = p.communicate()
        return None, out, err


def copy_workspace(to):
    """Copies tracked and new files, but no build store and nothing ignored."""
    names = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "-z"], cwd=ROOT,
                           check=True, capture_output=True, text=True).stdout
    for name in filter(None, names.split("\0")):
        if (ROOT / name).is_file():
            (to / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, to / name)


# Each of these simulates hours of traffic. A mutant the other tests catch never gets here.
SLOW = {"core/sim/liveness_tests.blood", "core/sim/soak_tests.blood"}


# The groups of tests that a mutant of each directory has to pass, in order.
GROUPS = {"core": ("core", "slow"), "node": ("node",)}


def files_of(tree, group):
    """The test files of a group."""
    top = "node" if group == "node" else "core"
    files = sorted(str(p.relative_to(tree)) for p in (tree / top).rglob("*_tests.blood"))
    return [f for f in files if (f in SLOW) == (group == "slow")]


def run_tests(tree, targets):
    """Runs what these arguments of `blood test` pick. Returns (picked, failed tests with why each stopped), or (None, reason) when the run itself broke."""
    status, out, err = run(["blood", "--json", "test", *targets, "--release", "--timeout", str(ONE_TEST_LIMIT)],
                           tree, TEST_LIMIT)
    if status is None:
        return None, "timeout"
    try:
        report = json.loads(out)
    except json.JSONDecodeError:
        return None, "no report: " + (err or out)[-300:]
    if report["refused"] or report["refusals"] or report["skipped"]:
        why = json.dumps(report["refusals"] or [c for c in report["choices"] if c["observation"]["stop"] != "Complete"])
        return None, "tests refused or skipped: " + why[:600]
    failed = {c["name"]: c["observation"]["stop"] for c in report["choices"] if c["observation"]["stop"] != "Complete"}
    if len(failed) != report["failed"] or report["executed"] != report["picked"]:
        return None, "the report does not add up"
    return report["picked"], failed


def nearest_tests(tree, file):
    """The arguments that pick the tests nearest to a file: those beside it, and those that call what is in it. Only tests of the first group
    count, since a mutant has to pass no others, and the slow ones wait until these have missed it."""
    group = GROUPS[Path(file).parts[0]][0]
    status, out, err = run(["blood", "--json", "test", file, "--list"], tree, CHECK_LIMIT)
    # It ends with 2 when no test calls anything in there.
    if status not in (0, 2):
        raise RuntimeError(f"no list of the tests nearest to {file}: {(err or out)[-300:]}")
    files = set(files_of(tree, group))
    names = [c["name"] for c in json.loads(out)["choices"] if c["path"] in files]
    return len(names), [group, "--exact", *(a for name in names for a in ("-k", name))]


def try_mutant(tree, mutant, state):
    """Returns (verdict, failed test names, a note, whether only time ran out)."""
    path = tree / mutant["file"]
    original = path.read_text()
    path.write_text(original.replace(mutant["old"], mutant["new"]))
    try:
        status, out, err = run(["blood", "check"], tree, CHECK_LIMIT)
        if status != 0:
            return "did not compile", [], (out + err)[-600:], False
        # The nearest tests catch most mutants, and take a fraction of the time. Only all of them can say that one survived.
        stages = [state["nearest"][mutant["file"]]]
        stages += [(state["baseline"][g], files_of(tree, g)) for g in GROUPS[Path(mutant["file"]).parts[0]]]
        for expected, targets in stages:
            if not expected:
                continue
            picked, failed = run_tests(tree, targets)
            if picked is None or failed or picked != expected:
                break
    finally:
        path.write_text(original)
    if picked is None:
        # A hang is a caught mutant. Anything else is a fault in this script or the toolchain.
        return ("caught", [TIMED_OUT], "", True) if failed == "timeout" else ("error", [], failed, False)
    if picked != expected:
        return "error", [], f"picked {picked} tests, not {expected}", False
    return ("caught" if failed else "survived"), list(failed), "", bool(failed) and set(failed.values()) == {"Timeout"}


def problems(mutants):
    """A mutant must change exactly one place, or the table would describe something else."""
    seen = set()
    for m in mutants:
        if m["id"] in seen:
            yield f"{m['id']}: used twice"
        seen.add(m["id"])
        count = (ROOT / m["file"]).read_text().count(m["old"])
        if count != 1:
            yield f"{m['id']}: its text occurs {count} times in {m['file']}"
        if m["old"] == m["new"]:
            yield f"{m['id']}: changes nothing"


def prepare(tree):
    """Makes a copy of the workspace that is checked."""
    tree.mkdir()
    copy_workspace(tree)
    status, out, err = run(["blood", "pkg", "fetch"], tree, CHECK_LIMIT)
    if status == 0:
        status, out, err = run(["blood", "check"], tree, CHECK_LIMIT)
    if status != 0:
        sys.exit("the unchanged workspace does not check: " + (out + err)[-600:])
    # The first test in a new store makes a lock file. When several start at once, one may look for it too early and give up. So one small one goes first.
    run(["blood", "test", "core/types_tests.blood", "--release"], tree, TEST_LIMIT)


def clone(tree, to):
    """Copies a prepared tree. The copies share their blocks on disk where the file system can do that."""
    for old, new in ((tree, to), (store(tree), store(to))):
        subprocess.run(["cp", "-cRp" if sys.platform == "darwin" else "-Rp", old, new], check=True)


def run_baseline(tree, groups):
    """Runs groups of tests on the unchanged code. Returns how many tests each has."""
    ran = {group: run_tests(tree, files_of(tree, group)) for group in groups}
    for picked, failed in ran.values():
        if not picked or failed:
            raise RuntimeError(f"the unchanged workspace fails its tests: {failed}")
    return {group: picked for group, (picked, _) in ran.items()}


def say(m, verdict, failed, note, took):
    by = ", the run timed out" if failed == [TIMED_OUT] else f", {len(failed)} failed" if failed else ""
    print(f"{m['id']} {verdict:15} {took:5.1f}s  {m['what']}{by}", flush=True)
    if note:
        print("    " + note.replace("\n", "\n    "), flush=True)


def worker(tree, first, jobs, results, lock, state):
    """Tries mutants until none is left. The copies are the same, so only the first worker runs the unchanged code."""
    try:
        if first:
            state["baseline"] = run_baseline(tree, state["groups"])
            state["nearest"] = {file: nearest_tests(tree, file) for file in state["nearest"]}
            state["ready"].set()
        state["ready"].wait()
        while not state["fault"]:
            m = jobs.get_nowait()
            start = time.monotonic()
            verdict, failed, note, only_time = try_mutant(tree, m, state)
            with lock:
                if only_time:
                    # A busy machine does that too, and then it says nothing about the tests.
                    state["again"].append(m)
                    print(f"{m['id']} ran out of time, and gets another run alone", flush=True)
                    continue
                results[m["id"]] = {"verdict": verdict, "failed": failed, "note": note}
                say(m, verdict, failed, note, time.monotonic() - start)
    except queue.Empty:
        pass
    except Exception as e:
        state["fault"] = state["fault"] or str(e)
    finally:
        # Also after a fault, or the others would wait forever.
        state["ready"].set()


def print_table(first, last):
    """`first` is the run against the old tests, `last` the run against the new ones."""
    print("| id | file | mutant | first run | now | caught by |")
    print("|---|---|---|---|---|---|")
    for m in MUTANTS:
        old = first["results"].get(m["id"], {}).get("verdict", "-")
        new = last["results"][m["id"]]
        by = m.get("equivalent", "")
        if new["failed"]:
            names = [n.removeprefix("vein.").removeprefix("veind.") for n in new["failed"]]
            by = names[0] + (f" (+{len(names) - 1})" if len(names) > 1 else "")
        print(f"| {m['id']} | {Path(m['file']).name} | {m['what']} | {old} | {new['verdict']} | {by} |")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--jobs", type=int, default=4, choices=range(1, 5), help="scratch copies, at most 4")
    parser.add_argument("--only", help="ids, separated by commas")
    parser.add_argument("--out", type=Path, help="save the results as JSON")
    parser.add_argument("--table", nargs=2, type=Path, metavar=("FIRST", "LAST"))
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.table:
        print_table(*(json.loads(p.read_text()) for p in args.table))
        return 0
    chosen = MUTANTS
    if args.only:
        ids = set(args.only.split(","))
        unknown = ids - {m["id"] for m in MUTANTS}
        if unknown:
            sys.exit(f"no such mutant: {', '.join(sorted(unknown))}")
        chosen = [m for m in MUTANTS if m["id"] in ids]
    if args.list:
        for m in chosen:
            print(m["id"], m["file"], m["what"])
        return 0
    bad = list(problems(MUTANTS))
    if bad:
        sys.exit("\n".join(bad))
    if args.check:
        return 0

    jobs = queue.Queue()
    for m in chosen:
        jobs.put(m)
    # Only the tests that these mutants will meet.
    groups = sorted({g for m in chosen for g in GROUPS[Path(m["file"]).parts[0]]})
    results, lock = {}, threading.Lock()
    state = {"fault": None, "groups": groups, "baseline": {}, "nearest": sorted({m["file"] for m in chosen}), "again": [], "ready": threading.Event()}
    with tempfile.TemporaryDirectory(prefix="vein-mutate-") as top:
        threads = []
        trees = [Path(top).resolve() / str(i) for i in range(min(args.jobs, len(chosen)))]
        prepare(trees[0])
        for tree in trees[1:]:
            clone(trees[0], tree)
        for i, tree in enumerate(trees):
            threads.append(threading.Thread(target=worker, args=(tree, i == 0, jobs, results, lock, state)))
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        # Now none of the others is running. What takes too long once more is a mutant that hangs, and that is caught.
        for m in [] if state["fault"] else state["again"]:
            start = time.monotonic()
            verdict, failed, note, _ = try_mutant(trees[0], m, state)
            results[m["id"]] = {"verdict": verdict, "failed": failed, "note": note}
            say(m, verdict, failed, note, time.monotonic() - start)
    if state["fault"]:
        sys.exit(state["fault"])
    tests = sum(state["baseline"].values())
    if args.out:
        args.out.write_text(json.dumps({"tests": tests, "results": results}, indent=1, sort_keys=True))

    count = {}
    for r in results.values():
        count[r["verdict"]] = count.get(r["verdict"], 0) + 1
    print(f"\n{len(results)} mutants against {tests} tests: "
          + ", ".join(f"{n} {v}" for v, n in sorted(count.items())))
    equivalent = {m["id"] for m in MUTANTS if m.get("equivalent")}
    left = [i for i, r in results.items() if r["verdict"] != "caught" and i not in equivalent]
    # An equivalent mutant that is caught means its explanation is wrong.
    wrong = [i for i, r in results.items() if r["verdict"] == "caught" and i in equivalent]
    if left:
        print("not caught:", ", ".join(sorted(left)))
    if wrong:
        print("marked equivalent but caught:", ", ".join(sorted(wrong)))
    return 1 if left or wrong else 0


if __name__ == "__main__":
    sys.exit(main())
