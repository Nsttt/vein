#!/bin/bash
# Our noise and session code against the Linux kernel's WireGuard, over a wire between two machines:
# the kernel's end is 10.9.0.1 on wg0, and lab/checks/wireguard's wg_peer is 10.9.0.2 on tun0.
#   blood build wireguard_check.main -o /root/wg-peer
#   VEIN=/root/wg-peer lab/cases/wireguard.sh          about 130 s, because it waits for real rekeys
#   VEIN=/root/wg-peer lab/cases/wireguard.sh speed    about 75 s: userspace peer against kernel to kernel
LAB=${LAB:-wg}; VEIN=${VEIN:-/root/wg-peer}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
umask 077
HERE=$(cd "$(dirname "$0")" && pwd)

# Every pair gets its own keys. The names are kNAME for the kernel's machine and uNAME for ours.
pair() { # NAME [psk]
  local n=$1
  space "k$n"; space "u$n"; wire "k$n" eth0 "u$n" eth0
  in_ns "k$n" ip addr add 192.0.2.1/24 dev eth0
  in_ns "u$n" ip addr add 192.0.2.2/24 dev eth0
  for who in k u; do wg genkey >"$STATE/$who$n.key"; wg pubkey <"$STATE/$who$n.key" >"$STATE/$who$n.pub"; done
  [ "${2:-}" = psk ] && wg genpsk >"$STATE/$n.psk"
  true
}

# Options after the name go to `wg set ... peer KEY`.
kernel_end() { # NAME [wg options]
  local n=$1 psk=(); shift
  [ -f "$STATE/$n.psk" ] && psk=(preshared-key "$STATE/$n.psk")
  in_ns "k$n" ip link add wg0 type wireguard
  in_ns "k$n" wg set wg0 listen-port 51820 private-key "$STATE/k$n.key" \
    peer "$(cat "$STATE/u$n.pub")" "${psk[@]}" allowed-ips 10.9.0.2/32,fd09::2/128 "$@"
  in_ns "k$n" ip addr add 10.9.0.1/24 dev wg0
  in_ns "k$n" ip addr add fd09::1/64 dev wg0 nodad
  in_ns "k$n" ip link set wg0 up
}

our_end() { # NAME [wg_peer options]
  local n=$1 psk=(); shift
  [ -f "$STATE/$n.psk" ] && psk=(--psk "$(cat "$STATE/$n.psk")")
  ip netns exec "$(ns "u$n")" "$VEIN" --name tun0 --address 10.9.0.2/24 --key "$(cat "$STATE/u$n.key")" \
    --peer "$(cat "$STATE/k$n.pub")" "${psk[@]}" "$@" >"$STATE/u$n.log" 2>&1 &
  PIDS+=($!)
  wait_for 5 grep -q ready "$STATE/u$n.log"
  in_ns "u$n" ip addr add fd09::2/64 dev tun0 nodad
}

KERNEL_AT=(--endpoint 192.0.2.1:51820)
OURS_AT=(endpoint 192.0.2.2:51820)

handshake_of() { in_ns "k$1" wg show wg0 latest-handshakes | awk '{print $2}'; }
received_by() { in_ns "k$1" wg show wg0 transfer | awk '{print $2}'; }
said() { grep -qF "$2" "$STATE/u$1.log"; }
times_said() { grep -cF "$2" "$STATE/u$1.log"; }
ping_from() { in_ns "$1" ping -c3 -i0.2 -W3 "$2"; }
fails_to_ping() { ! in_ns "$1" ping -c2 -i0.5 -W1 "$2"; }
no_handshake() { [ "$(handshake_of "$1")" = 0 ]; }
stream() { # CLIENT SERVER ADDRESS SECONDS
  in_ns "$2" iperf3 -s -1 -D >/dev/null
  wait_for 5 in_ns "$2" sh -c 'ss -ltn | grep -q :5201'
  in_ns "$1" timeout $(($4 + 10)) iperf3 -c "$3" -t "$4" -f m
}

