#!/bin/bash
# The program around the protocol: every command and its errors, saved state, crashes, bad clients of the control
# socket, lost interfaces, root names that resolve late, and two networks on one node.
LAB=${LAB:-cli}; . "$(dirname "$0")/lib.sh"
tidy() { umount "$STATE/full" 2>/dev/null; rm -rf "/etc/netns/$(ns late)" "/tmp/$LAB-bin" "/tmp/$LAB-user"; finish; }
trap tidy EXIT

# Runs plexus as NAME and checks its exit status, and that it says TEXT.
expect() { # DESCRIPTION STATUS TEXT NAME [plexus arguments]
  local what=$1 want=$2 text=$3 name=$4 got; shift 4
  timeout 40 ip netns exec "$(ns "$name")" "$PLEXUS" --dir "$STATE/$name" "$@" >"$STATE/out" 2>&1; got=$?
  if [ $got -ne "$want" ]; then echo "status $got, not $want" >>"$STATE/out"; check "$what" sh -c "cat '$STATE/out'; false"
  else check "$what" sh -c "grep -qF -- \"\$1\" '$STATE/out' || { cat '$STATE/out'; false; }" _ "$text"; fi
}
no() { ! "$@"; }
same() { [ "$1" = "$2" ] || { echo "$1"; echo "$2"; false; }; }
# FILTER is Python over the parsed value j.
json() { local name=$1 filter=$2; shift 2; plexus_in "$name" "$@" --json | python3 -c "import json,sys; j=json.load(sys.stdin); print($filter)"; }
cpu() { awk '{print $14 + $15}' "/proc/$1/stat"; }
idle() { local a b; a=$(cpu "$1"); sleep 1; b=$(cpu "$1"); echo "$((b - a)) ticks of 100"; [ $((b - a)) -lt 20 ]; }
stop() { local p; eval "p=\$PID_$1"; kill "-${2:-TERM}" "$p"; wait "$p" 2>/dev/null; }
revision() { json ctl "[n['revision'] for n in j if n['id'] == '$NET'][0]" net list; }
seen_revision() { json "$1" "[n['revision'] for n in j if n['id'] == '$NET'][0]" networks; }
up_to_date() { [ "$(revision)" = "$(seen_revision "$1")" ]; }
mode() { stat -c %a "$1"; }

echo "--- Files"
internet; public root 1; public ctl 2; public solo 3
for i in 1 2 3 4; do "$PLEXUS" --dir "$STATE/race" id >"$STATE/race.$i" & P[i]=$!; done; wait "${P[@]}"
check "ids asked for at once agree" same "$(cat "$STATE"/race.? | sort -u | wc -l)" 2
check "the state directory is private" same "$(mode "$STATE/race") $(mode "$STATE/race/identity")" "700 600"
mkdir -m 755 "$STATE/empty"; "$PLEXUS" --dir "$STATE/empty" id >/dev/null
check "an empty directory is made private" same "$(mode "$STATE/empty")" 700
mkdir -m 755 "$STATE/solo"; touch "$STATE/solo/other"
expect "a shared directory with other files is refused" 1 "chmod 700" solo id
check "and left as it was" same "$(mode "$STATE/solo")" 755
rm -r "$STATE/solo"; mkdir -m 700 "$STATE/solo"; echo nonsense >"$STATE/solo/identity"
expect "a damaged identity is refused" 1 "expected 128 hex digits" solo up
rm "$STATE/solo/identity"; printf '# mine\n\nnot-a-root\n' >"$STATE/solo/roots"
expect "a bad line in the roots file is named" 1 "roots, line 3" solo up
rm "$STATE/solo/roots"

echo "--- Without a node"
expect "help" 0 "plexus net new" solo help
expect "no node" 1 "no node is running" solo status
expect "unknown command" 2 'unknown command "frob"' solo frob
expect "unknown option" 2 "unknown option --frob" solo status --frob
expect "missing argument" 2 "usage: plexus join NETWORK" solo join
expect "extra argument" 2 "usage: plexus join NETWORK" solo join a b
expect "option without a value" 2 "--port needs a value" solo up --port
expect "bad port" 2 '"70000" is not a port' solo up --port 70000
expect "bad root" 2 "is not KEY@HOST:PORT" solo up --root nobody@example:1
expect "an option of up elsewhere" 2 "--port only goes with plexus up" solo status --port 1
expect "a misspelt access word" 2 "usage: plexus net new" solo net new n 10.1.0.0/24 opne
expect "a misspelt switch" 2 "usage: plexus net bridge" solo net bridge n m yes
expect "JSON where there is none" 2 "has no --json" solo join x --json

