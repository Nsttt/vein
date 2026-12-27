#!/bin/bash
# Signs the app with the key of the releases: SIGN_APK_KEY=KEY app/android/sign.sh IN.apk OUT.apk
# KEY is what new_key.sh made. SIGN_APK_CERT names its certificate, if it is not signer.pem.
set -euo pipefail
key=${SIGN_APK_KEY:?set it to the key that new_key.sh made}; unset SIGN_APK_KEY
in=${1:?usage: app/android/sign.sh IN.apk OUT.apk} out=${2:?usage: app/android/sign.sh IN.apk OUT.apk}
cert=${SIGN_APK_CERT:-$(cd "$(dirname "$0")" && pwd)/signer.pem}
[ -f "$cert" ] || { echo "there is no $cert: app/android/new_key.sh makes it, together with the key" >&2; exit 1; }
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}
signer=$(ls -d "$sdk"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1) || true
[ -n "$signer" ] || { echo "no build tools in $sdk: sdkmanager 'build-tools;36.0.0'" >&2; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
# apksigner looks twice at the file with the key, so it has to be one. Only this user can read it, and it goes at once.
(umask 077; printf '%s' "$key" | openssl base64 -d -A >"$work/key")
[ "$(openssl pkey -inform DER -in "$work/key" -pubout 2>/dev/null)" = "$(openssl x509 -in "$cert" -noout -pubkey)" ] || { echo "this key does not belong to $cert: nothing is signed" >&2; exit 1; }
"$signer" sign --key "$work/key" --cert "$cert" --out "$work/out.apk" "$in"
rm -f "$work/key"
"$signer" verify "$work/out.apk"
mkdir -p "$(dirname "$out")"; mv "$work/out.apk" "$out"
echo "signed $out. SHA-256 of its certificate: $(openssl x509 -in "$cert" -outform DER | openssl dgst -sha256 -r | cut -d' ' -f1)"
