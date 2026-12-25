#!/bin/bash
# Do the last release and this version work together, and does an update keep what a machine had? tools/mixed.sh [OLD [NEW]]
# Both are revisions of git. Without them it takes the newest tag before this commit, and this commit. It needs Docker, and BLOOD_LINUX as
# lab/docker.sh does. lab/cases/mixed.sh says what it tries. It ends with 3 when there is no release to compare with: then nothing was tested.
set -euo pipefail
cd "$(dirname "$0")/.."
new=${2:-HEAD}
old=${1:-$(git tag -l 'v[0-9]*' --sort=-v:refname --no-contains "$new" | sed -n 1p)}
[ -n "$old" ] || { echo "NOT TESTED: there is no release before $new yet. Name two commits to try them: tools/mixed.sh OLD NEW" >&2; exit 3; }
RUN=cases/mixed exec tools/compare.sh "$old" "$new"
