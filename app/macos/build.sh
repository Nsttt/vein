#!/bin/bash
# Builds the app for the menu bar: app/macos/build.sh OUT.app [VERSION]
# It needs swiftc, which comes with the command line tools of Xcode. TESTING=1 builds the one that app/macos/test.sh drives,
# with a name of its own, so that it neither meets an installed one nor touches its settings.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
out=${1:?usage: app/macos/build.sh OUT.app [VERSION]}
version=${2:-$(sed -n 's/^ *version: "\(.*\)"/\1/p' "$repo/node/package.blood")}
id=vein.app
flags=(-target arm64-apple-macosx15.0 -swift-version 6 -default-isolation MainActor -O -module-name Vein)
sources=("$here"/*.swift)
if [ -n "${TESTING:-}" ]; then id=vein.app.test; flags+=(-D TESTING); sources+=("$here"/test/*.swift); fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

rm -rf "$out"
mkdir -p "$out/Contents/MacOS" "$out/Contents/Resources" "$work/Vein.iconset"
swiftc "${flags[@]}" "${sources[@]}" -o "$out/Contents/MacOS/Vein" &
app=$!
swiftc -target arm64-apple-macosx15.0 -swift-version 6 -default-isolation MainActor "$here/Icon.swift" "$here/icon/main.swift" -o "$work/icon"
"$work/icon" "$repo/web/console/page/icon.svg" "$work/Vein.iconset"
iconutil -c icns "$work/Vein.iconset" -o "$out/Contents/Resources/Vein.icns"
wait $app
install -m 644 "$repo/web/console/page/icon.svg" "$out/Contents/Resources/icon.svg"
cat >"$out/Contents/Info.plist" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleExecutable</key><string>Vein</string>
  <key>CFBundleIconFile</key><string>Vein</string>
  <key>CFBundleIdentifier</key><string>$id</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Vein</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>LSMinimumSystemVersion</key><string>15.0</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
XML
# Without a certificate it gets a signature that names nobody. Apple silicon runs nothing that is not signed at all.
if [ -n "${SIGN_APP:-}" ] && [ -z "${TESTING:-}" ]; then codesign --force --options runtime --timestamp --sign "$SIGN_APP" --identifier "$id" "$out"
else codesign --force --sign - --identifier "$id" "$out"; fi
