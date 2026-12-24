#!/bin/bash
# Routers that map ports. Everyone here is behind a NAT that cannot be punched, so a direct path means that the router
# sent our port to us, and that peers were told about it.
LAB=${LAB:-map}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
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

for m in pcp pmp upnp; do eval "p=\$PID_$m"; kill "$p"; wait "$p" 2>/dev/null; done
check "each took its mapping away at the end" eval 'for m in pcp pmp upnp; do tail -1 "$STATE/$m.requests" | grep -q " 0$" || { echo $m; exit 1; }; done'
complete
