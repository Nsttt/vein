#!/bin/bash
# released-linux.sh TAG: loads the .tar.gz for both processors of a published release into out/linux, and refuses what the workflow release has not built from that tag:
# GitHub keeps a proof of that for each file. image.yml makes the container of them.
set -euo pipefail
cd "$(dirname "$0")/../.."
tag=${1:?usage: released-linux.sh TAG} repo=${GITHUB_REPOSITORY:-Nsttt/vein}
[ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = false ] || { echo "$tag is not published" >&2; exit 1; }
[ ! -e out/linux ] || { echo "out/linux is there already" >&2; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
for arch in amd64 arm64; do
  file=vein-${tag#v}-linux-$arch.tar.gz
  gh release download "$tag" -D "$work" -p "$file"
  gh attestation verify "$work/$file" --repo "$repo" --signer-workflow "$repo/.github/workflows/release.yml" --source-ref "refs/tags/$tag" >/dev/null || { echo "$file is not what the workflow release has built from $tag" >&2; exit 1; }
done
mkdir -p out && mv "$work" out/linux && chmod 755 out/linux && trap - EXIT
