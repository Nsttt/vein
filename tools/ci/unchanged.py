#!/usr/bin/env python3
"""unchanged.py COMMIT: which jobs of build.yml have passed before with the very files that they read in COMMIT.
unchanged.py --remove JOB: deletes what that job does not read from this checkout.

The first prints their keys in one line, with a space around each, for build.yml to leave out. What it did goes to stderr. When it cannot tell, a job runs.

GitHub knows which commit a run has tested and which of its jobs passed, so nothing is kept anywhere for this. It looks at the last runs of ci.yml and main.yml,
of any pull request, and compares the files. Only a job that ran and passed counts, not one that was left out itself.

Below is what each job does NOT read. Whatever is new in the repository counts as read until somebody writes it here. Each job deletes these files before it
starts, so that it fails when one of them is needed after all. The workflows are never here, so a run whose workflows were changed vouches for nobody else.
"""
import datetime
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

# How far back. After a week every job runs again, since the machines of GitHub change too.
DAYS, RUNS = 7, 40

# A name ending in / is a folder, *.md is every file that ends so, and ! takes one back. The last that fits counts.
WORDS = ["*.md", "LICENSE", ".gitignore", ".gitmodules", ".impeccable/", ".repos", ".release-please-manifest.json", "release-please-config.json",
         "docs/", "web/site/"]
TOOLS = ["tools/", "!tools/ci/get-blood.sh", "!tools/ci/unchanged.py"]
# lab/checks/ is in the workspace of Blood, so `blood` reads it for every program.
LABS = ["lab/", "!lab/checks/"]
PAGE = ["web/console/", "web/example/", "web/bombadil/"]
UNREAD = {
    # tools/release_list_test.sh reads what a release is made with, and tools/api_names.py the docs of the local API.
    "unit": ["*.md", "docs/", "!docs/RELEASING.md", ".impeccable/", ".repos", "web/site/", "!web/site/src/content/docs/docs/reference/api.md", "web/example/", "web/bombadil/", "app/", "!app/android/",
             "packaging/", "!packaging/macos/", "lab/cases/", "lab/vectors/"],
    "labs": WORDS + TOOLS + PAGE + ["app/", "packaging/"],
    "page": WORDS + LABS + ["!web/site/src/content/docs/docs/network/own-page.md", "web/bombadil/", "app/", "packaging/"],
    # It plays the console itself, so of the program it only wants the page.
    "bombadil": WORDS + ["lab/", "app/", "packaging/", "core/", "node/", "!node/console/page_files.blood", "tools/", "!tools/ci/unchanged.py", "package.lock"],
    "macos-tests": WORDS + LABS + TOOLS + ["!tools/test.sh", "!tools/page.sh", "web/example/", "web/bombadil/", "app/", "packaging/"],
    "ios": WORDS + LABS + TOOLS + PAGE + ["app/", "!app/phone/", "!app/android/test/library.py", "packaging/", "!packaging/aorta"],
    "android": WORDS + LABS + TOOLS + PAGE + ["app/", "!app/phone/", "app/phone/ios/", "!app/android/", "packaging/", "!packaging/aorta"],
    "windows-app": WORDS + ["app/", "!app/windows/", "packaging/", "!packaging/windows/", "core/", "node/", "!node/package.blood", "web/", "!web/console/page/icon.svg", "lab/", "tools/", "!tools/ci/unchanged.py", "package.lock"],
}


def unread(path, patterns):
    out = False
    for p in patterns:
        back, p = p.startswith("!"), p.lstrip("!")
        if path.startswith(p) if p.endswith("/") else path.endswith(p[1:]) if p.startswith("*") else path == p:
            out = not back
    return out


def files(tree, job):
    """What the job reads of a tree, as one value that can be compared."""
    return frozenset(f for f in tree if not unread(f[0], UNREAD[job]))


def passed(jobs, key, names):
    """Whether every job that build.yml makes of `key` ran and passed. `names` are the ones that it makes."""
    ended = {j["name"].split(" / ")[-1]: j["conclusion"] for j in jobs}
    return all(ended.get(n) == "success" for n in names[key])