echo "--- A controller and its commands"
ROOT="$(key_of root)@198.51.100.1:9797"
node root --serve-root
node ctl --root "$ROOT"
check "the controller starts" wait_for 5 plexus_in ctl status
expect "a second node in one directory" 1 "another node is already running" ctl up
node solo; wait_for 5 plexus_in solo status
cp -r "$STATE/empty" "$STATE/ctl2"; ip netns exec "$(ns ctl)" "$PLEXUS" --dir "$STATE/ctl2" up >"$STATE/out" 2>&1
check "a port in use" same "$? $(grep -c 'UDP port 9797: cannot bind: Address already in use' "$STATE/out")" "1 1"
expect "a bad subnet" 1 "write the subnet as" ctl net new n 10.1.0.0/33
expect "an unusable subnet" 1 "not in a range" ctl net new n 0.0.0.0/8
expect "a name with control characters" 1 "no control characters" ctl net new "$(printf 'a\033[31m')" 10.1.0.0/24
NET=$(plexus_in ctl net new lab 10.77.0.0/24); NET2=$(plexus_in ctl net new open 10.78.0.0/24 open)
expect "net list" 0 "10.77.0.0/24" ctl net list
expect "net rules of an unknown network" 1 "does not host" ctl net rules nope
expect "allow for a stranger" 1 "it has to ask to join first" ctl net allow lab "$(address_of root)"
expect "allow for nonsense" 1 "is not a node address" ctl net allow lab bob
printf 'accept tcp dport 22\ndrop everything\n' >"$STATE/rules"
expect "a bad rule" 1 "line 2:" ctl net rules lab "$STATE/rules"
expect "a missing rules file" 1 "No such file" ctl net rules lab "$STATE/none"
echo 'drop tcp dport 23' >"$STATE/rules"
expect "set rules" 0 ok ctl net rules lab "$STATE/rules"
expect "show rules" 0 "drop tcp dport 23" ctl net rules lab
expect "join nonsense" 1 "is not a network id" solo join xyz
expect "leave what was not joined" 1 "has not joined" solo leave "$NET"

echo "--- Two networks on one node"
nat gw1 11; behind alice gw1 2; behind bob gw1 3
member alice 1; member bob 2
expect "join twice" 1 "already joined" alice join "$NET"
plexus_in alice join "$NET2" >/dev/null; plexus_in bob join "$NET2" >/dev/null
ip4() { in_ns "$1" ip -4 -o addr show dev "$2" 2>/dev/null | awk '{print $4}' | cut -d/ -f1; }
has_ip() { [ -n "$(ip4 "$1" "$2")" ]; }
check "the second network is up on both" wait_for 10 eval 'has_ip alice plx1 && has_ip bob plx1'
check "ping on the first" in_ns alice ping -c2 -i0.2 -W3 10.77.0.2
check "ping on the second" in_ns alice ping -c2 -i0.2 -W3 "$(ip4 bob plx1)"
for c in id status peers networks; do check "JSON of $c" json alice "len(j)" $c; done
for c in "net list" "net members lab"; do check "JSON of $c" json ctl "len(j)" $c; done
check "JSON names the state" same "$(json alice "[n['state'] + n['error'] for n in j]" networks)" "['ok', 'ok']"
expect "an address that is taken" 1 "taken" ctl net allow lab "$(address_of alice)" 10.77.0.2
expect "an address outside" 1 "outside the subnet" ctl net allow lab "$(address_of alice)" 10.99.0.2
check "leave the first" plexus_in alice leave "$NET"
check "its interface is gone when leave returns" no in_ns alice ip link show plx0
check "the second still works" in_ns alice ping -c2 -i0.2 -W3 "$(ip4 bob plx1)"
stop alice; node alice --root "$ROOT"
check "after a restart it has its old name" wait_for 10 has_ip alice plx1
check "ping again" wait_for 10 in_ns alice ping -c1 -W1 "$(ip4 bob plx1)"
check "join the first again" plexus_in alice join "$NET"
check "with the same address" wait_for 10 in_ns alice ip -4 addr show dev plx0 to 10.77.0.1 up
check "and it works" wait_for 10 in_ns alice ping -c1 -W1 10.77.0.2
expect "deny" 0 ok ctl net deny lab "$(address_of alice)"
check "the interface goes away" wait_for 5 no in_ns alice ip link show plx0
expect "networks says so" 0 "waiting for authorization" alice networks
plexus_in ctl net allow lab "$(address_of alice)" >/dev/null
check "and comes back with its address" wait_for 5 in_ns alice ip -4 addr show dev plx0 to 10.77.0.1 up

