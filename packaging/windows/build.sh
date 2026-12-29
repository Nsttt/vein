#!/bin/bash
# build.sh [OUT.zip]: makes the Windows package on a Mac or a Linux machine. build.sh --program OUT.exe makes only the program.
#   WINDOWS_SDK  the directory `xwin splat` made, with crt/ and sdk/ in it
#   BLOOD_LINUX  as lab/docker.sh takes it: the lab container links the program, so that every machine makes the same one
# Without BLOOD_LINUX, `blood` must be on the PATH, and lld-link too unless rustup has one.
# With VEIN_EXE the package gets that program and does not build it. The same with VEIN_APP_EXE for the app in the tray, which
# otherwise takes Docker and Python: see app/windows/build.sh.
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
# A fresh Windows has no VCRUNTIME140.dll. Under this name the linker takes the static one, and the program needs only what every Windows 10 has.
program() { # OUT.exe
  command -v lld-link >/dev/null || PATH=$(dirname "$(ls ~/.rustup/toolchains/*/lib/rustlib/*/bin/gcc-ld/lld-link 2>/dev/null | head -1)"):$PATH
  mkdir "$work/lib"; cp "$WINDOWS_SDK/crt/lib/x86_64/libvcruntime.lib" "$work/lib/vcruntime.lib"
  export LIB="$work/lib;$WINDOWS_SDK/crt/lib/x86_64;$WINDOWS_SDK/sdk/lib/um/x86_64;$WINDOWS_SDK/sdk/lib/ucrt/x86_64"
  (cd "$root" && blood build veind.main --target x86_64-pc-windows-msvc -o "$1")
}
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
if [ "$1" = --program ]; then program "${2:?say where to put it}"; exit; fi
version=$(sed -n 's/^ *version: "\(.*\)"/\1/p' "$root/node/package.blood")
out=${1:-$root/out/windows/vein-$version-windows-x86_64.zip}
case $out in /*) ;; *) out=$PWD/$out ;; esac
pack=$work/vein; mkdir -p "$pack/driver" "$(dirname "$out")"

if [ -n "$VEIN_EXE" ]; then cp "$VEIN_EXE" "$pack/vein.exe"; else
  : "${WINDOWS_SDK:?set it to the directory that xwin splat made}"
  if [ -z "${BLOOD_LINUX:-}" ]; then program "$pack/vein.exe"; else
    docker build -q -t vein-lab "$root/lab" >/dev/null
    # COPYFILE_DISABLE, or a Mac's tar packs a ._NAME beside each file with an attribute, also with --no-xattrs.
    COPYFILE_DISABLE=1 tar -C "$root" --no-xattrs --exclude=.git --exclude=.blood --exclude=.repos --exclude=node_modules --exclude=out -cf - . |
      docker run --rm -i --init -e AT="${VEIN_INSIDE:-/root/vein}" -e WINDOWS_SDK=/sdk -v "$BLOOD_LINUX:/opt/blood:ro" -v "$WINDOWS_SDK:/sdk:ro" vein-lab bash -c '
        mkdir -p "$AT" && tar -C "$AT" -xf - 2>/dev/null && cd "$AT" && PATH=/opt/blood:$PATH &&
        { blood pkg fetch && packaging/windows/build.sh --program /tmp/vein.exe; } >&2 && cat /tmp/vein.exe' >"$pack/vein.exe"
    [ -s "$pack/vein.exe" ] || { echo "the program for Windows was not made" >&2; exit 1; }
  fi
fi

if [ -n "$VEIN_APP_EXE" ]; then cp "$VEIN_APP_EXE" "$pack/vein-app.exe"; else "$root/app/windows/build.sh" "$pack"; fi

# The driver as OpenVPN released it, signed by Microsoft, and its source, which its license wants to go with it.
tap=https://github.com/OpenVPN/tap-windows6
fetch() { # URL SHA256 FILE
  curl -sSfL "$1" -o "$3"
  echo "$2  $3" | shasum -a 256 -c - >/dev/null || { echo "$1 is not the file it was" >&2; exit 1; }
}
fetch $tap/releases/download/9.27.0/dist.win10.zip 36e2609b7ceefedcb978ce5c48caf9e0e5af83423717c4e2e3c1d7ebca8f62a5 "$work/driver.zip"
fetch $tap/archive/refs/tags/9.27.0.tar.gz 5e807ab86740b654a2a63866b8749f582f16258d8e4dbcb6813be488ec59dde3 "$pack/driver/tap-windows6-9.27.0-source.tar.gz"
unzip -q -j "$work/driver.zip" 'dist.win10/amd64/OemVista.inf' 'dist.win10/amd64/tap0901.*' -d "$pack/driver"
tar -xzf "$pack/driver/tap-windows6-9.27.0-source.tar.gz" -C "$pack/driver" --strip-components 1 tap-windows6-9.27.0/COPYING tap-windows6-9.27.0/COPYRIGHT.GPL

cp "$here/install.ps1" "$here/uninstall.ps1" "$here/README.txt" "$pack/"
# The common hearts, for a machine that has never run Vein.
if [ -e "$root/packaging/aorta" ]; then cp "$root/packaging/aorta" "$pack/"; fi
mkdir "$pack/doc"; cp "$root/LICENSE" "$pack/doc/LICENSE.txt"; "$root/packaging/linux/docs.sh" "$pack/doc"
# The same bytes from the same commit: one time and one order for all, and a zip has times without a zone.
chmod -R u=rwX,go=rX "$pack"; "$root/packaging/when.sh" "$pack"
rm -f "$out"; (cd "$work" && find vein | LC_ALL=C sort | TZ=UTC zip -q -X -@ "$out")
echo "$out"
