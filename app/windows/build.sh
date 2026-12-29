#!/bin/bash
# build.sh DIR [--tests]: makes DIR/vein-app.exe on a Mac or a Linux machine, with Docker and Python. It takes a few seconds, and the
# first time it loads about 300 MB.
# It is C# for the .NET Framework 4, which every Windows 10 and 11 has, so users install nothing. C# 7.3 is the newest that Microsoft
# supports for it. The compiler and the descriptions of the framework are Microsoft's, pinned below.
#   --tests   also the programs of test.sh: a stand-in for vein.exe, what uses the app, and the checks that need no window
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
to=${1:?say where to put it: build.sh DIR}; mkdir -p "$to"; to=$(cd "$to" && pwd)
# test.sh takes the same image, for its PowerShell.
sdk=mcr.microsoft.com/dotnet/sdk:10.0@sha256:75e4e163eab3277548a21815b44d3ac4aef3ecfd86150ab7543ba9074555dc2e
refs=microsoft.netframework.referenceassemblies.net48 refs_version=1.0.3
refs_sum=8a7e348538e7eb91351696911689f49e3d4f63f8bab517432bbe159b8b1104a2
version=$(sed -n 's/^ *version: "\(.*\)"/\1/p' "$root/node/package.blood")
[[ $version =~ ^[0-9]+(\.[0-9]+)*$ ]] || { echo "\"$version\" is not a version like 1.2.3" >&2; exit 2; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT

cache=${VEIN_APP_CACHE:-${TMPDIR:-/tmp}/vein-app-cache}; mkdir -p "$cache"
sum() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
have=$cache/$refs.zip
if [ ! -f "$have" ] || [ "$(sum "$have")" != $refs_sum ]; then
  curl -sSfL "https://api.nuget.org/v3-flatcontainer/$refs/$refs_version/$refs.$refs_version.nupkg" -o "$have.$$"; mv "$have.$$" "$have"
  [ "$(sum "$have")" = $refs_sum ] || { echo "$refs is not the file it was" >&2; exit 1; }
fi
# Only what the app uses.
mkdir -p "$work/ref" "$work/src"
unzip -q -j "$have" $(for n in mscorlib System System.Core System.Drawing System.Windows.Forms System.Runtime.Serialization System.Xml; do echo "build/.NETFramework/v4.8/$n.dll"; done) -d "$work/ref"

python3 "$here/icon.py" "$work/src"
cp "$here"/*.cs "$here/app.manifest" "$work/src/"
printf '[assembly: System.Reflection.AssemblyVersion("%s")]\n[assembly: System.Reflection.AssemblyInformationalVersion("%s")]\n' "$version" "$version" >"$work/src/Version.cs"
[ "${2:-}" != --tests ] || cp -R "$here/test" "$work/src/test"

# 649: nobody seems to fill the fields that JSON fills.
# COPYFILE_DISABLE, or a Mac's tar packs a ._NAME beside each file with an attribute, also with --no-xattrs.
COPYFILE_DISABLE=1 tar -C "$work" --no-xattrs -cf - ref src | docker run --rm -i "$sdk" bash -c '
  set -e; mkdir /w /out; cd /w; tar -xf -; cd src
  csc() { dotnet /usr/share/dotnet/sdk/*/Roslyn/bincore/csc.dll -nologo -noconfig -nostdlib -deterministic -optimize -debug- -warnaserror -nowarn:649 -langversion:7.3 \
    -platform:x64 -utf8output -pathmap:/w/src=. $(printf -- "-r:%s " /w/ref/*.dll) "$@" >&2; }
  pictures="-resource:on.ico,on.ico -resource:wait.ico,wait.ico -resource:off.ico,off.ico"
  csc -target:winexe -win32manifest:app.manifest -win32icon:app.ico $pictures -main:Program -out:/out/vein-app.exe *.cs
  if [ -d test ]; then
    csc -target:exe -out:/out/vein.exe test/StandIn.cs
    csc -target:winexe -out:/out/drive.exe test/Drive.cs
    csc -target:exe -main:Checks -out:/out/checks.exe test/Checks.cs Node.cs Words.cs
  fi
  tar -C /out -cf - .' >"$work/out.tar"
tar -C "$to" -xf "$work/out.tar"