# Round trips in ms. The median says more than the mean on a machine that has other work.
round_trips() { # NAME
  in_ns "u$1" ping -c500 -i0.01 10.9.0.1 | grep -oE 'time=[0-9.]+' | cut -d= -f2 | sort -n |
    awk '{t[NR] = $1} END {printf "%d replies, min %s, median %s, 99th percentile %s, max %s ms\n", NR, t[1], t[int((NR + 1) / 2)], t[int(NR * 0.99)], t[NR]}'
}
rate() { stream "$@" >"$STATE/last" 2>&1 && awk '/receiver/ {print $7, $8}' "$STATE/last"; }

speed() {
  pair u; kernel_end u "${OURS_AT[@]}"; our_end u "${KERNEL_AT[@]}"
  # The same two machines with the kernel's WireGuard at both ends.
  pair c; kernel_end c "${OURS_AT[@]}"
  in_ns uc ip link add wg0 type wireguard
  in_ns uc wg set wg0 listen-port 51820 private-key "$STATE/uc.key" peer "$(cat "$STATE/kc.pub")" \
    allowed-ips 10.9.0.1/32 endpoint 192.0.2.1:51820
  in_ns uc ip addr add 10.9.0.2/24 dev wg0; in_ns uc ip link set wg0 up
  check "the userspace peer is up" ping_from uu 10.9.0.1
  check "the kernel peer is up" ping_from uc 10.9.0.1
  local round n
  for round in 1 2 3; do
    echo "round $round, load average $(cut -d' ' -f1 /proc/loadavg)"
    for n in u c; do
      [ $n = u ] && echo "  userspace peer with the kernel" || echo "  kernel with the kernel"
      echo "    ping -c500 -i0.01 10.9.0.1               $(round_trips $n)"
      echo "    sends:    iperf3 -c 10.9.0.1 -t 3 -f m   $(rate u$n k$n 10.9.0.1 3)"
      echo "    receives: iperf3 -c 10.9.0.2 -t 3 -f m   $(rate k$n u$n 10.9.0.2 3)"
    done
  done
}

if [ "${1:-}" = speed ]; then speed; complete; exit; fi

# Two pairs live through a real rekey while the rest runs. The initiator renews its session at 120 s.
pair ro; kernel_end ro; our_end ro "${KERNEL_AT[@]}"
pair rk psk; kernel_end rk "${OURS_AT[@]}"; our_end rk
in_ns uro ping -i0.1 -w127 10.9.0.1 >"$STATE/ro.ping" 2>&1 & RO=$!
in_ns krk ping -i0.1 -w127 10.9.0.2 >"$STATE/rk.ping" 2>&1 & RK=$!
wait_for 5 grep -q ttl "$STATE/ro.ping"; wait_for 5 grep -q ttl "$STATE/rk.ping"
# Packets are in flight both ways at the moment the keys change: about 1900 a second each way.
for n in ro rk; do
  in_ns "k$n" iperf3 -s -1 -D >/dev/null
  wait_for 5 in_ns "k$n" sh -c 'ss -ltn | grep -q :5201'
  in_ns "u$n" iperf3 -c 10.9.0.1 -u -b 20M -l 1300 --bidir -t 125 >"$STATE/$n.udp" 2>&1 & PIDS+=($!); eval "UDP_$n=$!"
done
FIRST_RO=$(handshake_of ro); FIRST_RK=$(handshake_of rk)
# A third pair gets traffic one way only. Unanswered, the kernel would start over after 15 s.
pair q; kernel_end q "${OURS_AT[@]}"
in_ns uq iptables -A OUTPUT -o tun0 -j DROP; in_ns uq ip6tables -A OUTPUT -o tun0 -j DROP
our_end q
in_ns kq ping -i1 -w22 10.9.0.2 >/dev/null 2>&1 & Q=$!

