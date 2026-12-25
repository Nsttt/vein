#!/bin/bash
# A member with root on its own machine writes raw frames into its interface. Alice and bob must not believe them.
LAB=${LAB:-foe}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
public alice 11; public bob 12; public mallory 13
member alice 1; member bob 2; member mallory 3
check "alice reaches bob" in_ns alice ping -c2 -i0.2 -W3 10.77.0.2
check "mallory reaches both" bash -c "ip netns exec $(ns mallory) ping -c2 -i0.2 -W3 10.77.0.1 && ip netns exec $(ns mallory) ping -c2 -i0.2 -W3 10.77.0.2"

mac_of() { in_ns "$1" cat /sys/class/net/vein0/address; }
v6_of() { in_ns "$1" ip -6 -o addr show dev vein0 scope global | awk '{print $4}' | cut -d/ -f1; }
A=$(mac_of alice); B=$(mac_of bob); M=$(mac_of mallory); B6=$(v6_of bob); A6=$(v6_of alice)

cat >"$STATE/raw.py" <<'P'
import socket, struct, sys
kind, dst, src, a, b = sys.argv[1:6]
mac = lambda t: bytes.fromhex(t.replace(":", ""))
v4, v6 = socket.inet_aton, lambda t: socket.inet_pton(socket.AF_INET6, t)
def total(d):
    d += b"\0" * (len(d) % 2); t = sum(struct.unpack("!%dH" % (len(d) // 2), d))
    while t >> 16: t = (t & 0xffff) + (t >> 16)
    return ~t & 0xffff
def icmp6(s, d, body):
    c = total(s + d + struct.pack("!II", len(body), 58) + body)
    return b"\x60\0\0\0" + struct.pack("!HBB", len(body), 58, 255) + s + d + body[:2] + struct.pack("!H", c) + body[4:]
head = mac(dst) + mac(src)
if kind == "arp":    # a is at src, told to b
    f = head + b"\x08\x06" + struct.pack("!HHBBH", 1, 0x800, 6, 4, 2) + mac(src) + v4(a) + mac(dst) + v4(b)
elif kind == "na":   # the same for IPv6
    f = head + b"\x86\xdd" + icmp6(v6(a), v6(b), b"\x88\0\0\0\x60\0\0\0" + v6(a) + b"\x02\x01" + mac(src))
elif kind == "ra":   # src is the router
    m = mac(src); ll = b"\xfe\x80" + bytes(6) + bytes([m[0] ^ 2]) + m[1:3] + b"\xff\xfe" + m[3:]
    f = b"\x33\x33\0\0\0\x01" + mac(src) + b"\x86\xdd" + icmp6(ll, v6("ff02::1"), b"\x86\0\0\0\x40\0\x07\x08" + bytes(8) + b"\x01\x01" + m)
elif kind.startswith("udp"):  # from a to b port 5353, behind the tags in the name
    u = struct.pack("!HHHH", 999, 5353, 12, 0) + b"evil"
    ip = struct.pack("!BBHHHBBH4s4s", 0x45, 0, 20 + len(u), 1, 0, 64, 17, 0, v4(a), v4(b))
    f = head + bytes.fromhex(kind[3:]) + b"\x08\0" + ip[:10] + struct.pack("!H", total(ip)) + ip[12:] + u
s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW); s.bind(("vein0", 0))
for _ in range(3): s.send(f)
P
raw() { in_ns mallory python3 "$STATE/raw.py" "$@"; sleep 0.3; }
knows() { in_ns alice ip neigh show dev vein0 | grep "^$1 " | grep -q "$2"; }

# Linux keeps an ARP entry for a second before it believes another one.
sleep 1.2
raw arp "$A" "$M" 10.77.0.2 10.77.0.1
refute "alice's ARP entry for bob is not mallory" knows 10.77.0.2 "$M"
in_ns alice ping -6 -c1 -W3 "$B6" >/dev/null
raw na "$A" "$M" "$B6" "$A6"
refute "alice's neighbour entry for bob is not mallory" knows "$B6" "$M"
raw ra "$A" "$M" - -
refute "alice does not take mallory for her IPv6 router" bash -c "ip netns exec $(ns alice) ip -6 route show default | grep vein0"

listen() { in_ns bob timeout 2 python3 -c 'import socket
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.bind(("0.0.0.0",5353)); s.settimeout(1.5); print(s.recvfrom(99))'; }
heard_tagged() { listen & local l=$!; sleep 0.4; raw "udp$1" "$B" "$M" "$2" 10.77.0.2; wait $l; }
check "bob hears mallory's UDP while no rule forbids it" heard_tagged "" 10.77.0.3
refute "bob does not hear mallory speaking as alice" heard_tagged "" 10.77.0.1
echo "drop udp dport 5353" >"$STATE/rules"
check "a rule is set" vein_in ctl net rules "$NET" "$STATE/rules"
sleep 1
for tags in "" 81000000 8100000081000000 88a80000; do
  refute "the rule holds behind tags '$tags'" heard_tagged "$tags" 10.77.0.3
done
check "alice still reaches bob" in_ns alice ping -c2 -i0.2 -W3 10.77.0.2
complete
