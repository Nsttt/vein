#!/bin/bash
# Installs Vein on a Mac with install.sh, through a pipe from a web server, and has it refuse releases that somebody changed: test-mac.sh PKG
# It installs Vein on the machine, so it is for one that you can throw away, as CI has them.
set -u
[ "${CI:-}" = true ] || { echo "this installs Vein on the machine, and removes it with its keys: it only runs in CI"; exit 1; }
pkg=${1:?usage: test-mac.sh PKG} here=$(cd "$(dirname "$0")" && pwd)
state="/Library/Application Support/Vein"
[ ! -e /Library/Vein ] && ! sudo test -e "$state" || { echo "Vein is installed here. This test would remove it, and its keys."; exit 1; }
work=$(mktemp -d) web=
trap '[ -z "$web" ] || kill $web; rm -rf "$work"' EXIT
"$here/made-up.sh" "$work/web" http://127.0.0.1:18080 "$pkg" || exit 1
python3 -m http.server 18080 --bind 127.0.0.1 --directory "$work/web" >/dev/null 2>&1 & web=$!
for ((i = 0; i < 50; i++)); do curl -fsS -o /dev/null http://127.0.0.1:18080/ 2>/dev/null && break; sleep 0.2; done
get() { curl -fsSL "http://127.0.0.1:18080/$1/install.sh" | sudo sh; }
need() { local what=$1 said; shift; if said=$("$@" 2>&1); then echo "ok    $what"; else echo "FAIL  $what"; echo "$said"; exit 1; fi; }
refuses() { local said; ! said=$(get "$1" 2>&1) && echo "$said" && grep -q "$2" <<<"$said" && [ ! -e /Library/Vein ]; }
need "refuses a list that a stranger signed" refuses stranger "nobody we know has signed"
need "refuses an old list" refuses old "more than 90 days ago"
need "refuses a release that is older than the one of the site" refuses before "99.0.0 is out already"
need "refuses a changed package" refuses bent "is not the file that was signed"
runs() { get good && for ((i = 0; i < 100; i++)); do sudo /usr/local/bin/vein status && return; sleep 0.2; done; return 1; }
need "refuses one that would fill the disk" refuses large "was not loaded"
need "installs, and runs" runs
id=$(sudo /usr/local/bin/vein id)
need "the same command again" runs
need "keeps the identity" test "$(sudo /usr/local/bin/vein id)" = "$id"
nothing() { ! sudo ls -d /var/lib/vein-install* /tmp/vein-install* 2>/dev/null; }
need "leaves no files behind" nothing
need "purges" sudo /usr/local/bin/vein-uninstall --purge
