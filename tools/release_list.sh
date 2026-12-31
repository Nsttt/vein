#!/bin/bash
# release_list.sh VERSION DIR [all]: writes DIR/vein-release.txt, which says what version this is and has the sum of each package in DIR. The scripts that install
# Vein and `vein newer` read it: docs/RELEASING.md says how. With `all` there has to be a package for every system, as in a release.
set -euo pipefail
version=${1:?usage: release_list.sh VERSION DIR [all]} dir=${2:?usage: release_list.sh VERSION DIR [all]} list=vein-release.txt
[[ $version =~ ^[0-9]+(\.[0-9]+)*$ ]] || { echo "\"$version\" is not a version like 1.2.3" >&2; exit 2; }
case ${3:-} in "" | all) ;; *) echo "\"$3\" is not \"all\"" >&2; exit 2 ;; esac
cd "$dir"
names=("vein_${version}_amd64.deb" "vein_${version}_arm64.deb" "vein-app_${version}_all.deb" "vein-$version-linux-amd64.tar.gz" "vein-$version-linux-arm64.tar.gz" "vein-$version.pkg" "vein-$version-windows-x86_64.zip" "vein-$version.msi" "vein-$version.apk")
systems=(debian-amd64 debian-arm64 debian-app linux-amd64 linux-arm64 macos-arm64 windows-amd64 windows-msi android-arm64)
rm -f "$list"
rows=() left=$(ls -A)
for i in "${!names[@]}"; do
  f=${names[i]}
  if [ ! -f "$f" ]; then
    [ -z "${3:-}" ] || { echo "there is no $f, for ${systems[i]}" >&2; exit 1; }
    continue
  fi
  sum=$(if command -v sha256sum >/dev/null; then sha256sum "$f"; else shasum -a 256 "$f"; fi | cut -d' ' -f1)
  [[ $sum =~ ^[0-9a-f]{64}$ ]] || { echo "$f could not be read" >&2; exit 1; }
  rows+=("${systems[i]} $sum  $f")
  left=$(grep -vxF -- "$f" <<<"$left" || true)
done
# Also one of another version, since its name has that.
[ -z "$left" ] || { echo "no package of $version: $left" >&2; exit 1; }
[ ${#rows[@]} -gt 0 ] || { echo "there is no package in $dir" >&2; exit 1; }
printf '%s\n' "vein-release 2" "version $version" "released $(date -u +%Y-%m-%d)" "${rows[@]}" >"$list"
cat "$list"
