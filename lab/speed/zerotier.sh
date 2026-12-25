#!/bin/bash
# The same two-machine test with ZeroTier in place of vein, for comparison. Needs ZT=path/to/zerotier-one, up to 1.14:
# later builds leave the controller out.
# The namespaces have no internet, so alice is a private root (a "moon") as well as the controller.
LAB=${LAB:-zt}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
ZT=${ZT:-/root/zt/old/usr/sbin/zerotier-one}
SECS=${SECS:-3}
[ -x "$ZT" ] || { echo "no zerotier-one at $ZT"; exit 1; }
internet; public alice 3; public bob 4
IDTOOL="$(dirname "$ZT")/zerotier-idtool"
mkdir -p "$STATE/alice/moons.d" "$STATE/bob/moons.d"
for n in alice bob; do "$IDTOOL" generate "$STATE/$n/identity.secret" "$STATE/$n/identity.public" >/dev/null; done
(cd "$STATE" && "$IDTOOL" initmoon alice/identity.public | jq '.roots[0].stableEndpoints = ["198.51.100.3/9993"]' >moon.json && "$IDTOOL" genmoon moon.json >/dev/null && cp ./*.moon alice/moons.d/ && cp ./*.moon bob/moons.d/)
for n in alice bob; do
  in_ns $n ip route add default dev eth0
  ip netns exec "$(ns $n)" "$ZT" -U "$STATE/$n" >"$STATE/$n.log" 2>&1 &
  PIDS+=($!)
done
api() { local n=$1 m=$2 p=$3; shift 3; in_ns "$n" curl -s -m 3 -X "$m" -H "X-ZT1-Auth: $(cat "$STATE/$n/authtoken.secret")" "http://127.0.0.1:9993$p" "$@"; }
online() { api "$1" GET /status | jq -e .address >/dev/null; }
wait_for 10 online alice; wait_for 10 online bob
A=$(api alice GET /status | jq -r .address)
NW=$(api alice POST "/controller/network/${A}______" -d '{}' | jq -r .id)
api alice POST "/controller/network/$NW" -d '{"private":false,"mtu":'"${ZT_MTU:-2800}"',"v4AssignMode":{"zt":true},"routes":[{"target":"10.99.0.0/24","via":null}],"ipAssignmentPools":[{"ipRangeStart":"10.99.0.1","ipRangeEnd":"10.99.0.9"}]}' >/dev/null
for n in alice bob; do api $n POST "/network/$NW" -d '{}' >/dev/null; done
has_ip() { api "$1" GET "/network/$NW" | jq -e '.assignedAddresses[0]' >/dev/null; }
wait_for 20 has_ip bob || echo "bob never got an address"
IP=$(api bob GET "/network/$NW" | jq -r '.assignedAddresses[0]' | cut -d/ -f1)
check "ping over ZeroTier" wait_for 10 in_ns alice ping -c1 -W1 "$IP"
in_ns bob iperf3 -s -D >/dev/null
for r in 1 2 3; do in_ns alice iperf3 -c "$IP" -t "$SECS" -J | jq '.end.sum_received.bits_per_second / 1e6 | floor'; done | sort -n | tr '\n' ' '
echo "Mbit/s TCP, ping $(in_ns alice ping -q -c200 -i0.002 "$IP" | awk -F/ '/^rtt/ {print $5}') ms"
complete
