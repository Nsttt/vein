#!/bin/bash
# Routers that map ports. Everyone here is behind a NAT that cannot be punched, so a direct path means that the router
# sent our port to us, and that peers were told about it.
LAB=${LAB:-map}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
here=$(cd "$(dirname "$0")" && pwd)
backbone
i=11
for m in bob pcp pmp upnp liar real off; do
  nat gw$m $i symmetric; behind $m gw$m 2
  # What a router does for the ports it maps. The rest of its firewall stays.
  in_ns gw$m iptables -A FORWARD -i eth0 -m conntrack --ctstate DNAT -j ACCEPT
  eval "N_$m=$i"; i=$((i + 1))
done
for m in pcp pmp upnp liar off; do
  eval "n=\$N_$m"; mode=$m; [ $m = off ] && mode=pcp
  background router-$m gw$m python3 "$here/router.py" $mode 192.168.$n.1 198.51.100.$n "$STATE/$m.requests"
done
if command -v miniupnpd >/dev/null; then
  cat >"$STATE/miniupnpd.conf" <<END
ext_ifname=eth0
ext_ip=198.51.100.$N_real
ext_allow_private_ipv4=yes
listening_ip=lan
port=5000
enable_pcp_pmp=yes
enable_upnp=yes
secure_mode=yes
uuid=fc4ec57e-b051-11db-88f8-0060085db3f6
upnp_table_name=miniupnpd
upnp_nat_table_name=miniupnpd
allow 1024-65535 192.168.$N_real.0/24 1024-65535
deny 0-65535 0.0.0.0/0 0-65535
END
  start_real() { background miniupnpd gwreal miniupnpd -d -f "$STATE/miniupnpd.conf" -P "$STATE/miniupnpd.pid"; REAL_PID=$LAST_PID; }
  # The chains of its own nft_init.sh, without the policy that drops the rest.
  in_ns gwreal nft -f - <<'END'
table inet miniupnpd {
  chain forward { type filter hook forward priority 0; policy accept; jump miniupnpd; }
  chain prerouting { type nat hook prerouting priority -100; policy accept; jump prerouting_miniupnpd; }
  chain postrouting { type nat hook postrouting priority 100; policy accept; jump postrouting_miniupnpd; }
  chain miniupnpd { }
  chain prerouting_miniupnpd { }
  chain postrouting_miniupnpd { }
}
END
  start_real
fi
# A node that asks before its router listens hears that nobody is there, and asks again two minutes later.
listens() { in_ns "$1" ss -Hlun | grep -qE ':(5351|1900) '; }
for m in pcp pmp upnp liar off; do wait_for 20 listens gw$m || echo "      the router of $m does not listen"; done
! command -v miniupnpd >/dev/null || wait_for 20 listens gwreal || echo "      miniupnpd does not listen"
mkdir -p "$STATE/off"
echo '{"portMapping": false}' >"$STATE/off/vein.conf"

at=2; for m in pcp pmp upnp liar off bob; do member $m $at; at=$((at + 1)); done
status() { vein_in "$1" status --json | jq -r "$2"; }
mapped() { [ "$(status "$1" .portMapping)" = "$2" ]; } # NAME WHAT
check "PCP: the router picks the port" wait_for 15 mapped pcp "198.51.100.$N_pcp:10797 by PCP"
check "NAT-PMP: when the router knows no PCP" wait_for 15 mapped pmp "198.51.100.$N_pmp:10797 by NAT-PMP"
check "UPnP: when it knows neither" wait_for 15 eval 'status upnp .portMapping | grep -q "^198.51.100.$N_upnp:.* by UPnP$"'
check "and another port, because a neighbour has ours" eval '[ "$(status upnp .mappedEndpoint)" != "198.51.100.$N_upnp:9797" ]'
check "no mapping when it is off" mapped off off
at=2; for m in pcp pmp upnp; do
  check "$m is reached through the mapped port" wait_for 15 pings_to bob 10.77.0.$at direct $m
  at=$((at + 1))
done
check "off is only relayed" eval 'in_ns bob ping -c5 -i0.2 -W2 10.77.0.6 && path_is bob off relayed'
check "vein path says what is known of it, which is that nothing came back" wait_for 20 pings_and off 10.77.0.7 why_is off bob "it is not known why"
check "that port mapping is off here, and would help" eval 'vein_in off path bob | grep "^help " | grep "set portMapping to true in vein.conf here"'
check "and to bob that his router maps none" wait_for 20 eval 'pings_and bob 10.77.0.6 vein_in bob path off | grep "^help " | grep "turn on port mapping (UPnP, NAT-PMP or PCP) in the router here"'
check "with a mapping there is nothing to explain" eval '! vein_in bob path pcp | grep "^why"'
check "off never asked the router" [ ! -s "$STATE/off.requests" ]
check "the liar's node carries on: $(wc -l <"$STATE/liar.requests") answers" eval '[ "$(wc -l <"$STATE/liar.requests")" -gt 1 ] && in_ns bob ping -c3 -i0.2 -W2 10.77.0.5'
check "and believes none of them" [ -z "$(status liar .mappedEndpoint)" ]

