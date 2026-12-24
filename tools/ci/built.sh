#!/bin/bash
# built.sh FILE...: writes the sums of packages into the log of the job that made them, right where they were made. tools/release.sh signs
# only what is in there: nobody can change the log of a run, while whoever may write to the repository can change its cache and its drafts.
set -euo pipefail
for f in "$@"; do
  sum=$(if command -v sha256sum >/dev/null; then sha256sum "$f"; else shasum -a 256 "$f"; fi | cut -d' ' -f1)
  [[ $sum =~ ^[0-9a-f]{64}$ ]]
  echo "built $sum  $(basename "$f")"
done
