#!/bin/bash
# Builds the app for Android: app/android/build.sh OUT.apk [VERSION]
# It needs blood, a JDK, and the SDK of Android with build tools, a platform and an NDK: nothing else, and no Gradle. ANDROID_HOME says where that is.
# It is signed with a key that is made here and names nobody. That is enough to try it, but Android then takes no update that
# somebody else has built. With SIGN_APK_KEY it is signed for a release: sign.sh says how.
set -euo pipefail
release_key=${SIGN_APK_KEY:-}; unset SIGN_APK_KEY
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
out=${1:?usage: app/android/build.sh OUT.apk [VERSION]}
version=${2:-$(sed -n 's/^ *version: "\(.*\)"/\1/p' "$repo/node/package.blood")}
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}
newest() { ls -d "$sdk/$1"/* 2>/dev/null | sort -V | tail -1 || true; }
tools=$(newest build-tools)
[ -n "$tools" ] || { echo "no build tools in $sdk: sdkmanager 'build-tools;36.0.0'" >&2; exit 1; }
platform=$sdk/platforms/android-36/android.jar
[ -f "$platform" ] || { echo "no $platform: sdkmanager 'platforms;android-36'" >&2; exit 1; }
export ANDROID_NDK_HOME=${ANDROID_NDK_HOME:-$(newest ndk)}
[ -n "$ANDROID_NDK_HOME" ] || { echo "no NDK in $sdk: sdkmanager 'ndk;29.0.14206865'" >&2; exit 1; }
# 1.2.3 becomes 1002003: Android takes only a number, and only a higher one as an update.
number=$(echo "${version%%-*}" | awk -F. '{ print $1 * 1000000 + $2 * 1000 + $3 }')
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/apk/lib/arm64-v8a" "$work/classes" "$work/java" "$repo/out"
(cd "$repo" && blood build veind --emit cdylib --target android-arm64 -o "$work/apk/lib/arm64-v8a/libvein.so")
"$tools/aapt2" compile --dir "$here/res" -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$here/AndroidManifest.xml" --min-sdk-version 28 --target-sdk-version 36 \
    --version-code "$number" --version-name "$version" --java "$work/java" -o "$work/base.apk" "$work/res.zip"
find "$here/src" "$work/java" -name '*.java' >"$work/sources"
javac -Xlint:all,-options -Werror -source 11 -target 11 -classpath "$platform" -d "$work/classes" "@$work/sources"
find "$work/classes" -name '*.class' >"$work/list"
"$tools/d8" --release --min-api 28 --lib "$platform" --output "$work/apk" "@$work/list"
# The library stays uncompressed, so that Android can use it from inside the file.
(cd "$work/apk" && zip -q -X ../base.apk classes.dex && zip -q -X -0 ../base.apk lib/arm64-v8a/libvein.so)
"$tools/zipalign" -f -P 16 4 "$work/base.apk" "$work/aligned.apk"
mkdir -p "$(dirname "$out")"
if [ -n "$release_key" ]; then SIGN_APK_KEY=$release_key "$here/sign.sh" "$work/aligned.apk" "$out"; else
    key=$repo/out/android-test.jks
    [ -f "$key" ] || keytool -genkeypair -keystore "$key" -storepass only-for-tests -alias vein -keyalg EC -groupname secp256r1 -validity 10000 -dname "CN=Vein test build" 2>/dev/null
    "$tools/apksigner" sign --ks "$key" --ks-pass pass:only-for-tests --out "$out" "$work/aligned.apk"
    rm -f "$out.idsig"
fi
echo "built $out, version $version ($number)"
