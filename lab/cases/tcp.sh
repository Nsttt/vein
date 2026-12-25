#!/bin/bash
# A network that lets no UDP through: alice joins over TCP, by the heart's port 443, and the pair becomes direct once UDP
# is allowed. Then what strangers can do to the heart's listener.
LAB=${LAB:-tcp}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
internet; public heart 1; public ctl 2
mkdir -p "$STATE/heart"; echo '{"tcpPorts": [443]}' >"$STATE/heart/vein.conf"
HEART="$(key_of heart)@198.51.100.1:9797"
node heart --serve-heart; node ctl --heart "$HEART"
wait_for 5 vein_in ctl status
NET=$(vein_in ctl net new lab 10.77.0.0/24)
nat gw1 11; nat gw2 12
behind alice gw1 2; behind bob gw2 2

# Only the web and nothing else gets out of alice's network.
wall() { for m in "$@"; do in_ns gw1 iptables "$m" FORWARD -i lan -p udp -j DROP; in_ns gw1 iptables "$m" FORWARD -i lan -p tcp ! --dport 443 -j DROP; done; }
wall -I
check "the heart listens for nodes without UDP on its port and on 443" wait_for 10 eval 'listening heart 9797 && listening heart 443'
check "the local API of the heart still answers" vein_in heart status

START=$(seconds)
member alice 1; member bob 2
says() { vein_in "$1" status --json | jq -e "$2"; }
check "alice joins without UDP" has_addresses alice 1
echo "      $(since "$START") s, with bob"
check "she says so" says alice '.tcpFallbackActive and .online'
check "and shows the way" eval 'vein_in alice peers | grep -q "tcp 198.51.100.1:443"'
check "bob uses UDP" eval '! says bob .tcpFallbackActive && [ -z "$(in_ns bob ss -Htn dport = :443 or dport = :9797)" ]'
check "ping" in_ns alice ping -c5 -i0.2 -W3 10.77.0.2
check "full-size frames" in_ns alice ping -c3 -i0.2 -W3 -M do -s 1292 10.77.0.2
check "it goes through the heart" eval 'path_is alice bob relayed && path_is bob alice relayed'
check "vein path tells alice that UDP is blocked at hers" wait_for 15 pings_and alice 10.77.0.2 why_is alice bob "UDP is blocked where this machine is"
check "and bob that it is blocked at alice's" wait_for 15 pings_and bob 10.77.0.1 why_is bob alice "UDP is blocked where alice is"

head -c 8388608 /dev/urandom >"$STATE/sent"
background receiver bob socat -u TCP-LISTEN:7000,reuseaddr "OPEN:$STATE/got,creat,trunc"; RECEIVER=$LAST_PID
wait_for 3 listening bob 7000
START=$(seconds)
in_ns alice timeout 30 socat -u "OPEN:$STATE/sent" TCP:10.77.0.2:7000 && wait "$RECEIVER"
check "8 MB in $(since "$START") s, same checksum" cmp "$STATE/sent" "$STATE/got"

crash heart; node heart --serve-heart
check "the heart restarts, and alice finds it again" wait_for 25 in_ns alice ping -c1 -W1 10.77.0.2

# Strangers. The heart lets one address have 32 connections, and drops those that show no key within 10 s.
public evil 66
cat >"$STATE/strangers.py" <<'P'
import select, socket, sys, time
held = [socket.create_connection(("198.51.100.1", 443), 3) for _ in range(60)]
time.sleep(1)
gone = lambda: sum(1 for s in held if select.select([s], [], [], 0)[0])
early = gone()
# One sends rubbish, one half a packet, one a length that nobody uses.
live = [s for s in held if not select.select([s], [], [], 0)[0]]
for s, junk in zip(live, [b"\x00\x20" + b"A" * 32, b"\x04", b"\xff\xff" + b"B" * 100]): s.sendall(junk)
time.sleep(16)
print(early, gone())
P
in_ns evil python3 "$STATE/strangers.py" >"$STATE/strangers" 2>&1 &
P=$!; PIDS+=($P)
sleep 2
check "alice does not notice 60 connections from one stranger" lossless in_ns alice ping -c40 -i0.2 -W2 10.77.0.2
wait $P
check "28 were turned away and the rest dropped soon: $(cat "$STATE/strangers")" grep -qx '28 60' "$STATE/strangers"

# One whose address the owner of the heart has blocked gets no connection, and loses those it has.
cat >"$STATE/blocked.py" <<'P'
import select, socket, time
s = socket.create_connection(("198.51.100.1", 443), 3)
print("in", flush=True)
start = time.time()
select.select([s], [], [], 8)
print("out", time.time() - start < 7)
try: again = socket.create_connection(("198.51.100.1", 443), 3); again.settimeout(3); print("again", again.recv(1))
except OSError: print("again", b"")
P
background blocked evil python3 "$STATE/blocked.py"; P=$LAST_PID
wait_for 3 grep -q in "$STATE/blocked"
vein_in heart block 198.51.100.64/30 >/dev/null
wait $P
check "a blocked address is cut off over TCP and gets nothing after that: $(xargs <"$STATE/blocked")" [ "$(xargs <"$STATE/blocked")" = "in out True again b" ]
check "alice, who is on TCP too, stays" lossless in_ns alice ping -c5 -i0.2 -W2 10.77.0.2

wall -D
check "UDP is allowed again, and the pair becomes direct" wait_for 30 pings_to alice 10.77.0.2 direct bob
check "both ways" wait_for 5 path_is bob alice direct
check "and there is nothing left to explain" eval 'vein_in alice path bob; vein_in alice path bob | grep -q "is reached directly at 198.51.100.12:" && ! vein_in alice path bob | grep "^why"'
check "the connection goes away" wait_for 15 eval '! says alice .tcpFallbackActive && [ -z "$(in_ns alice ss -Htn state established dport = :443)" ]'
check "ping" lossless in_ns alice ping -c10 -i0.2 -W3 10.77.0.2

background ping alice ping -D -i0.2 10.77.0.2; P=$LAST_PID
sleep 0.5; START=$(seconds)
wall -I
sleep 20
check "UDP is blocked again under a direct pair, and TCP takes over" says alice .tcpFallbackActive
kill -INT $P; wait $P
GAP=$(longest_gap "$STATE/ping" "$START")
# At most 6.5 s by design: docs/SPEC.md, "Hearts over TCP", has the parts. The rest is for a busy machine.
check "silent for $GAP s" awk -v g="$GAP" 'BEGIN { exit !(g > 0 && g < 8) }'
complete
