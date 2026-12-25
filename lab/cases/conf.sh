#!/bin/bash
# vein.conf: a port, a broken file, an interface that must not carry our packets, and the API for other machines.
LAB=${LAB:-conf}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12
behind alice gw1 2; behind bob gw2 2
# A cable between the two that is faster than the internet, as a container network or another VPN would be.
wire alice docker0 bob docker0
in_ns alice ip addr add 172.17.0.1/24 dev docker0; in_ns bob ip addr add 172.17.0.2/24 dev docker0
in_ns net tc qdisc add dev p11 root netem delay 20ms
conf() { mkdir -p "$STATE/$1"; echo "$2" >"$STATE/$1/vein.conf"; } # NAME JSON

conf alice '{"port": 7000}'
member alice 1; member bob 2
says() { vein_in "$1" status --json | jq -e "$2"; }
check "alice uses the port in the file" says alice '.port == 7000 and .problems == []'
check "without a word about interfaces, the cable is used" wait_for 15 eval 'pings_to alice 10.77.0.2 direct bob && vein_in alice peers | grep -q "direct 172.17.0.2:"'

kill "$PID_alice"; wait "$PID_alice" 2>/dev/null
conf alice '{"port": 7000, "interfacePrefixBlacklist": ["dock"]}'
in_ns alice iptables -I OUTPUT -o docker0 -p udp
node alice --heart "$HEART"
wait_for 5 vein_in alice status
check "with the interface ignored, the pair is direct over the internet" wait_for 20 eval 'pings_to alice 10.77.0.2 direct bob && vein_in alice peers | grep -q "direct 198.51.100.12:"'
check "and bob does not reach alice over the cable" wait_for 20 eval 'pings_to bob 10.77.0.1 direct alice && vein_in bob peers | grep -q "direct 198.51.100.11:"'
check "alice sent nothing into the cable" eval '[ "$(in_ns alice iptables -nvxL OUTPUT | awk "/docker0/ {print \$1; exit}")" = 0 ]'

kill "$PID_alice"; wait "$PID_alice" 2>/dev/null
conf alice '{"port": 7000, "tcpFallBack": false}'
node alice --heart "$HEART"
check "a file with an unknown key does not stop the node" wait_for 15 in_ns alice ping -c1 -W1 10.77.0.2
check "the defaults apply" says alice '.port == 9797'
check "and the status names the key" eval 'vein_in alice status | grep -q "^problem: .*vein.conf.*tcpFallBack"'
kill "$PID_alice"; wait "$PID_alice" 2>/dev/null
conf alice '{"port": 7000}'
node alice --heart "$HEART" --port 7001
wait_for 5 vein_in alice status
check "what is typed wins over the file" says alice '.port == 7001'

restart() { kill "$PID_alice"; wait "$PID_alice" 2>/dev/null; conf alice "$1"; node alice --heart "$HEART"; wait_for 5 vein_in alice status; } # JSON
# Asks the API of alice from another machine, with her token for the controller. Prints the body, a space and the status.
ask() { local n=$1 u=$2; shift 2; in_ns "$n" curl -s -m 5 -w ' %{http_code}' -H "X-Vein-Auth: $(cat "$STATE/alice/controllertoken.secret")" "$@" "http://$u"; } # NAME ADDRESS/PATH [curl arguments]
gets() { local want=$1; shift; ask "$@" >"$STATE/got"; grep -qF -- "$want" "$STATE/got" || { cat "$STATE/got"; false; }; } # TEXT NAME ADDRESS/PATH [curl arguments]
restart '{"port": 7000, "apiListen": "172.17.0.1:7100", "allowManagementFrom": ["172.17.0.2"]}'
check "another machine uses the API" gets '"access":"controller"' bob 172.17.0.1:7100/status
check "under any name" gets ' 200' bob 172.17.0.1:7100/controller -H 'Host: vein.example'
check "a machine that is not listed does not, not even this one" wait_for 5 gets ' 403' alice 172.17.0.1:7100/status
check "the token is needed" eval '[ "$(in_ns bob curl -s -m 5 -o /dev/null -w "%{http_code}" -H "X-Vein-Auth: wrong" http://172.17.0.1:7100/status)" = 401 ]'
check "no web page may ask" gets ' 403' bob 172.17.0.1:7100/status -H 'Origin: http://172.17.0.1:7100'
check "nor is there a page" gets ' 403' bob 172.17.0.1:7100/
check "the other port stays closed" fails gets ' 200' bob 172.17.0.1:7000/status
check "there is nothing to report" wait_for 5 says alice '.problems == []'
restart '{"port": 7000, "apiListen": "172.17.0.9:7100", "allowManagementFrom": ["172.17.0.0/24"]}'
check "an address that is not there is a problem to report" wait_for 5 says alice '.problems | length == 1 and (.[0] | contains("172.17.0.9:7100"))'
in_ns alice ip addr add 172.17.0.9/24 dev docker0
check "it listens once the address comes" wait_for 10 gets ' 200' bob 172.17.0.9:7100/status
check "and all is well" wait_for 3 says alice '.problems == []'
restart '{"port": 7000, "apiListen": "172.17.0.1:7100"}'
check "one of the two settings alone is a mistake" wait_for 5 says alice '.port == 9797 and (.problems[0] | contains("allowManagementFrom"))'
check "and opens nothing" fails gets ' 200' bob 172.17.0.1:7100/status
complete
