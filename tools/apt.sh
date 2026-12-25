#!/bin/bash
# apt.sh RELEASE OUT KEY: makes a signed apt repository for Debian and Ubuntu, to put on any web server as it is.
#   RELEASE   a directory with the files of a release: the .deb files, vein-release.txt and vein-release.txt.sig
#   OUT       the new directory. It must not be there yet, so that nothing gets signed that was lying around
#   KEY       the OpenPGP key to sign with, as gpg names it. Its public half is in docs/apt-keys.asc
# Only what the signed list of the release has goes in. apt refuses the repository 90 days after this, so that nobody can keep an old one alive:
# make it again at least every two months, as docs/RELEASING.md says. It takes gpg, and on a Mac nothing else.
set -euo pipefail
[ $# = 3 ] || { echo "usage: apt.sh RELEASE OUT KEY" >&2; exit 2; }
here=$(cd "$(dirname "$0")/.." && pwd)
from=$(cd "$1" && pwd) out=$2 key=$3
signers=${SIGNERS:-$here/docs/release-signers} keys=${APT_KEYS:-$here/docs/apt-keys.asc} list=vein-release.txt
for f in "$signers" "$keys"; do [ -s "$f" ] || { echo "there is no $f: docs/RELEASING.md says how to make it" >&2; exit 1; }; done
[ ! -e "$out" ] || { echo "$out is there already" >&2; exit 1; }
sum() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
size() { wc -c <"$1" | tr -d ' '; }
# The date AT, in seconds, as apt wants it.
stamp() { local at=(-d "@$1"); if [ "$(uname -s)" = Darwin ]; then at=(-r "$1"); fi; LC_ALL=C date -u "${at[@]}" '+%a, %d %b %Y %H:%M:%S UTC'; }
# A Mac has no dpkg, but its tar reads the archive that a .deb is.
control() { if command -v dpkg-deb >/dev/null; then dpkg-deb -f "$1"; else tar -xOf "$1" control.tar.xz | tar -xOf - ./control; fi; }

# As with release.sh: when one key is lost, everybody has to have the next one already.
[ "$(gpg --batch --with-colons --show-keys "$keys" 2>/dev/null | grep -c '^pub:')" -ge 2 ] || { echo "$keys needs two keys: docs/RELEASING.md says why" >&2; exit 1; }
ssh-keygen -q -Y verify -f "$signers" -I releases@vein -n vein-release -s "$from/$list.sig" <"$from/$list" >/dev/null || { echo "nobody we know has signed $from/$list" >&2; exit 1; }
version=$(sed -n '2s/^version //p' "$from/$list")

work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
root=$work/root pool=pool/$version dist=$work/root/dists/stable
mkdir -p "$root/$pool" "$dist"
rows=$(sed -n 's/^debian-[a-z0-9]* //p' "$from/$list")
[ -n "$rows" ] || { echo "the release has no package for Debian" >&2; exit 1; }
while read -r want name; do
  cp "$from/$name" "$root/$pool/$name"
  # The copy, so that nobody changes it in between.
  [ "$(sum "$root/$pool/$name")" = "$want" ] || { echo "$name is not the file that was signed" >&2; exit 1; }
  control "$root/$pool/$name" >"$work/control"
  arch=$(sed -n 's/^Architecture: //p' "$work/control")
  [ "$(sed -n 's/^Version: //p' "$work/control")" = "$version" ] || { echo "$name has another version than the list" >&2; exit 1; }
  { cat "$work/control"; printf 'Filename: %s\nSize: %s\nSHA256: %s\n\n' "$pool/$name" "$(size "$root/$pool/$name")" "$want"; } >"$work/$arch.$name"
done <<<"$rows"

# One that fits every processor is on the list of each.
archs=$(cd "$work" && ls -- *.deb | sed 's/\..*//' | grep -vx all | sort -u | tr '\n' ' ')
for arch in $archs; do
  dir=main/binary-$arch
  mkdir -p "$dist/$dir/by-hash/SHA256"
  cat "$work/$arch".*.deb $(ls "$work"/all.*.deb 2>/dev/null) >"$dist/$dir/Packages"
  gzip -9n <"$dist/$dir/Packages" >"$dist/$dir/Packages.gz"
  # Under this name it stays right while somebody loads it and the next one is put in its place.
  for f in Packages Packages.gz; do cp "$dist/$dir/$f" "$dist/$dir/by-hash/SHA256/$(sum "$dist/$dir/$f")"; done
done
now=${SOURCE_DATE_EPOCH:-$(date +%s)}
{
  printf 'Origin: Vein\nLabel: Vein\nSuite: stable\nCodename: stable\nVersion: %s\nDate: %s\nValid-Until: %s\n' "$version" "$(stamp "$now")" "$(stamp $((now + 90 * 86400)))"
  printf 'Acquire-By-Hash: yes\nArchitectures: %s\nComponents: main\nDescription: Vein for Debian and Ubuntu\nSHA256:\n' "${archs% }"
  (cd "$dist" && for f in main/binary-*/Packages main/binary-*/Packages.gz; do echo " $(sum "$f") $(size "$f") $f"; done)
} >"$work/Release"
gpg --batch --yes --local-user "$key" --digest-algo SHA512 --clearsign --output "$dist/InRelease" "$work/Release"
# As apt will. This also notices a key that is not one of those people have.
gpg --batch --yes --dearmor --output "$work/keys.gpg" "$keys"
gpgv -q --keyring "$work/keys.gpg" "$dist/InRelease" 2>"$work/said" || { cat "$work/said" >&2; echo "$key is none of the keys in $keys" >&2; exit 1; }
cp "$work/keys.gpg" "$root/vein.pgp"
chmod -R u=rwX,go=rX "$root"
mkdir -p "$(dirname "$out")"
mv "$root" "$out"
echo "Vein $version for ${archs% }, good until $(stamp $((now + 90 * 86400)))"
