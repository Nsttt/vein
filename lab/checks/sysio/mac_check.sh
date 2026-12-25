#!/bin/bash
# Checks the macOS port from the system's side: addresses, routes, name servers, and that nothing stays behind.
# Needs macOS 15, root and a default route. It changes routes for some seconds, so run it in a virtual machine.
# Usage: mac_check.sh PATH_TO_MAC_LINK
set -u
trap '' PIPE
bin=$1
[ "$(id -u)" = 0 ] || { echo "run this as root"; exit 1; }
work=$(mktemp -d)
failed=0
near=feth20022 far=feth20023
gateway=$(route -n get default | awk '/gateway/ {print $2}')
[ -n "$gateway" ] || { echo "this needs a default route"; exit 1; }

check() { local what=$1; shift; if "$@" >"$work/last" 2>&1; then echo "ok    $what"; else echo "FAIL  $what"; cat "$work/last"; failed=1; fi; }
# Neighbours come and go by themselves, so W and L entries are left out.
look() { ifconfig -a | grep -v 'media:\|status:'; netstat -rn | awk '$3 !~ /[WL]/ {print $1, $2, $3, $4}'; scutil --dns; ls /var/run; sysctl net.link.fake.max_mtu; }
begin() { rm -f "$work/in"; mkfifo "$work/in"; "$bin" vein11 <"$work/in" >"$work/out" 2>&1 & pid=$!; exec 3>"$work/in"; until grep -q open "$work/out"; do sleep 0.1; done; }
setup() { : >"$work/seen"; local n; n=$(wc -l <"$work/out"); echo "$1" >&3; until [ "$(wc -l <"$work/out")" -gt "$n" ]; do sleep 0.1; done; tail -1 "$work/out"; }
finish() { echo quit >&3; wait "$pid"; exec 3>&-; }
route_is() { [ "$(route -n get "$1" | awk '/gateway|interface/ {printf "%s ", $2}')" = "$2 " ] || { route -n get "$1"; return 1; }; }
unchanged() { look >"$work/after"; diff "$work/before" "$work/after"; }

look >"$work/before"
begin
check "an interface is set up" grep -q "configured $near" <(setup "mtu=1400")
check "its MAC" grep -q "ether 02:11:22:33:44:55" <(ifconfig $near)
check "its MTU" grep -q "mtu 1400" <(ifconfig $near)
check "its IPv4 address" grep -q "inet 10.7.0.2 netmask 0xffffff00 broadcast 10.7.0.255" <(ifconfig $near)
check "its IPv6 address, usable at once" grep -q "inet6 fd01:203:405:607:809:a0b:c0d:e0f prefixlen 48 *$" <(ifconfig $near)
check "a jumbo MTU" grep -q configured <(setup "mtu=9000")

setup "routes=10.9.0.0/16@10.7.0.9,10.10.0.0/16,10.7.0.0/24" >/dev/null
check "a route through a member" route_is 10.9.1.1 "10.7.0.9 $near"
check "a route to the link" route_is 10.10.1.1 "$near"
setup "routes=0.0.0.0/0@10.7.0.9 underlay=8.8.8.8 dns=corp.test@10.7.0.9" >/dev/null
check "the old routes are gone, and the default route covers them" route_is 10.9.1.1 "10.7.0.9 $near"
check "a peer keeps the old way" route_is 8.8.8.8 "$gateway $(route -n get "$gateway" | awk '/interface/ {print $2}')"
check "name servers for one domain" grep -q "domain *: corp.test" <(scutil --dns)
check "a domain with a script in it is refused" grep -q "not a domain" <(setup "dns=a;b@10.7.0.9")

setup "routes=0.0.0.0/0@10.7.0.9 underlay=8.8.8.8 dns=corp.test@10.7.0.9" >/dev/null
kill -9 "$pid"; wait "$pid" 2>/dev/null
check "a killed program leaves its interface" ifconfig $near
begin; finish
check "and the next start removes everything it left" unchanged

for gone in $near $far; do
  begin; setup "mtu=1400" >/dev/null
  ifconfig $gone destroy; sleep 0.5
  check "a deleted $gone is noticed" grep -q gone "$work/out"
  wait "$pid"; exec 3>&-
  check "and nothing stays behind" unchanged
done
rm -rf "$work"
exit $failed
