#!/bin/bash
# Installs the package on a Mac, installs it again over that as an update does, and removes it: tools/ci/update-mac.sh PKG
# Identity, networks and settings have to stay until it is purged. It installs Vein on the machine, so it is for one that you can throw away, as
# CI has them.
set -u
[ "${CI:-}" = true ] || { echo "this installs Vein on the machine, and removes it with its keys: it only runs in CI"; exit 1; }
pkg=${1:?usage: update-mac.sh PKG}
state="/Library/Application Support/Vein"
[ ! -e /Library/Vein ] && ! sudo test -e "$state" || { echo "Vein is installed here. This test would remove it, and its keys."; exit 1; }
vein() { sudo /usr/local/bin/vein "$@"; }
bad=1
trap '[ $bad = 0 ] || sudo tail -30 "$state/vein.log"; exit $bad' EXIT
wait_for() { local end=$((SECONDS + $1)); shift; until "$@" >/dev/null 2>&1; do [ $SECONDS -lt $end ] || return 1; sleep 0.3; done; }
need() { local what=$1; shift; if "$@"; then echo "ok    $what"; else echo "FAIL  $what"; vein status; exit 1; fi; }
put() { sudo installer -pkg "$pkg" -target / && wait_for 20 vein status; }
number() { sudo launchctl print system/vein.daemon | awk '$1 == "pid" { print $3 }'; }
has_address() { ifconfig | grep -q 'inet 10\.9\.0\.1 '; }
kept() {
  [ "$(vein id)" = "$id" ] && wait_for 20 has_address && [ "$(vein get "$net" allowGlobal)" = 1 ] && vein status --json | grep -q '"port":9811' &&
    vein net members home | grep -q 'box (macOS'
}
need "installs, and runs" put
net=$(vein net new home 10.9.0.0/24 open)
vein join "$net" && vein set "$net" allowGlobal=1
echo '{"machineName": "box", "port": 9811}' | sudo tee "$state/vein.conf" >/dev/null
vein service stop && vein service start; wait_for 20 vein status
id=$(vein id)
need "a network, a setting and a name" kept
was=$(number)
need "installs over it" put
[ -n "$was" ] && [ "$(number)" != "$was" ]; need "the new program runs" test $? = 0
need "with the same identity, network and settings" kept
need "removes the program" sudo /usr/local/bin/vein-uninstall
need "and keeps the identity" sudo test -s "$state/identity"
need "installs again" put
need "as the same machine" kept
need "purges" sudo /usr/local/bin/vein-uninstall --purge
gone() { [ ! -e /Library/Vein ] && ! sudo test -e "$state" && ! has_address; }
need "and nothing is left" gone
bad=0
