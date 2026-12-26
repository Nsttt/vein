#!/bin/bash
# Makes an installer package for macOS 15 or later on Apple silicon: packaging/macos/build.sh [VERSION]
# The result is out/vein-VERSION.pkg. As it is, it is not signed, so the Finder refuses it: install it with
#   sudo installer -pkg out/vein-VERSION.pkg -target /
# VEIN names a program that is built already. Without it, this builds one. The app is built here in any case, with swiftc.
# For others to install it with a double click, Apple has to know who made it. That takes three things, and all of them or none:
#   SIGN_APP="Developer ID Application: ..."    signs the programs
#   SIGN_PKG="Developer ID Installer: ..."      signs the package
#   NOTARY=PROFILE                              has Apple check it. `xcrun notarytool store-credentials PROFILE` makes one
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
version=${1:-$(sed -n 's/^ *version: "\(.*\)"/\1/p' "$repo/node/package.blood")}
[[ $version =~ ^[0-9]+(\.[0-9]+)*$ ]] || { echo "\"$version\" is not a version like 1.2.3" >&2; exit 2; }
given=$(printf '%s\n' "${SIGN_APP:-}" "${SIGN_PKG:-}" "${NOTARY:-}" | grep -c . || true)
[ "$given" = 0 ] || [ "$given" = 3 ] || { echo "SIGN_APP, SIGN_PKG and NOTARY go together" >&2; exit 2; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Whatever whoever builds this has set, people have to be able to open the app.
umask 022

# Not in /usr/local/bin, which often belongs to a user who has Homebrew: whoever may write there could replace a program
# that runs as root. The postinstall script puts links there.
place=$work/root/Library/Vein
mkdir -p "$place" "$repo/out"
if [ -n "${VEIN:-}" ]; then cp "$VEIN" "$place/vein"
else (cd "$repo" && blood build veind.main -o "$place/vein"); fi
[ -z "${SIGN_APP:-}" ] || codesign --force --options runtime --timestamp --sign "$SIGN_APP" --identifier vein "$place/vein"
cp "$here/uninstall.sh" "$place/vein-uninstall"
chmod 755 "$place" "$place/"*
mkdir "$place/doc"
install -m 644 "$repo/LICENSE" "$repo/THIRD-PARTY.md" "$repo/docs/CONSOLE.md" "$repo/docs/API.md" "$repo/docs/APP.md" "$place/doc/"
# The common hearts, for a machine that has never run Vein.
if [ -e "$repo/packaging/aorta" ]; then install -m 644 "$repo/packaging/aorta" "$place/"; fi
mkdir "$work/root/Library/LaunchAgents"
install -m 644 "$here/vein.app.plist" "$work/root/Library/LaunchAgents/"
chmod 755 "$work/root" "$work/root/Library" "$work/root/Library/LaunchAgents"

# The app is a package of its own, whose root is the app itself. So nothing in it says who owns Applications, where administrators
# may write, and Installer sees no bundle that it would put where it finds another copy, or skip since that is newer.
"$repo/app/macos/build.sh" "$work/Vein.app" "$version"
# One time for all files, so that the same commit gives the same ones. What Apple's tools put around them has the time of the build all the same.
"$repo/packaging/when.sh" "$work/Vein.app"; "$repo/packaging/when.sh" "$work/root"
pkgbuild --quiet --root "$work/Vein.app" --scripts "$here/app-scripts" --identifier vein.app.pkg --version "$version" \
  --ownership recommended --install-location /Applications/Vein.app "$work/vein.app.pkg"
pkgbuild --quiet --root "$work/root" --scripts "$here/scripts" --identifier vein.pkg --version "$version" \
  --ownership recommended --install-location / "$work/vein.pkg"
cat >"$work/distribution.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<installer-gui-script minSpecVersion="2">
  <title>Vein</title>
  <options customize="never" require-scripts="false" hostArchitectures="arm64"/>
  <domains enable_anywhere="false" enable_currentUserHome="false" enable_localSystem="true"/>
  <allowed-os-versions><os-version min="15.0"/></allowed-os-versions>
  <choices-outline><line choice="vein"/></choices-outline>
  <choice id="vein" title="Vein"><pkg-ref id="vein.app.pkg"/><pkg-ref id="vein.pkg"/></choice>
  <!-- In this order, since the script after the second one opens the app. -->
  <pkg-ref id="vein.app.pkg" version="$version">vein.app.pkg</pkg-ref>
  <pkg-ref id="vein.pkg" version="$version">vein.pkg</pkg-ref>
</installer-gui-script>
XML
sign=(); [ -z "${SIGN_PKG:-}" ] || sign=(--sign "$SIGN_PKG" --timestamp)
productbuild --quiet ${sign[@]+"${sign[@]}"} --distribution "$work/distribution.xml" --package-path "$work" "$repo/out/vein-$version.pkg"
if [ -n "${NOTARY:-}" ]; then
  xcrun notarytool submit "$repo/out/vein-$version.pkg" --keychain-profile "$NOTARY" --wait >&2
  # The ticket goes into the package, so that a Mac without internet takes it too. This fails if Apple said no.
  xcrun stapler staple "$repo/out/vein-$version.pkg" >&2
  spctl --assess --type install "$repo/out/vein-$version.pkg"
fi
echo "out/vein-$version.pkg"