echo "--- Many changes"
BOB=$(address_of bob); cp "$STATE/ctl/hosted/$NET.json" "$STATE/old.json"
# A change per call, more than one a second.
for k in $(seq 30); do plexus_in ctl net name lab "$BOB" "bob$k" >/dev/null; done
check "alice follows thirty quick changes" wait_for 5 up_to_date alice

echo "--- Router advertisements"
cat >"$STATE/ra.py" <<'P'
# One router advertisement: prefix 2001:db8:bad::/64 for addresses, router lifetime 1800 s.
import socket, struct, sys
name = sys.argv[1]; mac = bytes.fromhex(open(f"/sys/class/net/{name}/address").read().strip().replace(":", ""))
src = bytes.fromhex("fe80") + bytes(6) + bytes([mac[0] ^ 2]) + mac[1:3] + b"\xff\xfe" + mac[3:]
dst = bytes.fromhex("ff02") + bytes(13) + b"\x01"
ra = struct.pack("!BBHBBHII", 134, 0, 0, 64, 0, 1800, 0, 0) + struct.pack("!BBBBIII", 3, 4, 64, 0xC0, 3600, 3600, 0) + bytes.fromhex("20010db80bad") + bytes(10)
def total(b): return sum(struct.unpack(f"!{len(b) // 2}H", b))
s = total(src + dst + struct.pack("!II", len(ra), 58) + ra)
while s >> 16: s = (s & 0xFFFF) + (s >> 16)
ra = ra[:2] + struct.pack("!H", ~s & 0xFFFF) + ra[4:]
f = bytes.fromhex("333300000001") + mac + b"\x86\xdd" + struct.pack("!IHBB", 6 << 28, len(ra), 58, 255) + src + dst + ra
k = socket.socket(socket.AF_PACKET, socket.SOCK_RAW); k.bind((name, 0)); k.send(f)
P
bad_route() { in_ns alice ip -6 route show default dev plx0 | grep -q 'proto ra'; }
in_ns bob python3 "$STATE/ra.py" plx0; sleep 0.5
check "a member's advertisement is ignored" no bad_route
in_ns alice sysctl -qw net.ipv6.conf.plx0.accept_ra=1; in_ns bob python3 "$STATE/ra.py" plx0
check "(it would be taken with accept_ra on)" wait_for 2 bad_route
in_ns alice sysctl -qw net.ipv6.conf.plx0.accept_ra=0

echo "--- Lost interfaces and permissions"
in_ns alice ip link del plx0
check "a deleted interface does not spin the node" idle "$PID_alice"
check "it is made again" wait_for 5 in_ns alice ip -4 addr show dev plx0 to 10.77.0.1 up
check "and carries traffic" wait_for 5 in_ns alice ping -c1 -W1 10.77.0.2
in_ns alice ip link set plx0 down
check "nor does one that is down" idle "$PID_alice"
in_ns alice ip link set plx0 up
install -m 755 "$PLEXUS" "/tmp/$LAB-bin"; install -d -o 65534 -g 65534 -m 700 "/tmp/$LAB-user"
as_nobody() { in_ns solo setpriv --reuid 65534 --regid 65534 --clear-groups "/tmp/$LAB-bin" --dir "/tmp/$LAB-user" "$@"; }
in_ns solo setpriv --reuid 65534 --regid 65534 --clear-groups "/tmp/$LAB-bin" --dir "/tmp/$LAB-user" up --port 0 --root "$ROOT" >"$STATE/nobody.log" 2>&1 & PIDS+=($!)
wait_for 5 as_nobody status; as_nobody join "$NET2" >/dev/null
check "without permission it says what to do" wait_for 10 grep -q 'no plx0: .*run as root or with CAP_NET_ADMIN' "$STATE/nobody.log"
check "and networks shows it" sh -c "ip netns exec $(ns solo) '$PLEXUS' --dir /tmp/$LAB-user networks | grep 'no interface'"
sleep 6; check "it says it once" same "$(grep -c 'no plx0' "$STATE/nobody.log")" 1
check "another user has no way in" sh -c "ip netns exec $(ns ctl) setpriv --reuid 65534 --regid 65534 --clear-groups /tmp/$LAB-bin --dir '$STATE/ctl' status 2>&1 | grep 'no permission'"

