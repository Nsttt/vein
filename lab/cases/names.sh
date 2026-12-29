#!/bin/bash
# Names without a DNS server: every node answers its own machine from the signed list. Programs look them up as they always do.
LAB=${LAB:-names}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
public alice 3; public bob 4; public carol 5; public dns 53
# The usual name server of these machines, which knows one name.
background usual dns dnsmasq -k --no-resolv --no-hosts --address=/www.example/198.51.100.80 --log-queries --log-facility="$STATE/usual.log"
member alice 1; member bob 2; member carol 3
SERVER=$(vein_in ctl net list --json | jq -r '.[0].dns.servers[0]')
check "a new network answers for the names under its own" eval 'vein_in ctl net list --json | jq -e ".[0].dns.domain == \"lab.internal\" and .[0].dns.builtIn"'

# What systemd-resolved, Windows and macOS do with allowDNS: the domain goes to the node, and all else where it went before.
trap 'rm -rf "/etc/netns/$(ns alice)" "/etc/netns/$(ns bob)"; finish' EXIT
split() { # NAME
  mkdir -p "/etc/netns/$(ns "$1")"; echo "nameserver 127.0.0.1" >"/etc/netns/$(ns "$1")/resolv.conf"
  background "$1.split" "$1" dnsmasq -k --no-resolv --no-hosts --cache-size=1000 --listen-address=127.0.0.1 --bind-interfaces "--server=/lab.internal/$SERVER" --server=198.51.100.53
}
split alice; split bob
finds() { in_ns "$1" getent ahosts "$2" | awk '{print $1}' | sort -u | xargs; } # FROM NAME
is_at() { [ "$(finds "$1" "$2")" = "$3" ] || { echo "$2 is at: $(finds "$1" "$2")"; return 1; }; } # FROM NAME ADDRESSES
nowhere() { [ -z "$(finds "$1" "$2")" ]; }
BOB6=$(v6_of bob); CAROL6=$(v6_of carol)
check "alice finds bob by name, at both of his addresses" wait_for 5 is_at alice bob.lab.internal "10.77.0.2 $BOB6"
check "and pings him by it" in_ns alice ping -c2 -i0.2 -W2 bob.lab.internal
check "over IPv6 too" in_ns alice ping -6 -c2 -i0.2 -W2 BOB.Lab.Internal
check "by his address as a node, whatever he is called" is_at alice "$(address_of bob).lab.internal" "10.77.0.2 $BOB6"
check "a name that nobody has is nowhere" nowhere alice dave.lab.internal
check "other names still go to the usual name server" is_at alice www.example 198.51.100.80
check "which never hears of ours" eval 'grep -q www.example "$STATE/usual.log" && ! grep -q internal "$STATE/usual.log"'

background theirs bob tcpdump -i vein0 -n -l port 53
sleep 1
for _ in 1 2 3; do in_ns alice python3 - "$SERVER" <<'P'
import socket, sys
s = socket.socket(socket.AF_INET6, socket.SOCK_DGRAM); s.settimeout(2)
s.sendto(b"\x12\x34\1\0\0\1\0\0\0\0\0\0\5carol\3lab\10internal\0\0\1\0\1", (sys.argv[1], 53))
r = s.recv(512); assert r[:4] == b"\x12\x34\x85\x80" and r[-4:] == bytes([10, 77, 0, 3]), r
P
done
check "three questions in a row are answered" [ $? = 0 ]
sleep 0.5
check "and no other member sees one" eval 'grep -q listening "$STATE/theirs" && ! grep "^[0-9]" "$STATE/theirs"'

START=$(seconds)
vein_in ctl net name "$NET" "$(address_of bob)" "Bob's Büro" >/dev/null
check "a new name is there" wait_for 60 is_at alice bobs-buro.lab.internal "10.77.0.2 $BOB6"
check "and the old one gone, after $(since "$START") s" wait_for 60 nowhere alice bob.lab.internal
refute "nobody else gets a name that is taken" vein_in ctl net name "$NET" "$(address_of carol)" "bobs buro"
check "and he keeps it" is_at alice bobs-buro.lab.internal "10.77.0.2 $BOB6"
START=$(seconds)
vein_in ctl net revoke "$NET" "$(address_of carol)" >/dev/null
check "one that is revoked is gone" wait_for 60 nowhere alice carol.lab.internal
echo "      $(since "$START") s after the command"

vein_in ctl net dns "$NET" home.example >/dev/null
check "another domain" wait_for 10 eval 'vein_in alice networks --json | jq -e ".[0].dns.domain == \"home.example\" and .[0].dns.builtIn"'
vein_in ctl net dns "$NET" home.example 10.77.0.2 >/dev/null
check "a name server of the operator's own wins" wait_for 10 eval 'vein_in alice networks --json | jq -e ".[0].dns.servers == [\"10.77.0.2\"] and (.[0].dns.builtIn | not)"'
asks() { in_ns alice python3 -c 'import socket, sys
s = socket.socket(socket.AF_INET6, socket.SOCK_DGRAM); s.settimeout(1)
s.sendto(b"\x12\x34\1\0\0\1\0\0\0\0\0\0\4home\7example\0\0\1\0\1", (sys.argv[1], 53)); s.recv(512)' "$SERVER"; }
refute "and the node says nothing any more" asks

# A machine whose LAN has the range of the network has no IPv4 address there, so 10.77.0.2 would be somebody on its LAN.
vein_in ctl net dns "$NET" lab.internal >/dev/null
vein_in bob set "$NET" allowManaged=0 >/dev/null
check "who has no IPv4 address on the network gets IPv6 addresses only" wait_for 30 is_at bob "$(address_of alice).lab.internal" "$(v6_of alice)"
complete
