#!/bin/bash
# built_from.sh TAG FILE...: asks GitHub whether the workflow release has built each file from that tag, and fails for any other file. docs/RELEASING.md says what that is
# worth. It needs gh, logged in.
set -euo pipefail
tag=${1:?usage: built_from.sh TAG FILE...} repo=${GITHUB_REPOSITORY:-Nsttt/vein}; shift
[ $# -gt 0 ] || { echo "usage: built_from.sh TAG FILE..." >&2; exit 2; }
for f; do
  said=$(gh attestation verify "$f" --repo "$repo" --signer-workflow "$repo/.github/workflows/release.yml" --source-ref "refs/tags/$tag" 2>&1) ||
    { echo "$(basename "$f") is not what the workflow release has built from $tag: $said" >&2; exit 1; }
done
