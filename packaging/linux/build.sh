#!/bin/bash
# Builds the Linux packages into out/linux: a .deb, one more for the app in the tray, and a .tar.gz with install.sh and the app
# for every other distribution.
#   packaging/linux/build.sh [arm64] [amd64]     both when none is named
# Needs blood and clang, and for the other processor its libc and libgcc, as lab/Dockerfile has them. Anywhere but on
# Linux it runs in the lab container, and needs BLOOD_LINUX as lab/docker.sh does. On Linux, BLOOD_LINUX asks for that container
# too.
set -euo pipefail
here=$(cd "$(dirname "$0")/../.." && pwd)
[ $# -gt 0 ] || set -- arm64 amd64
for arch in "$@"; do case $arch in arm64 | amd64) ;; *) echo "unknown processor $arch: arm64 or amd64" >&2; exit 2 ;; esac; done

if [ "$(uname -s)" != Linux ] || [ -n "${BLOOD_LINUX:-}" ]; then
  : "${BLOOD_LINUX:?set it to the unpacked Linux release of Blood}"
  docker build -q -t vein-lab "$here/lab" >/dev/null
  mkdir -p "$here/out/linux"
  # VEIN_INSIDE is the directory in the container, for tools/repeat.sh.
  tar -C "$here" --no-xattrs --exclude=.git --exclude=.blood --exclude=.repos --exclude=out -cf - . |
    docker run --rm -i --init -e AT="${VEIN_INSIDE:-/root/vein}" -e SOURCE_DATE_EPOCH="$("$here/packaging/when.sh")" -v "$BLOOD_LINUX:/opt/blood:ro" vein-lab bash -c '
      mkdir -p "$AT" && tar -C "$AT" -xf - 2>/dev/null && cd "$AT" &&
      PATH=/opt/blood:$PATH packaging/linux/build.sh "$@" >&2 && tar -C out/linux -cf - .' _ "$@" |
    # A Mac's tar stops before the end, and docker would call that a broken pipe.
    { tar -C "$here/out/linux" -xf - && cat >/dev/null; }
  ls -l "$here/out/linux"
  exit
fi

cd "$here"
version=$(sed -n 's/^ *version: "\(.*\)"$/\1/p' node/package.blood)
[ -n "$version" ] || { echo "no version in node/package.blood" >&2; exit 1; }
out=$here/out/linux
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$out"
# Whoever builds this commit again gets the same bytes: docs/RELEASING.md. dpkg-deb takes the time from here, and with more threads xz packs
# in another way.
SOURCE_DATE_EPOCH=$(packaging/when.sh); export SOURCE_DATE_EPOCH DPKG_DEB_THREADS_MAX=1
umask 022
blood pkg fetch

# The unit has one source, the program itself, which writes the same one for `vein service install`.
unit() { # FILE CONSTANT NAME LINE
  sed -n "/^priv const $2: /,/^\"\"\"\$/p" "$1" | sed '1,2{/^priv const/d;}; $d' |
    sed 's|@EXE@|/usr/bin/vein|; s|@DIR@|/var/lib/vein|; s|@STATE@|StateDirectory=vein\nStateDirectoryMode=0700\nReadWritePaths="-/var/lib/vein-app"|' >"$work/$3"
  grep -qxF "$4" "$work/$3" && ! grep -q '@' <(grep -v SystemCallFilter "$work/$3") ||
    { echo "$1 no longer has the unit where this script looks" >&2; exit 1; }
}
unit node/service_linux.blood LINUX_UNIT vein.service 'ExecStart="/usr/bin/vein" --dir "/var/lib/vein" up'

for arch in "$@"; do
  case $arch in arm64) target=aarch64-unknown-linux-gnu ;; amd64) target=x86_64-unknown-linux-gnu ;; esac
  # The defaults want AVX2 or Armv8.2, which many a home server and Raspberry Pi do not have.
  BLOOD_CPU=generic blood build veind.main --target $target -o "$work/vein-$arch"
  # The newest glibc symbol it uses, for the dependency.
  glibc=$(llvm-objdump -T "$work/vein-$arch" | grep -o 'GLIBC_[0-9.]*' | sort -uV | tail -1 | cut -d_ -f2)

  root=$work/deb-$arch
  mkdir -p "$root/DEBIAN" "$root/usr/bin" "$root/usr/lib/systemd/system" "$root/usr/share/doc/vein"
  install -m 755 "$work/vein-$arch" "$root/usr/bin/vein"
  install -m 644 "$work/vein.service" "$root/usr/lib/systemd/system/"
  install -m 644 README.md THIRD-PARTY.md docs/SPEC.md docs/APP.md docs/CONSOLE.md docs/API.md "$root/usr/share/doc/vein/"
  # Where Debian looks for the license.
  install -m 644 LICENSE "$root/usr/share/doc/vein/copyright"
  install -m 755 packaging/linux/deb/{postinst,prerm,postrm} "$root/DEBIAN/"
  chmod -R u=rwX,go=rX "$root"
  cat >"$root/DEBIAN/control" <<END
Package: vein
Version: $version
Architecture: $arch
Maintainer: The Vein authors <vein@localhost>
Section: net
Priority: optional
Depends: libc6 (>= $glibc), iproute2, init-system-helpers
Suggests: systemd-resolved
Installed-Size: $(find "$root" -path "$root/DEBIAN" -prune -o -type f -printf '%s\n' | awk '{ n += int(($1 + 1023) / 1024) } END { print n }')
Description: virtual Ethernet switch across the internet
 Vein joins machines anywhere into one encrypted Ethernet network, directly
 between them where it can. The service starts at boot and stays joined.
 .
 Networks are managed from a page in a container: see CONSOLE.md.
END
  dpkg-deb --root-owner-group -Zxz --build "$root" "$out/vein_${version}_$arch.deb"

  name=vein-$version-linux-$arch
  mkdir -p "$work/$name"
  install -m 755 "$work/vein-$arch" "$work/$name/vein"
  install -m 755 packaging/linux/install.sh "$work/$name/"
  install -m 644 README.md LICENSE THIRD-PARTY.md docs/APP.md docs/CONSOLE.md docs/API.md "$work/$name/"
  cp -R app/linux "$work/$name/app"
  # Not the tests, nor what the tar of a Mac puts beside a file.
  rm -f "$work/$name"/app/test*
  find "$work/$name" -name '._*' -delete
  tar -C "$work" --sort=name --mtime="@$SOURCE_DATE_EPOCH" --mode=u=rwX,go=rX --owner=0 --group=0 --numeric-owner -cf - "$name" | gzip -9n >"$out/$name.tar.gz"
  echo "built $out/$name.tar.gz"
done
packaging/linux/app/build.sh
