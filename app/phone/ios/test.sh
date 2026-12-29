#!/bin/bash
# Uses the app in the simulator as a person does: app/phone/ios/test.sh [SIMULATOR]
# It needs what build.sh needs, python3, and a simulator, such as "iPhone 17". A heart with a network runs on this Mac meanwhile. Pictures of each step are in
# out/ios/test-TIME.xcresult.
set -euo pipefail
cd "$(dirname "$0")/../../.."
[ -n "${DEVELOPER_DIR:-}" ] || xcrun --sdk iphoneos --show-sdk-path >/dev/null 2>&1 || export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
# Its ID, because there may be one with the same name for each iOS. Without a name it is the last iPhone of the newest.
phone=$(xcrun simctl list devices available | sed -nE 's/^ *(iPhone.*) \(([0-9A-F-]{36})\) .*/\2 \1/p' | grep -E " ${1:-iPhone.*}\$" | tail -1 | cut -d' ' -f1)
[ -n "$phone" ] || { echo "there is no simulator of an iPhone: xcodebuild -downloadPlatform iOS" >&2; exit 1; }
mkdir -p out/ios
blood build veind.main -o out/ios/vein
blood build veind --emit cdylib -o out/ios/libvein.dylib
# It starts while Xcode builds the app. The first start of a simulator takes minutes, and Xcode gives up on a test that has to wait for it. But it also takes
# all processors of a small Mac, and beside it `blood` needs four times as long. So this waits until the library is there.
rm -f out/ios/iphonesimulator/libvein.a
(until [ -e out/ios/iphonesimulator/libvein.a ]; do sleep 1; done; exec xcrun simctl bootstatus "$phone" -b) >out/ios/boot 2>&1 & boot=$!
app/phone/ios/build.sh simulator || { kill $boot; exit 1; }
card=$(route -n get default | awk '/interface:/ { print $2 }')
python3 -u app/android/test/library.py out/ios/libvein.dylib serve out/ios/vein "$(ipconfig getifaddr "$card")" 47915 >out/ios/heart 2>&1 &
heart=$!; trap 'kill $heart 2>/dev/null || true' EXIT
for _ in $(seq 60); do grep -qs ^invite out/ios/heart && break; kill -0 $heart || { cat out/ios/heart >&2; exit 1; }; sleep 0.5; done
wait $boot || { cat out/ios/boot >&2; exit 1; }
export TEST_RUNNER_INVITE; TEST_RUNNER_INVITE=$(awk '/^invite/ { print $2 }' out/ios/heart)
result=out/ios/test-$(date +%s).xcresult
xcodebuild test -workspace app/phone/ios/Vein.xcworkspace -scheme Vein -configuration Release -sdk iphonesimulator -destination "platform=iOS Simulator,id=$phone" \
  -derivedDataPath out/ios/derived -resultBundlePath "$result" CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES >out/ios/test.log 2>&1 ||
  { grep -E "error:|encountered an error|\*\* " out/ios/test.log | cut -c1-3000 | tail -30 >&2; exit 1; }
echo "ok    the app joins and leaves a network. Pictures: $result"

# Dark, while the first screen is open. XCTest says that it can do this, but the simulator stays light.
page() { # Says light or dark once the red button is there, which React Native has drawn.
  xcrun simctl io "$phone" screenshot out/ios/page.png >/dev/null 2>&1 && app/phone/ios/look.py out/ios/page.png
}
turns() { for _ in $(seq 40); do [ "$(page)" != "$1" ] || return 0; sleep 1; done; echo "FAIL  the page does not turn $1: out/ios/page.png" >&2; exit 1; }
xcrun simctl ui "$phone" appearance light
xcrun simctl launch "$phone" vein.app >/dev/null; turns light
xcrun simctl ui "$phone" appearance dark; turns dark
xcrun simctl ui "$phone" appearance light
echo "ok    the page turns dark with the phone"