echo "--- Bad clients of the control socket"
SOCK=$STATE/ctl/control.sock
talk() { timeout 20 python3 - "$SOCK" "$@"; }
check "malformed requests get an answer" talk <<'P'
import json, os, socket, sys
for bad in [b"\n", b"{}\n", b"[" * 100000 + b"\n", b'{"words":[' + b"[" * 100000 + b"\n", b'{"words":1,"json":false}\n', b"\xff\xfe\x00\n",
            b'{"words":[],"json":false}\n', b'{"words":["net"],"json":false}\n', b'{"words":["net","rules"],"json":false}\n',
            b'{"words":["up"],"json":false}\n', b'{"words":["id"],"json":true}\n', b'{"words":["\\u0000"],"json":false}\n',
            b"a" * 300000] + [os.urandom(200).replace(b"\n", b"") + b"\n" for _ in range(200)]:
    s = socket.socket(socket.AF_UNIX); s.connect(sys.argv[1]); s.settimeout(5)
    try: s.sendall(bad)
    except BrokenPipeError: pass
    got = b""
    while True:
        try: more = s.recv(65536)
        except ConnectionResetError: break
        if not more: break
        got += more
    assert json.loads(got)["code"] in (1, 2), (bad[:40], got)
P
talk <<'P' &
import socket, sys, time
held = []
for i in range(16):
    s = socket.socket(socket.AF_UNIX); s.connect(sys.argv[1]); s.send(b'{"wor'); held.append(s)