def names_of(workflow):
    """The names of the jobs that build.yml makes of each key."""
    out = {}
    for key in UNREAD:
        block = re.search(rf"^  {key}:\n((?:    .*\n|\n|  #.*\n)+)", workflow, re.M).group(1)
        name = re.search(r"^    name: (.*)$", block, re.M).group(1)
        part = re.search(r"\$\{\{ matrix\.(\w+) \}\}", name)
        if not part:
            out[key] = [name]
            continue
        listed = re.search(rf"matrix: {{ {part[1]}: \[(.*?)\] }}", block)
        values = [v.strip() for v in listed[1].split(",")] if listed else re.findall(rf"- {{ {part[1]}: ([^,]+),", block)
        out[key] = [name.replace(part[0], v) for v in values]
    return out


def ask(path):
    r = subprocess.run(["gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/{path}"], capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise RuntimeError(f"{path}: {r.stderr.strip()[:200]}")
    return json.loads(r.stdout)


def tree_of(commit):
    t = ask(f"git/trees/{commit}?recursive=1")
    if t["truncated"]:
        raise RuntimeError(f"GitHub does not list all files of {commit}")
    return frozenset((f["path"], f["mode"], f["sha"]) for f in t["tree"] if f["type"] != "tree")


def tested(run):
    """The commit that a run has tested, or None. Runs of forks can say what they like, so they do not count."""
    if (run.get("head_repository") or {}).get("full_name") != os.environ["GITHUB_REPOSITORY"]:
        return None
    if run["event"] == "push":
        return run["head_sha"]
    m = re.search(r" ([0-9a-f]{40})$", run["display_title"])
    return m and m[1]


def look(commit, names):
    since = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    runs = [r for w, event in (("ci.yml", "pull_request"), ("main.yml", "push"))
            for r in ask(f"actions/workflows/{w}/runs?event={event}&per_page={RUNS}")["workflow_runs"]]
    # Also those that failed or are still going: a single job of them may have passed.
    runs = sorted((r for r in runs if r["created_at"] >= since and str(r["id"]) != os.environ.get("GITHUB_RUN_ID") and tested(r)),
                  key=lambda r: r["created_at"], reverse=True)[:RUNS]
    mine = tree_of(commit)
    want = {k: files(mine, k) for k in UNREAD}

    def same(run):
        try:
            theirs = tree_of(tested(run))
        except (RuntimeError, subprocess.TimeoutExpired) as e:
            print(e, file=sys.stderr)
            return []
        return [k for k in UNREAD if files(theirs, k) == want[k]]

    found = {}
    # Some at a time, since the first ones often settle it, and GitHub answers a repository only a thousand times an hour.
    with ThreadPoolExecutor(8) as pool:
        for i in range(0, len(runs), 8):
            for run, keys in zip(runs[i:], pool.map(same, runs[i:i + 8])):
                keys = [k for k in keys if k not in found]
                if keys:
                    jobs = ask(f"actions/runs/{run['id']}/jobs?per_page=100")["jobs"]
                    found.update({k: run["html_url"] for k in keys if passed(jobs, k, names)})
            if len(found) == len(UNREAD):
                break
    return found


def remove(job):
    listed = subprocess.run(["git", "ls-files", "-z"], check=True, capture_output=True, text=True).stdout
    gone = [f for f in filter(None, listed.split("\0")) if unread(f, UNREAD[job]) and os.path.isfile(f)]
    for f in gone:
        os.remove(f)
    print(f"{job} does without {len(gone)} files")


def main():
    if sys.argv[1] == "--remove":
        return remove(sys.argv[2])
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "../../.github/workflows/build.yml")) as f:
        names = names_of(f.read())
    found = look(sys.argv[1], names)
    for k in UNREAD:
        print(f"{k}: {'passed with the same files in ' + found[k] if k in found else 'runs'}", file=sys.stderr)
    print("", *found, "")


if __name__ == "__main__":
    main()
