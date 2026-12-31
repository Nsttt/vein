#!/bin/bash
# Builds the app for Android: app/android/build.sh OUT.apk [VERSION]
# It needs blood, node, pnpm, a JDK, and the SDK of Android with build tools, a platform, an NDK and CMake. ANDROID_HOME says where that is.
# It is signed with a key that is made here and names nobody. That is enough to try it, but Android then takes no update that
# somebody else has built. With SIGN_APK_KEY it is signed for a release: sign.sh says how.
set -euo pipefail
release_key=${SIGN_APK_KEY:-}; unset SIGN_APK_KEY
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
out=${1:?usage: app/android/build.sh OUT.apk [VERSION]}
case $out in /*) ;; *) out=$PWD/$out ;; esac
version=${2:-$(sed -n 's/^ *version: "\(.*\)"/\1/p' "$repo/node/package.blood")}
export ANDROID_HOME=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}
needs() { [ -e "$ANDROID_HOME/$1" ] || { echo "no $1 in $ANDROID_HOME: sdkmanager '${1//\//;}'" >&2; exit 1; }; }
needs build-tools/36.0.0; needs platforms/android-36; needs cmake/3.30.5
[ -n "${ANDROID_NDK_HOME:-}" ] || { needs ndk/29.0.14206865; export ANDROID_NDK_HOME=$ANDROID_HOME/ndk/29.0.14206865; }
tools=$ANDROID_HOME/build-tools/36.0.0
# 1.2.3 becomes 1002003: Android takes only a number, and only a higher one as an update.
number=$(echo "${version%%-*}" | awk -F. '{ print $1 * 1000000 + $2 * 1000 + $3 }')
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/lib/arm64-v8a" "$work/assets" "$repo/out" "$(dirname "$out")"
# Only what the lock file names, and nothing that a package wants to run while it is installed.
(cd "$here/../phone" && pnpm install --frozen-lockfile --ignore-scripts >"$work/pnpm" 2>&1) || { cat "$work/pnpm" >&2; exit 1; }
(cd "$repo" && blood build veind --emit cdylib --target android-arm64 -o "$work/lib/arm64-v8a/libvein.so")
cp "$repo/packaging/aorta" "$work/assets/"
(cd "$here" && ./gradlew --no-daemon --quiet :app:assembleRelease "-PveinNumber=$number" "-PveinVersion=$version" "-PveinLibraries=$work/lib" "-PveinAssets=$work/assets")
"$tools/zipalign" -f -P 16 4 "$here/app/build/outputs/apk/release/app-release-unsigned.apk" "$work/aligned.apk"
if [ -n "$release_key" ]; then SIGN_APK_KEY=$release_key "$here/sign.sh" "$work/aligned.apk" "$out"; else
    key=$repo/out/android-test.jks
    [ -f "$key" ] || keytool -genkeypair -keystore "$key" -storepass only-for-tests -alias vein -keyalg EC -groupname secp256r1 -validity 10000 -dname "CN=Vein test build" 2>/dev/null
    "$tools/apksigner" sign --ks "$key" --ks-pass pass:only-for-tests --out "$out" "$work/aligned.apk"
    rm -f "$out.idsig"
fi
# Without it the app works, and no phone can join with an invite that counts on the common hearts.
unzip -p "$out" assets/aorta | cmp - "$repo/packaging/aorta" || { rm -f "$out"; echo "the app does not have the common hearts" >&2; exit 1; }
echo "built $out, version $version ($number)"