for psk in "" psk; do
  with="without a preshared key"; [ -n "$psk" ] && with="with a preshared key"
  n="o$psk"; pair "$n" $psk; kernel_end "$n"; our_end "$n" "${KERNEL_AT[@]}"
  check "we initiate, $with: ping from our side" ping_from "u$n" 10.9.0.1
  check "  our log agrees" said "$n" "session up, we initiated"
  refute "  the kernel never initiated" said "$n" "answered an initiation"
  refute "  the kernel's latest handshake is set" no_handshake "$n"
  check "  ping from the kernel's side" ping_from "k$n" 10.9.0.2
  n="k$psk"; pair "$n" $psk; kernel_end "$n" "${OURS_AT[@]}"; our_end "$n"
  check "the kernel initiates, $with: ping from its side" ping_from "k$n" 10.9.0.2
  check "  our log agrees" said "$n" "session up, the peer initiated"
  refute "  we never initiated" said "$n" "sent an initiation"
  check "  ping from our side" ping_from "u$n" 10.9.0.1
done
check "IPv6 inside, from our side" ping_from uo fd09::1
check "IPv6 inside, from the kernel's side" ping_from ko fd09::2
check "full 1420-byte packets, no fragmentation" in_ns uo ping -c3 -i0.2 -W3 -M do -s 1392 10.9.0.1
check "TCP from us to the kernel" stream uo ko 10.9.0.1 3
grep receiver "$STATE/last"
check "TCP from the kernel to us" stream ko uo 10.9.0.2 3
grep receiver "$STATE/last"
check "TCP from us to the kernel, preshared key" stream ukpsk kkpsk 10.9.0.1 3
grep receiver "$STATE/last"

pair a; kernel_end a; our_end a "${KERNEL_AT[@]}" --keepalive 1
check "a persistent keepalive opens a session by itself" wait_for 5 said a "session up, we initiated"
A=$(received_by a); AT=$(times_said a "sent a keepalive"); sleep 4.2
B=$(received_by a); BT=$(times_said a "sent a keepalive")
echo "      $((BT - AT)) keepalives sent, the kernel's received count rose by $((B - A)) bytes"
check "the kernel accepts them: 32 bytes counted for each" [ $((BT - AT)) -ge 3 -a $((B - A)) -eq $(((BT - AT) * 32)) ]

wg genpsk >"$STATE/other"
pair w1 psk; kernel_end w1 preshared-key "$STATE/other"; our_end w1 "${KERNEL_AT[@]}"
check "wrong preshared key, we initiate: no ping" fails_to_ping uw1 10.9.0.1
check "  we refuse the kernel's response" said w1 "refused a handshake message: Error.Decrypt"
refute "  no session on our side" said w1 "session up"
check "  no handshake on the kernel's side" no_handshake w1
pair w4 psk; kernel_end w4 "${OURS_AT[@]}" preshared-key "$STATE/other"; our_end w4
check "wrong preshared key, the kernel initiates: no ping" fails_to_ping kw4 10.9.0.2
check "  we did answer" said w4 "answered an initiation"
refute "  the kernel never used the session" said w4 "session up"
check "  no handshake on the kernel's side" no_handshake w4

# We hold the wrong key for the kernel. Its public key is mixed into mac1, so it stays silent.
pair w2; kernel_end w2; cp "$STATE/kw2.pub" "$STATE/right"; wg genkey | wg pubkey >"$STATE/kw2.pub"; our_end w2 "${KERNEL_AT[@]}"
check "wrong public key for the kernel: no ping" fails_to_ping uw2 10.9.0.1
check "  we did try" said w2 "sent an initiation"
refute "  the kernel said nothing" grep -qE "refused|session up|cookie" "$STATE/uw2.log"
check "  no handshake on the kernel's side" no_handshake w2

# The kernel holds the wrong key for us.
pair w3; wg genkey | wg pubkey >"$STATE/uw3.pub"; kernel_end w3 "${OURS_AT[@]}"; our_end w3 "${KERNEL_AT[@]}"
check "wrong public key for us: no ping from our side" fails_to_ping uw3 10.9.0.1
check "  no ping from the kernel's side" fails_to_ping kw3 10.9.0.2
check "  we refuse the kernel's initiation by its mac1" said w3 "refused a handshake message: Error.Mac"
refute "  no session on our side" said w3 "session up"
check "  no handshake on the kernel's side" no_handshake w3