if command -v miniupnpd >/dev/null; then
  member real 9
  check "miniupnpd: PCP" wait_for 15 mapped real "198.51.100.$N_real:9797 by PCP"
  check "it is reached through the mapped port" wait_for 15 pings_to bob 10.77.0.9 direct real
  kill "$PID_real"; wait "$PID_real" 2>/dev/null
  check "the mapping is gone after the node" eval '! in_ns gwreal nft list ruleset | grep -q "dport 9797"'
  kill "$REAL_PID"; wait "$REAL_PID" 2>/dev/null
  sed -i 's/enable_pcp_pmp=yes/enable_pcp_pmp=no/' "$STATE/miniupnpd.conf"; start_real
  node real --heart "$HEART"
  check "miniupnpd: UPnP" wait_for 20 mapped real "198.51.100.$N_real:9797 by UPnP"
  check "in the router" eval 'in_ns gwreal nft list ruleset | grep "dport 9797"'
  kill "$PID_real"; wait "$PID_real" 2>/dev/null
  check "and gone again" eval '! in_ns gwreal nft list ruleset | grep -q "dport 9797"'
else echo "      no miniupnpd here: left out"; fi

# ---- Routers that keep an opening until somebody removes it ----
# A laptop that is killed at home and comes back with other addresses. Away is a router with the address of the one at home, and
# strict one that lets nobody remove what leads to another machine.
home=$i away=$((i + 1)) strict=$((i + 2))
nat gwhome $home symmetric; nat gwaway $away symmetric; nat gwstrict $strict symmetric
in_ns gwaway ip addr flush dev lan; in_ns gwaway ip addr add 192.168.$home.1/24 dev lan; LAN_OF[gwaway]=$home
# Or a bridge gets another MAC when something is plugged in, and the others there talk to the old one for a while.
for m in home away strict; do in_ns gw$m ip link set lan address 02:00:00:00:00:01; done
background router-home gwhome python3 "$here/router.py" upnp 192.168.$home.1 198.51.100.$home "$STATE/home.requests"
background router-away gwaway python3 "$here/router.py" upnp 192.168.$home.1 198.51.100.$away "$STATE/away.requests"
background router-strict gwstrict python3 "$here/router.py" strict 192.168.$strict.1 198.51.100.$strict "$STATE/strict.requests"
for m in home away strict; do wait_for 20 listens gw$m || echo "      the router of $m does not listen"; done
behind lap gwhome 2; behind nas gwhome 70
sends() { in_ns "$1" iptables -t nat -S PREROUTING | sed -n 's/.*--dport \([0-9]*\) .*--to-destination \(.*\)/\1 \2/p'; } # GATEWAY: "PORT TO" of each opening
leads() { sends "$1" | grep -qx "$2 $3"; }                       # GATEWAY PORT TO
none_to() { ! sends "$1" | grep -F " $2:"; }                     # GATEWAY ADDRESS
renumber() { # LAN H: another address for the laptop
  in_ns lap ip addr flush dev eth0; in_ns lap ip addr add "192.168.$1.$2/24" dev eth0; in_ns lap ip route add default via "192.168.$1.1"
}
lap_up() { node lap --heart "$HEART"; }
lap_port() { status lap .mappedEndpoint | sed 's/.*://'; }
lap_has() { local p; p=$(lap_port); [ -n "$p" ] && leads "$1" "$p" "$2:9797"; } # GATEWAY ADDRESS
soap() { # MACHINE ACTION ARGUMENTS: what any other program may ask
  in_ns "$1" curl -s -m 5 -H "SOAPAction: \"urn:schemas-upnp-org:service:WANIPConnection:1#$2\"" -d "<$2><NewProtocol>UDP</NewProtocol><NewLeaseDuration>0</NewLeaseDuration>$3</$2>" "http://192.168.$home.1:5000/ctl"
}
open_for() { # MACHINE ITS_ADDRESS PORT INSIDE_PORT NAME
  soap "$1" AddPortMapping "<NewExternalPort>$3</NewExternalPort><NewInternalPort>$4</NewInternalPort><NewInternalClient>$2</NewInternalClient><NewPortMappingDescription>$5</NewPortMappingDescription>" >/dev/null
}
others_stay() { leads gwhome 30000 "$lan.70:9797" && leads gwhome 30001 "$lan.70:80"; }
lan=192.168.$home kept=$STATE/lap/openings.json

