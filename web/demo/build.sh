#!/bin/sh
# Builds the browser demo: core/ and web/demo/ to WebAssembly, then web/demo/page.html with it inlined.
#   web/demo/index.html      the finished page, open it from disk or serve it from anywhere
#   out/vein.wasm     the module by itself, for web/demo/test.mjs
#   out/fragment.html   the page without <html> and <head>, for hosts that add their own
# Needs blood on PATH and a wasm-ld: set BLOOD_WASM_LD, or have one on PATH or in a rustup toolchain.
set -eu
cd "$(dirname "$0")/../.."
if [ -z "${BLOOD_WASM_LD:-}" ]; then
    # Of those that run, the one with the newest LLD: an old one cannot read what Blood makes.
    BLOOD_WASM_LD=$(for l in "$(command -v wasm-ld || true)" "$HOME"/.rustup/toolchains/*/lib/rustlib/*/bin/gcc-ld/wasm-ld; do
        v=$("$l" --version 2>/dev/null) && echo "$(echo "$v" | sed -n 's/.*LLD \([0-9.]*\).*/\1/p') $l"
    done | sort -t. -k1,1n -k2,2n -k3,3n | tail -1 | cut -d' ' -f2-)
    [ -n "$BLOOD_WASM_LD" ] || { echo "no wasm-ld: set BLOOD_WASM_LD" >&2; exit 1; }
    export BLOOD_WASM_LD
fi
mkdir -p out
blood build web/demo --target wasm32-unknown-unknown --emit cdylib -o out/vein.wasm
gzip -9 -n -c out/vein.wasm | base64 | tr -d '\n' > out/engine.b64
base64 < web/demo/mono.woff2 | tr -d '\n' > out/mono.b64
base64 < web/demo/narrow.woff2 | tr -d '\n' > out/narrow.b64
awk '
    BEGIN { file["ENGINE"] = "out/engine.b64"; file["MONO"] = "out/mono.b64"; file["NARROW"] = "out/narrow.b64" }
    # Files of base64, each in its place. No line has two.
    { for (name in file) if (at = index($0, "@" name "@")) { getline text < file[name]; $0 = substr($0, 1, at - 1) text substr($0, at + length(name) + 2); break } }
    { print }
' web/demo/page.html > out/fragment.html
{
    printf '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
    printf '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
    printf '<style>:root { padding-block: env(safe-area-inset-top, 0px) env(safe-area-inset-bottom, 0px) } [hidden] { display: none !important }</style>\n'
    awk '/^<div class="page">/ { print "</head>\n<body>" } { print }' out/fragment.html
    printf '</body>\n</html>\n'
} > web/demo/index.html
rm out/engine.b64 out/mono.b64 out/narrow.b64
wc -c out/vein.wasm web/demo/index.html
