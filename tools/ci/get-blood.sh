#!/bin/bash
# get-blood.sh DIR [HOST]: puts the Blood that package.lock names into DIR, for this machine or for HOST (linux-x86_64, linux-arm64 or
# macos-arm64). CI uses it, and so can you. An archive that is not the one we know is refused.
set -euo pipefail
here=$(cd "$(dirname "$0")/../.." && pwd)
to=${1:?usage: get-blood.sh DIR [HOST]}
case "${2:-$(uname -sm)}" in
"Darwin arm64" | macos-arm64) host=macos-arm64 ;;
"Linux x86_64" | linux-x86_64) host=linux-x86_64 ;;
"Linux aarch64" | linux-arm64) host=linux-arm64 ;;
*) echo "no Blood for ${2:-$(uname -sm)}" >&2; exit 1 ;;
esac
version=$(sed -n 's|^ *ref: "refs/tags/v\(.*\)"$|\1|p' "$here/package.lock" | sort -u)
# tools/blood_update.sh writes these, from SHA256SUMS.txt of the release.
case $version-$host in
0.0.22-linux-x86_64) sum=f2189452575967f00d754e8a9c67dc6a915f9d8e8110b65514dcf52547e20b7b ;;
0.0.22-linux-arm64) sum=2a40114ff137097ea3910351f8859762712af567d5d4387ccf92ed15071da468 ;;
0.0.22-macos-arm64) sum=c25990eff1787df0a1be04a66173f5f46c32d0c9c90766ec3b28a70d6f17d5c4 ;;
*) echo "get-blood.sh has no checksum for Blood $version on $host" >&2; exit 1 ;;
esac
[ ! -e "$to" ] || { echo "$to is there already" >&2; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
curl -sSfL --retry 3 "https://github.com/anomalyco/blood/releases/download/v$version/blood-$version-$host.tar.gz" -o "$work/blood.tar.gz"
have=$(if command -v sha256sum >/dev/null; then sha256sum "$work/blood.tar.gz"; else shasum -a 256 "$work/blood.tar.gz"; fi | cut -d' ' -f1)
[ "$have" = "$sum" ] || { echo "blood-$version-$host.tar.gz is not the file it was" >&2; exit 1; }
mkdir -p "$to"
tar -xzf "$work/blood.tar.gz" -C "$to"
[ -x "$to/blood" ] || { echo "the archive has no blood at its top" >&2; exit 1; }
