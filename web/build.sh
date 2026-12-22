#!/bin/sh
# Builds the browser demo: core/ and web/ to WebAssembly, then web/page.html with it inlined.
#   web/index.html      the finished page, open it from disk or serve it from anywhere
#   out/plexus.wasm     the module by itself, for web/test.mjs
#   out/fragment.html   the page without <html> and <head>, for hosts that add their own
# Needs blood on PATH and a wasm-ld: set BLOOD_WASM_LD, or have one on PATH or in a rustup toolchain.
set -eu
cd "$(dirname "$0")/.."
if [ -z "${BLOOD_WASM_LD:-}" ]; then
    BLOOD_WASM_LD=$(command -v wasm-ld || ls "$HOME"/.rustup/toolchains/*/lib/rustlib/*/bin/gcc-ld/wasm-ld 2>/dev/null | head -1)
    [ -n "$BLOOD_WASM_LD" ] || { echo "no wasm-ld: set BLOOD_WASM_LD" >&2; exit 1; }
    export BLOOD_WASM_LD
fi
mkdir -p out
blood build web --target wasm32-unknown-unknown --emit cdylib -o out/plexus.wasm
gzip -9 -n -c out/plexus.wasm | base64 | tr -d '\n' > out/engine.b64
awk -v engine=out/engine.b64 '
    { at = index($0, "@ENGINE@") }
    at { getline text < engine; print substr($0, 1, at - 1) text substr($0, at + 8); next }
    { print }
' web/page.html > out/fragment.html
{
    printf '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
    printf '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
    printf '<style>:root { padding-block: env(safe-area-inset-top, 0px) env(safe-area-inset-bottom, 0px) } [hidden] { display: none !important }</style>\n'
    awk '/^<div class="page">/ { print "</head>\n<body>" } { print }' out/fragment.html
    printf '</body>\n</html>\n'
} > web/index.html
rm out/engine.b64
wc -c out/plexus.wasm web/index.html
