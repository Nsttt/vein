#!/bin/bash
# Our SLH-DSA by itself, against OpenSSL.
LAB=${LAB:-slhdsa}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
: "${CHECK:=/root/vein-slhdsa}"
check "it makes and takes the same signatures as OpenSSL, and none that was changed" python3 "$(dirname "$0")/../vectors/slhdsa_openssl.py" "$CHECK" 40
complete
