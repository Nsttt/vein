#!/bin/bash
# Makes the key that signs the app, once and for all: app/android/new_key.sh CERTIFICATE.pem | WHAT-KEEPS-A-SECRET
# The private key goes to the other program in one line (PKCS #8, in base64), for a password manager, and never to a disk. The certificate is public:
# app/android/signer.pem is that of our releases. Android takes an update only from the same key, so whoever loses it cannot update any phone again.
# It is RSA, since every Android and the shop of Google take that. No Android can check a signature that lasts against a quantum computer. The list of the
# release is signed with such a key too, and has the sum of the file.
set -euo pipefail
cert=${1:?usage: app/android/new_key.sh CERTIFICATE.pem | WHAT-KEEPS-A-SECRET}
[ ! -t 1 ] || { echo "this would show the private key: send it to a program that keeps it" >&2; exit 2; }
[ ! -e "$cert" ] || { echo "there is a $cert already, and phones that know it take no other" >&2; exit 1; }
openssl=${OPENSSL:-openssl}
key=$("$openssl" genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 2>/dev/null)
made=$(printf '%s\n' "$key" | "$openssl" req -x509 -new -key /dev/stdin -sha256 -days 36500 -subj "/CN=Vein")
printf '%s\n' "$key" | "$openssl" pkcs8 -topk8 -nocrypt -outform DER | "$openssl" base64 -A
echo
printf '%s\n' "$made" >"$cert"
