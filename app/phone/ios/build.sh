#!/bin/bash
# Builds the app for iOS: app/phone/ios/build.sh [simulator|device]
# It needs a Mac with Xcode, blood, node, pnpm and CocoaPods. Without a word it builds for the simulator. There the node runs in the app and no VPN is
# made, because the simulator has none.
# `device` builds the app and its tunnel for a phone, but does not sign them. So that shows only that they build: a phone takes nothing unsigned.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
[ -n "${DEVELOPER_DIR:-}" ] || xcrun --sdk iphoneos --show-sdk-path >/dev/null 2>&1 || export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
case ${1:-simulator} in
  simulator) sdk=iphonesimulator triple=arm64-apple-ios17.4-simulator to='generic/platform=iOS Simulator' sign=(CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES) ;;
  device) sdk=iphoneos triple=arm64-apple-ios17.4 to='generic/platform=iOS' sign=(CODE_SIGNING_ALLOWED=NO) ;;
  *) echo "usage: app/phone/ios/build.sh [simulator|device]" >&2; exit 2 ;;
esac
xcrun --sdk "$sdk" --show-sdk-path >/dev/null
out=$repo/out/ios
mkdir -p "$out/$sdk"
quiet() { "$@" >"$out/log" 2>&1 || { grep -E -A6 "error:|\[!\]" "$out/log" | cut -c1-500 | head -80 >&2; tail -5 "$out/log" | cut -c1-500 >&2; exit 1; }; }
(cd "$here/.." && quiet pnpm install --frozen-lockfile --ignore-scripts)
(cd "$repo" && blood build veind --emit staticlib --target "$triple" -o "$out/$sdk/libvein.a")
(cd "$here" && quiet pod install)
quiet xcodebuild -workspace "$here/Vein.xcworkspace" -scheme Vein -configuration Release -sdk "$sdk" -destination "$to" -derivedDataPath "$out/derived" "${sign[@]}" build
app=$out/derived/Build/Products/Release-$sdk/Vein.app
# Without it both work, and no phone can join with an invite that counts on the common hearts.
for f in "$app/aorta" "$app/PlugIns/Tunnel.appex/aorta"; do cmp "$f" "$repo/packaging/aorta" || { echo "the app does not have the common hearts" >&2; exit 1; }; done
echo "built $app"
