#!/bin/bash
# signed-linux.sh TAG: loads the .tar.gz for both processors of a published release into out/linux, and refuses what is not on its signed list.
# A release without a list and without a signature is taken as it is: then whoever may write to the repository decides what is in the image.
# image.yml makes the container of them.
set -euo pipefail
cd "$(dirname "$0")/../.."
tag=${1:?usage: signed-linux.sh TAG} list=vein-release.txt
v=${tag#v}
[ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = false ] || { echo "$tag is not published" >&2; exit 1; }
[ ! -e out/linux ] || { echo "out/linux is there already" >&2; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
gh release download "$tag" -D "$work" -p "vein-$v-linux-*.tar.gz" -p "$list*"
mkdir -p out/linux
if [ ! -e "$work/$list" ] && [ ! -e "$work/$list.sig" ]; then
  for arch in amd64 arm64; do mv "$work/vein-$v-linux-$arch.tar.gz" out/linux/; done
  echo "::warning::$tag is not signed: the image has its programs as they are"
  exit
fi
ssh-keygen -Y verify -f docs/release-signers -I releases@vein -n vein-release -s "$work/$list.sig" <"$work/$list" ||
  { echo "nobody we know has signed the list of $tag" >&2; exit 1; }
[ "$(sed -n 2p "$work/$list")" = "version $v" ] || { echo "the list is not that of $tag" >&2; exit 1; }
for arch in amd64 arm64; do
  file=vein-$v-linux-$arch.tar.gz
  want=$(awk -v s="linux-$arch" -v f="$file" '$1 == s && $3 == f { print $2 }' "$work/$list")
  have=$(if command -v sha256sum >/dev/null; then sha256sum "$work/$file"; else shasum -a 256 "$work/$file"; fi | cut -d' ' -f1)
  [ -n "$want" ] && [ "$have" = "$want" ] || { echo "$file is not the file that was signed" >&2; exit 1; }
  mv "$work/$file" out/linux/
done