open_for nas $lan.70 30000 9797 Vein; open_for nas $lan.70 30001 80 web
lap_up
check "a router that keeps openings forever sends us a port" wait_for 20 lap_has gwhome $lan.2
p=$(lap_port)
check "vein status says so, and which one is ours" eval 'vein_in lap status | grep "router at $lan.1 keeps openings forever. Ours is UDP port $p to $lan.2:9797"'
crash lap
check "after a crash the opening is still there" leads gwhome "$p" $lan.2:9797
renumber $home 3; lap_up
check "back with another address, the node takes the old one away" wait_for 20 none_to gwhome $lan.2
check "and has a new one" wait_for 20 lap_has gwhome $lan.3

p=$(lap_port); crash lap
move lap gwaway 3
# Set up by hand, and as ours in all but the name.
open_for lap $lan.3 9797 9797 "by hand"; open_for lap $lan.3 "$p" 9797 "also by hand"
lap_up
check "on another network, whose router has the same address, it uses what leads to it already" wait_for 20 eval '[ "$(lap_port)" = 9797 ]'
check "and still knows of the opening at home" eval 'vein_in lap status | grep "UDP port $p to $lan.3:9797.* back when it is there"'
kill "$PID_lap"; wait "$PID_lap" 2>/dev/null
check "what somebody else made there is there after the node" eval 'leads gwaway 9797 $lan.3:9797 && leads gwaway $p $lan.3:9797'
move lap gwhome 4; lap_up
check "home again with another address, the old opening goes" wait_for 20 none_to gwhome $lan.3
check "and there is a new one" wait_for 20 lap_has gwhome $lan.4

p=$(lap_port); crash lap
soap nas DeletePortMapping "<NewExternalPort>$p</NewExternalPort>" >/dev/null; open_for nas $lan.70 "$p" 9797 "Vein 000000000000"
renumber $home 5; lap_up
check "a port that another machine has by now" wait_for 20 lap_has gwhome $lan.5
check "stays with it, and is forgotten" eval 'echo "$p"; sends gwhome; cat "$kept"; leads gwhome $p $lan.70:9797 && ! grep -F "\"outside\":$p," "$kept"'

# Whenever it dies, what the router has for it is in the file.
unwritten() { sends gwhome | grep -F " $lan.5:" | while read -r port _; do grep -qF "\"outside\":$port," "$kept" || echo "port $port"; done; }
# First in the moment between the opening and the answer of the router, then at others.
crash lap; bad=""
for _ in 1 2 3; do
  vein_in lap take-back >/dev/null 2>&1; lap_up
  wait_for 5 eval 'sends gwhome | grep -F " $lan.5:"' || bad+="no opening "
  crash lap; bad+=$(unwritten)
done
for t in 0.2 0.5 0.7 0.9 1.1 1.4 1.7; do lap_up; sleep $t; crash lap; sleep 0.1; bad+=$(unwritten); done
check "killed at any moment it leaves no opening that is not written down" eval 'echo "$bad"; [ -z "$bad" ]'

lap_up; wait_for 20 lap_has gwhome $lan.5
refute "take-back leaves a running node alone" vein_in lap take-back
crash lap
in_ns gwhome iptables -I INPUT -i lan -j DROP
from=$SECONDS
refute "take-back fails when the router does not answer" vein_in lap take-back
check "after a short time" [ $((SECONDS - from)) -le 8 ]
in_ns gwhome iptables -D INPUT -i lan -j DROP
check "and takes back what is left when it does" eval 'vein_in lap take-back && none_to gwhome $lan.5 && [ ! -e "$kept" ]'
check "what others made is still there" others_stay

move lap gwstrict 2; lap_up; wait_for 20 lap_has gwstrict 192.168.$strict.2
crash lap; renumber $strict 3; lap_up
check "when the router does not let go of it, the owner hears which one to remove" wait_for 20 eval 'vein_in lap status | grep "problem: .*router at 192.168.$strict.1: UDP port .* to 192.168.$strict.2:9797"'
wait_for 20 lap_has gwstrict 192.168.$strict.3
kill "$PID_lap"; wait "$PID_lap" 2>/dev/null
check "and the one in use goes with the node" none_to gwstrict 192.168.$strict.3

for m in pcp pmp upnp; do eval "p=\$PID_$m"; kill "$p"; wait "$p" 2>/dev/null; done
check "each took its mapping away at the end" eval 'for m in pcp pmp upnp; do tail -1 "$STATE/$m.requests" | grep -q " 0$" || { echo $m; exit 1; }; done'
complete