time.sleep(4)
P
IDLERS=$!; sleep 0.5
expect "sixteen idle clients: the next is told to wait" 1 "busy with other commands" ctl status
wait $IDLERS
check "and served once they are gone" wait_for 7 plexus_in ctl status
# Two thousand applicants make an answer larger than a socket buffer.
stop ctl
python3 - "$STATE/ctl/hosted/$NET.json" <<'P'
import json, os, sys
def b32(b):
    n = int.from_bytes(b, "big") << (-len(b) * 8 % 5)
    return "".join("0123456789abcdefghjkmnpqrstvwxyz"[n >> 5 * i & 31] for i in reversed(range((len(b) * 8 + 4) // 5)))
f = json.load(open(sys.argv[1]))
for i in range(2000): f["applicants"].append(dict(key=b32(os.urandom(31) + b"\x01" + os.urandom(32)), name='"' * 60, v4=0, bridge=False, authorized=False, asked_at=1))
json.dump(f, open(sys.argv[1], "w"))
P
node ctl --root "$ROOT"; wait_for 5 plexus_in ctl status
talk "$NET" <<'P' &
import json, socket, sys, time
s = socket.socket(socket.AF_UNIX); s.connect(sys.argv[1])
s.sendall(json.dumps(dict(words=["net", "members", sys.argv[2]], json=True)).encode() + b"\n"); time.sleep(3)
got = b""
while True:
    more = s.recv(65536)
    if not more: break
    got += more
open(sys.argv[1] + ".len", "w").write(str(len(json.loads(json.loads(got)["text"]))))
P
SLOW=$!; sleep 0.5
check "a client that does not read holds up nobody" timeout 1 ip netns exec "$(ns ctl)" "$PLEXUS" --dir "$STATE/ctl" status
wait $SLOW
check "and still gets its whole answer" same "$(cat "$SOCK.len")" 2002
prlimit --pid "$PID_ctl" --nofile=8:8
timeout 5 python3 -c "
import socket, time
c = [socket.socket(socket.AF_UNIX) for _ in range(6)]
for s in c: s.connect('$SOCK')
time.sleep(2.5)" & HOARD=$!
sleep 0.3; check "running out of descriptors does not spin the node" idle "$PID_ctl"
wait $HOARD; prlimit --pid "$PID_ctl" --nofile=1024:1024
check "and it listens again" wait_for 7 plexus_in ctl status

echo "--- Crashes of the controller"
before=$(revision); worst=ok
for i in 1 2 3 4 5 6; do
  (for k in 1 2 3 4 5 6 7 8; do plexus_in ctl net name lab "$BOB" "bob$i$k" >/dev/null 2>&1; done) & CHANGER=$!
  sleep "0.0$((i * 2))"; stop ctl KILL; wait $CHANGER
  node ctl --root "$ROOT"; wait_for 5 plexus_in ctl status || worst="no start in round $i"
  now=$(revision); [ "$now" -ge "$before" ] && [ "$now" -ge "$(seen_revision alice)" ] || worst="round $i: $now after $before"
  before=$now
done
check "killed during changes, its revision never goes back" same "$worst" ok
stop ctl; cp "$STATE/old.json" "$STATE/ctl/hosted/$NET.json"; node ctl --root "$ROOT"; wait_for 5 plexus_in ctl status
check "an old backup is behind the members" [ "$(revision)" -lt "$(seen_revision alice)" ]
plexus_in ctl net name lab "$BOB" robert >/dev/null
# Alice has to notice that her session is dead, open a new one, and reach her next poll.
check "and they follow it after one change" wait_for 90 up_to_date alice
mkdir "$STATE/full"; mount -t tmpfs -o size=128k,mode=700 none "$STATE/full"; public full 9; node full --root "$ROOT"
wait_for 5 plexus_in full status; plexus_in full net new tiny 10.5.0.0/24 >/dev/null
dd if=/dev/zero of="$STATE/full/fill" bs=1k 2>/dev/null
expect "a full disk fails the command" 1 "No space left" full net rules tiny "$STATE/rules"
expect "a full disk fails net new" 1 "No space left" full net new more 10.6.0.0/24
check "and nothing changed" same "$(plexus_in full net rules tiny)$(json full "len(j)" net list)" 1
rm "$STATE/full/fill"
expect "with room again it works" 0 ok full net rules tiny "$STATE/rules"
stop full; cp "$STATE/empty/identity" "$STATE/full/identity"
expect "hosted networks of another identity are refused" 1 "made by another identity" full up --port 0
echo "{" >"$STATE/full/hosted/$(ls "$STATE/full/hosted" | head -1)"
expect "a damaged hosted network is an error" 1 "not a saved network" full up --port 0

echo "--- Signals"
for s in TERM INT HUP; do
  stop alice $s; code=$?
  check "$s leaves no socket and no interface" eval '[ ! -e "$STATE/alice/control.sock" ] && ! in_ns alice ip link show plx0'
  node alice --root "$ROOT"; wait_for 5 plexus_in alice status
done
stop alice KILL; node alice --root "$ROOT"
check "it starts again after a kill" wait_for 5 plexus_in alice status

echo "--- Roots that cannot be reached, and names that resolve late"
mkdir -p "/etc/netns/$(ns late)"; space late; plug late 5
printf 'nameserver 198.51.100.99\noptions timeout:1 attempts:1\n' >"/etc/netns/$(ns late)/resolv.conf"
echo '127.0.0.1 localhost' >"/etc/netns/$(ns late)/hosts"
node late --root "${ROOT%@*}@root.lab:9797"
check "a node starts at once without its root" wait_for 1 plexus_in late status
expect "and says it has none" 0 "roots up  0 of 1" late status
plexus_in late join "$NET2" >/dev/null
check "it says the name does not resolve" wait_for 5 grep -q 'cannot find root root.lab yet' "$STATE/late.log"
expect "networks says what it waits for" 0 "looking for the controller" late networks
echo '198.51.100.1 root.lab' >>"/etc/netns/$(ns late)/hosts"
check "the name resolves later and the network comes up" wait_for 20 has_ip late plx0
sed -i '/root.lab/d' "/etc/netns/$(ns late)/hosts"; stop late; node late --root "${ROOT%@*}@root.lab:9797"
looking() { CHILD=$(pgrep -P "$PID_late"); }
check "a lookup runs in a second copy" wait_for 3 looking
stop late KILL; node late --root "${ROOT%@*}@root.lab:9797"
check "which does not hold the directory of a killed node" wait_for 1 plexus_in late status
wait_for 12 looking; stop late
check "and does not outlive one that stops" sh -c '[ -n "$1" ] && ! kill -0 "$1"' _ "$CHILD"
in_ns root ip link set eth0 down; stop bob; node bob --root "$ROOT"
check "with the root gone, a restarted node keeps its interfaces" wait_for 5 has_ip bob plx0
expect "and says no root answers" 0 "roots up  0 of 1" bob status
complete
