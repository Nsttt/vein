#!/bin/bash
# Signs an app that is built already with a key made for this: app/android/test/sign.sh APP.apk
# That is what a release does with the real one. It takes a few seconds.
set -euo pipefail
apk=$(cd "$(dirname "${1:?usage: app/android/test/sign.sh APP.apk}")" && pwd)/$(basename "$1")
cd "$(dirname "$0")/.."
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
no() { echo "FAIL  $*" >&2; exit 1; }
./new_key.sh "$D/one.pem" >"$D/one"; ./new_key.sh "$D/two.pem" >"$D/two"
[ "$(wc -l <"$D/one")" -eq 1 ] || no "the key is not in one line"
! ./new_key.sh "$D/one.pem" >"$D/other" 2>/dev/null && [ ! -s "$D/other" ] || no "it replaces a key that is there"
echo "ok    a key is made once"
SIGN_APK_KEY=$(cat "$D/one") SIGN_APK_CERT=$D/one.pem ./sign.sh "$apk" "$D/a.apk" >"$D/said"
grep -qF "$(head -c 40 "$D/one")" "$D/said" && no "it prints the key"
signer=$(ls -d "${ANDROID_HOME:-$HOME/Library/Android/sdk}"/build-tools/*/apksigner | sort -V | tail -1)
"$signer" verify --print-certs "$D/a.apk" | grep -q "SHA-256 digest: $(sed 's/.* //' "$D/said")$" || no "another certificate is in it"
echo "ok    the app has the certificate of that key"
! SIGN_APK_KEY=$(cat "$D/two") SIGN_APK_CERT=$D/one.pem ./sign.sh "$apk" "$D/b.apk" 2>"$D/said" && grep -q "does not belong to" "$D/said" && [ ! -e "$D/b.apk" ] || no "a key signs with the certificate of another"
echo "ok    and no key signs with that of another"
