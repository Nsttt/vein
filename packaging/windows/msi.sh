#!/bin/bash
# msi.sh ZIP OUT.msi: makes the package for Windows that one can double-click, out of the .zip that build.sh made. It needs Docker, and no Windows.
# msi.py says what is in it.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
zip=${1:?usage: msi.sh ZIP OUT.msi} out=${2:?usage: msi.sh ZIP OUT.msi}
version=$(basename "$zip" | sed -nE 's/^vein-([0-9]+\.[0-9]+\.[0-9]+)-windows-x86_64\.zip$/\1/p')
[ -n "$version" ] || { echo "$zip is not called vein-1.2.3-windows-x86_64.zip" >&2; exit 2; }
image=$(docker build -q - <<'END'
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends wixl msitools python3 unzip && rm -rf /var/lib/apt/lists/*
END
)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cp "$zip" "$work/vein.zip"; cp "$here/msi.py" "$here/msi.ps1" "$work/"
# wixl puts some steps where Windows refuses them, and not always the same ones. So each that matters gets its place, and is looked at.
COPYFILE_DISABLE=1 tar -C "$work" --no-xattrs -cf - vein.zip msi.py msi.ps1 | docker run --rm -i "$image" sh -c '
  set -e; mkdir /w; cd /w; tar -xf -; unzip -q vein.zip; cp msi.ps1 vein/
  python3 msi.py vein "$1" >vein.wxs
  wixl -a x64 -o vein.msi vein.wxs >&2
  steps="FindShell=1010 RemoveExistingProducts=1501 Remove=1801 Put=4001"
  put() { msibuild vein.msi -q "UPDATE \`InstallExecuteSequence\` SET \`Sequence\` = $2 WHERE \`Action\` = '"'\$1'"'" >&2; }
  for s in $steps; do put ${s%=*} ${s#*=}; done
  msiinfo export vein.msi InstallExecuteSequence | tr -d "\r" >order
  for s in $steps InstallInitialize=1500 UnpublishFeatures=1800 RemoveFiles=3500 InstallFiles=4000 InstallFinalize=6600; do
    grep -q "^${s%=*}	.*	${s#*=}$" order || { echo "this step is not where it belongs: $s" >&2; exit 1; }
  done
  cat vein.msi' - "$version" >"$work/out.msi"
[ -s "$work/out.msi" ] || { echo "the .msi was not made" >&2; exit 1; }
mkdir -p "$(dirname "$out")"; cp "$work/out.msi" "$out"; echo "$out"
