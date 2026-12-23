#!/bin/bash
# Builds the Linux packages into out/linux: a .deb, one more for the app in the tray, and a .tar.gz with install.sh and the app
# for every other distribution.
#   packaging/linux/build.sh [arm64] [amd64]     both when none is named
# Needs blood and clang, and for the other processor its libc and libgcc, as lab/Dockerfile has them. Anywhere but on
# Linux it runs in the lab container, and needs BLOOD_LINUX as lab/docker.sh does.
set -euo pipefail
here=$(cd "$(dirname "$0")/../.." && pwd)
[ $# -gt 0 ] || set -- arm64 amd64
for arch in "$@"; do case $arch in arm64 | amd64) ;; *) echo "unknown processor $arch: arm64 or amd64" >&2; exit 2 ;; esac; done

if [ "$(uname -s)" != Linux ]; then
  : "${BLOOD_LINUX:?set it to the unpacked Linux release of Blood}"
  docker build -q -t vein-lab "$here/lab" >/dev/null
  mkdir -p "$here/out/linux"
  tar -C "$here" --no-xattrs --exclude=.git --exclude=.blood --exclude=out -cf - . |
    docker run --rm -i --init -v "$BLOOD_LINUX:/opt/blood:ro" vein-lab bash -c '
      mkdir -p /root/vein && tar -C /root/vein -xf - 2>/dev/null && cd /root/vein &&
      PATH=/opt/blood:$PATH packaging/linux/build.sh "$@" >&2 && tar -C out/linux -cf - .' _ "$@" |
    tar -C "$here/out/linux" -xf -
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
[ -d .blood ] || blood pkg fetch

# The units have one source, the program itself, which writes the same ones for `vein service install` and `vein console
# install`.
unit() { # FILE CONSTANT NAME LINE
  sed -n "/^priv const $2: /,/^\"\"\"\$/p" "$1" | sed '1,2{/^priv const/d;}; $d' |
    sed 's|@EXE@|/usr/bin/vein|; s|@DIR@|/var/lib/vein|; s|@NODE@|/var/lib/vein|; s|@STATE@|StateDirectory=vein\nStateDirectoryMode=0700\nReadWritePaths="-/var/lib/vein-app"|' >"$work/$3"
  grep -qxF "$4" "$work/$3" && ! grep -q '@' <(grep -v SystemCallFilter "$work/$3") ||
    { echo "$1 no longer has the unit where this script looks" >&2; exit 1; }
}
unit node/service_linux.blood LINUX_UNIT vein.service 'ExecStart="/usr/bin/vein" --dir "/var/lib/vein" up'
unit node/console_service.blood CONSOLE_UNIT vein-console.service 'LoadCredential=token:/var/lib/vein/controllertoken.secret'

for arch in "$@"; do
  case $arch in arm64) target=aarch64-unknown-linux-gnu ;; amd64) target=x86_64-unknown-linux-gnu ;; esac
  # The defaults want AVX2 or Armv8.2, which many a home server and Raspberry Pi do not have.
  BLOOD_CPU=generic blood build veind.main --target $target -o "$work/vein-$arch"
  # The newest glibc symbol it uses, for the dependency.
  glibc=$(llvm-objdump -T "$work/vein-$arch" | grep -o 'GLIBC_[0-9.]*' | sort -uV | tail -1 | cut -d_ -f2)

  root=$work/deb-$arch
  mkdir -p "$root/DEBIAN" "$root/usr/bin" "$root/usr/lib/systemd/system" "$root/usr/share/doc/vein"
  install -m 755 "$work/vein-$arch" "$root/usr/bin/vein"
  install -m 644 "$work/vein.service" "$work/vein-console.service" "$root/usr/lib/systemd/system/"
  install -m 644 README.md THIRD-PARTY.md docs/SPEC.md docs/CONSOLE.md docs/API.md "$root/usr/share/doc/vein/"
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
Installed-Size: $(du -k -s --exclude=DEBIAN "$root" | cut -f1)
Description: virtual Ethernet switch across the internet
 Vein joins machines anywhere into one encrypted Ethernet network, directly
 between them where it can. The service starts at boot and stays joined.
 .
 The console is a web page with a login for the networks that this machine
 controls. It is off until you run: vein console install
END
  dpkg-deb --root-owner-group -Zxz --build "$root" "$out/vein_${version}_$arch.deb"

  name=vein-$version-linux-$arch
  mkdir -p "$work/$name"
  install -m 755 "$work/vein-$arch" "$work/$name/vein"
  install -m 755 packaging/linux/install.sh "$work/$name/"
  install -m 644 README.md THIRD-PARTY.md docs/CONSOLE.md docs/API.md "$work/$name/"
  cp -R app/linux "$work/$name/app"
  # Not the tests, nor what the tar of a Mac puts beside a file.
  rm -f "$work/$name"/app/test* "$work/$name"/app/._*
  tar -C "$work" --owner=0 --group=0 -czf "$out/$name.tar.gz" "$name"
  echo "built $out/$name.tar.gz"
done
packaging/linux/app/build.sh
