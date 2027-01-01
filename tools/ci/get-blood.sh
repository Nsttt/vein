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
0.0.30-linux-x86_64) sum=634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab ;;
0.0.30-linux-arm64) sum=db755c912a1de54152ba1cb7bebcc0cf7266356416df4f29e650df3bae96a387 ;;
0.0.30-macos-arm64) sum=302e8fa1c7cdf15822870f8c4577eb7fd1f4796f06beedba6f545f2ac55007ed ;;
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
