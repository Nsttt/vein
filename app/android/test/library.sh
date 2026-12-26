#!/bin/bash
# Tries the library of the app on this machine, without a phone: app/android/test/library.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
mkdir -p out
kind=so; [ "$(uname)" != Darwin ] || kind=dylib
blood build veind --emit cdylib -o "out/libvein-test.$kind"
python3 app/android/test/library.py "out/libvein-test.$kind"
