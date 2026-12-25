#!/bin/bash
# already-passed.sh COMMIT: whether ci.yml has passed for exactly the files of COMMIT, which was just pushed to main. Prints the run and
# ends with 0 if so. Anything else, also a doubt or an error, ends with another number.
#
# For a pull request GitHub makes a commit that merges it, and tests that. ci.yml puts this commit at the end of the name of its run. It asks
# GitHub for everything, so that it needs neither the history nor a login for git.
set -euo pipefail
[ $# = 1 ] || { echo "usage: already-passed.sh COMMIT" >&2; exit 2; }
repo=${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}
tree_of() { gh api "repos/$repo/git/commits/$1" --jq .tree.sha; }
tree=$(tree_of "$1")
[[ $tree =~ ^[0-9a-f]{40}$ ]]
# The pull requests that brought the commit, and their runs.
heads=$(gh api "repos/$repo/commits/$1/pulls" --jq '.[].head.sha')
for head in $heads; do
  runs=$(gh api "repos/$repo/actions/workflows/ci.yml/runs?head_sha=$head&event=pull_request&status=success" \
    --jq '.workflow_runs[] | select(.conclusion == "success") | (.display_title | capture(" (?<sha>[0-9a-f]{40})$").sha) + " " + .html_url')
  while read -r tested url; do
    [ -n "$tested" ] && [ "$(tree_of "$tested")" = "$tree" ] || continue
    echo "$url"
    exit 0
  done <<<"$runs"
done
exit 1
