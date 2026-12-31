#!/bin/bash
# made-up.sh DIR URL PACKAGE...: puts releases into DIR as GitHub would have them, made of these packages, with an install.sh beside each that
# takes them from URL. `good` is as it should be. An installer has to refuse the others.
set -euo pipefail
here=$(cd "$(dirname "$0")/../.." && pwd)
to=$1 url=$2; shift 2
mkdir -p "$to"; to=$(cd "$to" && pwd)
made=$(mktemp -d); trap 'rm -rf "$made"' EXIT
version=$(for f; do basename "$f"; done | sed -nE 's/^vein[-_]([0-9]+(\.[0-9]+)*)[-_.].*/\1/p' | head -1)
list=vein-release.txt
cp "$@" "$made/"
"$here/tools/release_list.sh" "$version" "$made" >/dev/null
for name in good other bent large before unlisted; do
  new=$to/$name/latest/download all=$to/$name/download/v$version
  mkdir -p "$new" "$all"
  cp "$made/$list" "$new/"
  for f; do ln "$made/$(basename "$f")" "$all/" 2>/dev/null || cp "$f" "$all/"; done
  least=$version; [ $name != before ] || least=99.0.0
  sed -e "s|^least=.*|least=$least|" -e "s|^releases=.*|releases=$url/$name|" "$here/packaging/get/install.sh" >"$to/$name/install.sh"
done
# 200 MB of nothing, which take no room here.
for f in "$to/large/download/v$version"/*; do rm "$f"; python3 -c 'import sys; open(sys.argv[1], "wb").truncate(200_000_000)' "$f"; done
# Somebody else's package under the name of ours, or one that broke on the way.
for f in "$to/bent/download/v$version"/*; do cp "$f" "$f.new"; echo x >>"$f.new"; mv -f "$f.new" "$f"; done
sed -i.x 's/^vein-release .*/vein-release 99/' "$to/other/latest/download/$list"; rm "$to/other/latest/download/$list.x"
rm "$to/unlisted/latest/download/$list"