# The kernel asks for cookies while more than 512 handshakes wait, and for a second after that.
pair c; kernel_end c
in_ns uc timeout 40 python3 "$HERE/wireguard_flood.py" "$(cat "$STATE/kc.pub")" 192.0.2.1 51820 21 >"$STATE/flood" 2>&1 & FLOOD=$!
check "a flood puts the kernel under load: it sends cookies" wait_for 5 grep -q "cookie replies" "$STATE/flood"
our_end c "${KERNEL_AT[@]}" --ignore-cookies
in_ns uc ping -i1 -w8 10.9.0.1 >"$STATE/last.ping" 2>&1
check "  without a cookie jar we get cookies" [ "$(times_said c "ignored a cookie")" -ge 2 ]
refute "  and no session" said c "session up"
kill "${PIDS[-1]}"; wait_for 5 bash -c "! ip netns exec $(ns uc) ip link show tun0"
our_end c "${KERNEL_AT[@]}"
check "  with it, the second initiation gets in" in_ns uc ping -c1 -W9 10.9.0.1
check "  the kernel is still under load" bash -c "a=\$(tail -1 $STATE/flood); sleep 0.6; [ \"\$a\" != \"\$(tail -1 $STATE/flood)\" ] && kill -0 $FLOOD"
check "  a cookie was taken, then used" bash -c "tr '\n' ' ' <$STATE/uc.log | grep -qE 'took a cookie .*sent an initiation with a cookie .*session up, we initiated'"
sed 's/^/      /' "$STATE/uc.log"
wait $FLOOD; echo "      flood: $(tail -1 "$STATE/flood")"

pair g; kernel_end g "${OURS_AT[@]}"; our_end g --loaded
check "our CookieGate asks the kernel for a cookie, and it comes back with one" in_ns kg ping -c1 -W9 10.9.0.2
check "  our log agrees" bash -c "tr '\n' ' ' <$STATE/ug.log | grep -qE 'asked for a cookie .*answered an initiation .*session up, the peer initiated'"
sed 's/^/      /' "$STATE/ug.log"

wait $Q
check "one-way traffic: our keepalive after 10 s satisfies the kernel" said q "sent a keepalive"
check "  so it never starts over" [ "$(times_said q "answered an initiation")" = 1 ]
refute "  and neither do we" said q "sent an initiation"

echo "      waiting for the 120 s rekeys"
wait $RO $RK $UDP_ro $UDP_rk
# Datagrams that reached the far machine but found iperf3's own socket buffer full are not the tunnel's loss.
overflowed() { in_ns "$1" nstat -asz UdpRcvbufErrors | awk '/UdpRcvbufErrors/ {print $2}'; }
lost() { grep receiver "$STATE/$1.udp" | grep -F "[$2-C]" | grep -oE '[0-9]+/[0-9]+' | cut -d/ -f1; }
report() { # NAME FIRST
  local now; now=$(handshake_of "$1")
  echo "      latest-handshakes went from $2 to $now, $((now - $2)) s later; $(grep transmitted "$STATE/$1.ping")"
  check "  the kernel has a new handshake" [ "$now" -ge $(($2 + 119)) ]
  check "  no ping was lost" grep -q " 0% packet loss" "$STATE/$1.ping"
  grep receiver "$STATE/$1.udp"
  echo "      lost: $(lost "$1" TX) to the kernel, $(lost "$1" RX) to us; full iperf3 buffers: $(overflowed "k$1"), $(overflowed "u$1")"
  check "  the tunnel lost no UDP datagram to the kernel" [ "$(lost "$1" TX)" = "$(overflowed "k$1")" ]
  check "  nor to us" [ "$(lost "$1" RX)" = "$(overflowed "u$1")" ]
}
check "rekey at 120 s, started by us" [ "$(times_said ro "session up, we initiated")" = 2 ]
report ro "$FIRST_RO"
check "rekey at 120 s, started by the kernel" [ "$(times_said rk "session up, the peer initiated")" = 2 ]
report rk "$FIRST_RK"
complete
