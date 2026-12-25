#!/bin/bash
# Builds the page of the console, and puts it into node/console/page_files.blood. That needs Node.js and pnpm.
# With --check it only says whether that file was made from what web/console has now, which needs neither. CI builds it again, too.
cd "$(dirname "$0")/.." || exit 1
sum() {
  (cd web/console && find page scripts package.json pnpm-lock.yaml tsconfig.json vite.config.ts -type f ! -name '.*' | LC_ALL=C sort | while IFS= read -r f; do echo "$f"; cat "$f"; done) |
    if command -v sha256sum >/dev/null; then sha256sum; else shasum -a 256; fi | cut -c1-64
}
if [ "$1" = --check ]; then
  grep -qxF "/// sum: $(sum)" node/console/page_files.blood || { echo "run tools/page.sh: node/console/page_files.blood is not made from what web/console has"; exit 1; }
  exit
fi
cd web/console || exit 1
pnpm install --frozen-lockfile --silent && pnpm --silent check && pnpm --silent build >dist.log 2>&1 || { cat dist.log 2>/dev/null; rm -f dist.log; exit 1; }
rm -f dist.log
cd ../..
# After the build, which may write page/routeTree.gen.ts anew.
node web/console/scripts/pack.mjs "$(sum)"
