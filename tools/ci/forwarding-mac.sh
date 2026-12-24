#!/bin/bash
# A Mac that a route leads through says so while it does not forward: VEIN=PROGRAM tools/ci/forwarding-mac.sh
# It runs a node as root and changes the forwarding of the whole machine, so it is for one that you can throw away, as CI has them.
set -u
[ "${CI:-}" = true ] || { echo "this changes how the machine forwards packets: it only runs in CI"; exit 1; }
dir=$(mktemp -d)
# A node takes no directory of another user.
sudo chown root "$dir"
vein() { sudo "$VEIN" --dir "$dir" "$@"; }
finish() { sudo pkill -f "$VEIN --dir $dir up"; sleep 2; [ "$bad" = 0 ] || cat "$dir.log"; exit "$bad"; }
bad=1
trap finish EXIT
wait_for() { local end=$((SECONDS + $1)); shift; until "$@" >/dev/null 2>&1; do [ $SECONDS -lt $end ] || return 1; sleep 0.3; done; }
need() { local what=$1; shift; if "$@"; then echo "ok    $what"; else echo "FAIL  $what"; vein status; exit 1; fi; }
idle() { vein status | grep "^problem: .* does not forward $1\."; }
quiet() { local said; said=$(vein status) && ! grep "does not forward $1" <<<"$said"; }

sudo sysctl -w net.inet.ip.forwarding=0 net.inet6.ip6.forwarding=0
sudo "$VEIN" --dir "$dir" up >"$dir.log" 2>&1 &
need "the node runs" wait_for 10 vein status
net=$(vein net new home 10.9.0.0/24 open)
vein join "$net"
has_address() { ifconfig | grep -q 'inet 10\.9\.0\.1 '; }
need "it has its address" wait_for 20 has_address
six=$(ifconfig | awk '/inet6 fd.* prefixlen 48/ { print $2 }' | head -1)
vein net route "$net" add 192.168.88.0/24 via 10.9.0.9
sleep 7
need "nobody complains about a gateway that is no member" quiet ""
vein net route "$net" add 192.168.77.0/24 via 10.9.0.1
vein net route "$net" add fd99:7::/64 via "$six"
for family in IPv4 IPv6; do need "it says that it does not forward $family" wait_for 10 idle $family; done
for family in IPv4 IPv6; do
  # With the very command that the line ends with.
  command=$(idle $family | sed -n 's/.* turn it on: //p')
  need "$command" $command
  need "that ends the line about $family" wait_for 10 quiet $family
  [ $family = IPv6 ] || need "the other stays" idle IPv6
done
bad=0
