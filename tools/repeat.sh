#!/bin/bash
# Do packages come out the same when somebody else builds them?
#   tools/repeat.sh linux|macos|windows [ARCH]...    builds the commit that is checked out twice, in two directories, with a minute between, and compares
#                                                    With FIRST=DIR it builds once, and compares with the packages in DIR
#   tools/repeat.sh MINE THEIRS                      compares two packages, such as your own and that of a release
# For each package it says SAME for the same bytes, INSIDE when only what is around the files differs, or DIFFERENT, and then which files.
# It fails for DIFFERENT, and for INSIDE unless it is a .pkg: Apple's tools write the time into those, and docs/RELEASING.md says more. It needs what
# the build scripts in packaging/ need.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
sum() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
open_up() { # PACKAGE DIR
  mkdir -p "$2"
  case $1 in
  *.pkg) rmdir "$2"; pkgutil --expand-full "$1" "$2" ;;
  *.msi) msiextract -C "$2" "$1" >/dev/null ;;
  *.zip) unzip -q "$1" -d "$2" ;;
  *.tar.gz) tar -C "$2" -xzf "$1" ;;
  *.deb) if command -v dpkg-deb >/dev/null; then dpkg-deb -R "$1" "$2"; else tar -C "$2" -xf "$1"; for t in control data; do mkdir "$2/$t"; tar -C "$2/$t" -xf "$2/$t.tar.xz"; rm "$2/$t.tar.xz"; done; fi ;;
  *) echo "$1 is no package" >&2; return 2 ;;
  esac
}
compare() { # MINE THEIRS
  local name; name=$(basename "$1")
  if cmp -s "$1" "$2"; then echo "SAME       $name  $(sum "$1")"; return; fi
  rm -rf "$work/1" "$work/2"; open_up "$1" "$work/1"; open_up "$2" "$work/2"
  # Bom has the time of each file, so what counts of it is what it says beside that. Names that start with ._ stand for attributes that macOS
  # gives to files on the machine where they are made.
  if [[ $1 = *.pkg ]]; then for d in "$work/1" "$work/2"; do find "$d" -name Bom | while read -r b; do lsbom -p MUGsf "$b" | grep -v "/\._" >"$b.text"; rm "$b"; done; done; fi
  if diff -r "$work/1" "$work/2" >"$work/said" 2>&1; then echo "INSIDE     $name: the files in it are the same"; [[ $1 = *.pkg ]]
  else echo "DIFFERENT  $name"; sed "s|$work/||g; s/^/           /" "$work/said" | head -20; return 1; fi
}
case "${1:-}" in
linux | macos | windows) ;;
*) [ $# = 2 ] && [ -f "$1" ] && [ -f "$2" ] || { sed -n '2,5p' "$0" >&2; exit 2; }; compare "$1" "$2"; exit ;;
esac
[ -z "${FIRST:-}" ] || FIRST=$(cd "$FIRST" && pwd)
cd "$here"
system=$1; shift
SOURCE_DATE_EPOCH=$(git log -1 --format=%ct); export SOURCE_DATE_EPOCH
build() { # DIR
  mkdir -p "$1"; git archive HEAD | tar -xf - -C "$1"
  (cd "$1" && blood pkg fetch && packaging/$system/build.sh "${@:2}") >"$work/log" 2>&1 || { tail -20 "$work/log" >&2; echo "it does not build" >&2; exit 2; }
}
first=$work/first second=$work/another/place/second
if [ -n "${FIRST:-}" ]; then first=$FIRST; else
  began=$(date +%s)
  build "$first" "$@"
  # A zip counts in steps of two seconds, and others in minutes.
  left=$((began + 61 - $(date +%s))); [ $left -le 0 ] || sleep $left
fi
# As on the machine of somebody else.
(umask 077; TZ=Pacific/Chatham LC_ALL=C VEIN_INSIDE=/srv/another/place build "$second" "$@")
bad=0 count=0
for f in $(cd "$second/out" && find . -type f \( -name '*.deb' -o -name '*.tar.gz' -o -name '*.pkg' -o -name '*.zip' \) | sort); do
  count=$((count + 1)); one=$(find "$first" -name "$(basename "$f")" -type f | head -1)
  [ -n "$one" ] || { echo "MISSING    $(basename "$f")"; bad=1; continue; }
  compare "$one" "$second/out/$f" || bad=1
done
[ $count -gt 0 ] || { echo "no packages came out" >&2; exit 2; }
exit $bad
