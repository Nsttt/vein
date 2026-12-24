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
# With a new version in package.lock, put its sums from SHA256SUMS.txt of the release here.
case $version-$host in
0.0.19-linux-x86_64) sum=1ed9c1a22f26a5de04901a0cd2ac4e5dc86fc74dc1151231d30cc01f88a1b9c8 ;;
0.0.19-linux-arm64) sum=248d179c4d42c238a05ab8508b5de2c9ee32782290532274e8056393e46d1e90 ;;
0.0.19-macos-arm64) sum=7cbb55dae59d7224e2d1fb1c6a204a4d360105c258f7a8a0e463637ced922128 ;;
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
