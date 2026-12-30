#!/bin/bash
# already-passed.sh COMMIT: whether ci.yml has passed for exactly the files of COMMIT, which was just pushed to main. Prints the run and
# ends with 0 if so. Anything else, also a doubt or an error, ends with another number. While such a run is still going, this waits for
# its end, for at most 45 minutes or WAIT seconds. A run counts only if it has built something: for some changes ci.yml leaves that out, and passes.
#
# For a pull request GitHub makes a commit that merges it, and tests that. ci.yml puts this commit at the end of the name of its run. It asks
# GitHub for everything, so that it needs neither the history nor a login for git.
set -euo pipefail
[ $# = 1 ] || { echo "usage: already-passed.sh COMMIT" >&2; exit 2; }
repo=${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}
tree_of() { gh api "repos/$repo/git/commits/$1" --jq .tree.sha; }
built() { [ "$(gh api "repos/$repo/actions/runs/${1##*/}/jobs?per_page=100" --jq 'any(.jobs[]; (.name | startswith("build / ")) and .conclusion == "success")')" = true ]; }
tree=$(tree_of "$1")
[[ $tree =~ ^[0-9a-f]{40}$ ]]
# The pull requests that brought the commit, and their runs.
heads=$(gh api "repos/$repo/commits/$1/pulls" --jq '.[].head.sha')
while :; do
  going=
  for head in $heads; do
    runs=$(gh api "repos/$repo/actions/workflows/ci.yml/runs?head_sha=$head&event=pull_request" \
      --jq '.workflow_runs[] | (.conclusion // "going") + " " + (.display_title | capture(" (?<sha>[0-9a-f]{40})$").sha) + " " + .html_url')
    while read -r word tested url; do
      case $word in success | going) ;; *) continue ;; esac
      [ "$(tree_of "$tested")" = "$tree" ] || continue
      if [ "$word" = going ]; then going=$url; elif built "$url"; then echo "$url"; exit 0; fi
    done <<<"$runs"
  done
  # None is left that could still pass, or it takes too long.
  [ -n "$going" ] && [ $SECONDS -lt "${WAIT:-2700}" ] || exit 1
  echo "waiting for $going" >&2
  sleep 30
done
