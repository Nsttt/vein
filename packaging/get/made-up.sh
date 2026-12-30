#!/bin/bash
# made-up.sh DIR URL PACKAGE...: puts releases into DIR as GitHub would have them, made of these packages, with an install.sh beside each that
# takes them from URL and knows only keys that are made here and thrown away. `good` is as it should be. An installer has to refuse the others.
set -euo pipefail
here=$(cd "$(dirname "$0")/../.." && pwd)
to=$1 url=$2; shift 2
mkdir -p "$to"; to=$(cd "$to" && pwd)
keys=$(mktemp -d); trap 'rm -rf "$keys"' EXIT
for k in one two stranger; do ssh-keygen -q -t ed25519 -N '' -C x -f "$keys/$k"; done
for k in one two; do echo "releases@vein namespaces=\"vein-release\" $(cut -d' ' -f1,2 "$keys/$k.pub")"; done >"$keys/signers"
version=$(for f; do basename "$f"; done | sed -nE 's/^vein[-_]([0-9]+(\.[0-9]+)*)[-_.].*/\1/p' | head -1)
list=vein-release.txt
sign() { rm -f "$2/$list.sig"; ssh-keygen -q -Y sign -f "$keys/$1" -n vein-release "$2/$list" 2>/dev/null; } # KEY DIR
mkdir "$keys/files"; cp "$@" "$keys/files/"
SIGNERS=$keys/signers DIR=$keys/files "$here/tools/release.sh" "v$version" "$keys/one" >/dev/null
for name in good stranger changed old bent large before unsigned; do
  new=$to/$name/latest/download all=$to/$name/download/v$version
  mkdir -p "$new" "$all"
  cp "$keys/files/$list" "$keys/files/$list.sig" "$new/"
  for f; do ln "$keys/files/$(basename "$f")" "$all/" 2>/dev/null || cp "$f" "$all/"; done
  least=$version; [ $name != before ] || least=99.0.0
  sed -e "s|^least=.*|least=$least|" -e "s|^releases=.*|releases=$url/$name|" -e "/^RELEASE_SIGNERS\$/{r $keys/signers" -e 'd;}' "$here/packaging/get/install.sh" >"$to/$name/install.sh"
done
sign stranger "$to/stranger/latest/download"
# 200 MB of nothing, which take no room here.
for f in "$to/large/download/v$version"/*; do rm "$f"; python3 -c 'import sys; open(sys.argv[1], "wb").truncate(200_000_000)' "$f"; done
# Somebody else's package under the name of ours, and a list that was changed to fit it.
for name in bent changed; do for f in "$to/$name/download/v$version"/*; do cp "$f" "$f.new"; echo x >>"$f.new"; mv -f "$f.new" "$f"; done; done
sed -i.x "s/ [0-9a-f]\{64\} / $(printf 0%.0s {1..64}) /" "$to/changed/latest/download/$list"; rm "$to/changed/latest/download/$list.x"
sed -i.x 's/^signed .*/signed 2020-01-01T00:00:00Z/' "$to/old/latest/download/$list"; rm "$to/old/latest/download/$list.x"; sign one "$to/old/latest/download"
rm "$to/unsigned/latest/download/$list" "$to/unsigned/latest/download/$list.sig"
