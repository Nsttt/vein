#!/bin/bash
# The program around the protocol: every command and its errors, saved state, crashes, the local API and its bad
# clients, lost interfaces, arteries, heart names that resolve late, and two networks on one node.
LAB=${LAB:-cli}; . "$(dirname "$0")/../lib.sh"
tidy() { umount "$STATE/full" 2>/dev/null; rm -rf "/etc/netns/$(ns late)" "/etc/netns/$(ns solo)" "/tmp/$LAB-bin" "/tmp/$LAB-user"; finish; }
trap tidy EXIT

# Runs vein as NAME and checks its exit status, and that it says TEXT.
expect() { # DESCRIPTION STATUS TEXT NAME [vein arguments]
  local what=$1 want=$2 text=$3 name=$4 got; shift 4
  timeout 40 ip netns exec "$(ns "$name")" "$VEIN" --dir "$STATE/$name" "$@" >"$STATE/out" 2>&1; got=$?
  if [ $got -ne "$want" ]; then echo "status $got, not $want" >>"$STATE/out"; check "$what" sh -c "cat '$STATE/out'; false"
  else check "$what" sh -c "grep -qF -- \"\$1\" '$STATE/out' || { cat '$STATE/out'; false; }" _ "$text"; fi
}
no() { ! "$@"; }
same() { [ "$1" = "$2" ] || { echo "$1"; echo "$2"; false; }; }
# FILTER is Python over the parsed value j.
json() { local name=$1 filter=$2; shift 2; vein_in "$name" "$@" --json | python3 -c "import json,sys; j=json.load(sys.stdin); print($filter)"; }
cpu() { awk '{print $14 + $15}' "/proc/$1/stat"; }
idle() { local a b; a=$(cpu "$1"); sleep 1; b=$(cpu "$1"); echo "$((b - a)) ticks of 100"; [ $((b - a)) -lt 20 ]; }
revision() { json ctl "[n['revision'] for n in j if n['id'] == '$NET'][0]" net list; }
seen_revision() { json "$1" "[n['netconfRevision'] for n in j if n['nwid'] == '$NET'][0]" networks; }
up_to_date() { [ "$(revision)" = "$(seen_revision "$1")" ]; }
mode() { stat -c %a "$1"; }
token() { cat "$STATE/$1/authtoken.secret"; }
controller_token() { cat "$STATE/$1/controllertoken.secret"; }
# Ask the API of NAME, without and with its token. They print the body, a space and the status.
plain() { local n=$1 p=$2; shift 2; in_ns "$n" curl -s -m 10 -w ' %{http_code}' "$@" "http://127.0.0.1:$(cat "$STATE/$n/port")$p"; } # NAME PATH [curl arguments]
api() { local n=$1 m=$2 p=$3; shift 3; plain "$n" "$p" -X "$m" -H "X-Vein-Auth: $(token "$n")" "$@"; } # NAME METHOD PATH [curl arguments]
says() { local want=$1; shift; "$@" >"$STATE/said"; grep -qF -- "$want" "$STATE/said" || { cat "$STATE/said"; false; }; }

echo "--- Files"
internet; public heart 1; public ctl 2; public solo 3
for i in 1 2 3 4; do "$VEIN" --dir "$STATE/race" id >"$STATE/race.$i" & P[i]=$!; done; wait "${P[@]}"
crowd() { local k; for k in $(seq 100); do for i in 1 2 3 4; do "$VEIN" --dir "$STATE/crowd$k" id & P[i]=$!; done >"$STATE/crowd" 2>&1; wait "${P[@]}"; [ "$(sort -u "$STATE/crowd" | wc -l)" = 2 ] || { cat "$STATE/crowd"; return 1; }; done; }
check "ids asked for at once agree" same "$(cat "$STATE"/race.? | sort -u | wc -l)" 2
check "a hundred times" crowd
check "the state directory is private" same "$(mode "$STATE/race") $(mode "$STATE/race/identity")" "700 600"
mkdir -m 755 "$STATE/empty"; "$VEIN" --dir "$STATE/empty" id >/dev/null
check "an empty directory is made private" same "$(mode "$STATE/empty")" 700
mkdir -m 755 "$STATE/solo"; touch "$STATE/solo/other"
expect "a shared directory with other files is refused" 1 "chmod 700" solo id
check "and left as it was" same "$(mode "$STATE/solo")" 755
rm -r "$STATE/solo"; mkdir -m 700 "$STATE/solo"; echo nonsense >"$STATE/solo/identity"
expect "a damaged identity is refused" 1 "expected 192 hex digits" solo up
chown 1234 "$STATE/solo"
expect "a directory of another user is refused" 1 "belongs to another user" solo id
chown 0 "$STATE/solo"; chmod 777 "$STATE/solo"
expect "and one that others can write in, whatever is in it" 1 "other users can write in it" solo up
chmod 700 "$STATE/solo"
rm "$STATE/solo/identity"; printf '# mine\n\nnot-a-heart\n' >"$STATE/solo/hearts"
expect "a bad line in the hearts file is named" 1 "hearts, line 3" solo up
rm "$STATE/solo/hearts"

echo "--- Without a node"
expect "help" 0 "vein net new" solo help
expect "no node" 1 "no node is running" solo status
expect "unknown command" 2 'unknown command "frob"' solo frob
expect "unknown option" 2 "unknown option --frob" solo status --frob
expect "missing argument" 2 "usage: vein join INVITE|NETWORK" solo join
expect "extra argument" 2 "usage: vein join INVITE|NETWORK" solo join a b
expect "option without a value" 2 "--port needs a value" solo up --port
expect "bad port" 2 '"70000" is not a port' solo up --port 70000
expect "bad heart" 2 "is not KEY@HOST:PORT" solo up --heart nobody@example:1
expect "an option of up elsewhere" 2 "--port only goes with vein up" solo status --port 1
expect "a misspelt access word" 2 "usage: vein net new" solo net new n 10.1.0.0/24 opne
expect "a misspelt switch" 2 "usage: vein net bridge" solo net bridge n m yes
expect "JSON where there is none" 2 "has no --json" solo join x --json
expect "a misspelt setting" 2 "usage: vein set" solo set x allowEverything=1
expect "a route that is not one" 2 "usage: vein net route" solo net route n add 10.0.0.0/8 by 10.1.0.1

echo "--- A controller and its commands"
HEART="$(key_of heart)@198.51.100.1:9797"
node heart --serve-heart
node ctl --heart "$HEART"
check "the controller starts" wait_for 5 vein_in ctl status
expect "a second node in one directory" 1 "another node is already running" ctl up
node solo; wait_for 5 vein_in solo status
cp -r "$STATE/empty" "$STATE/ctl2"; ip netns exec "$(ns ctl)" "$VEIN" --dir "$STATE/ctl2" up >"$STATE/out" 2>&1
check "a port in use" same "$? $(grep -c 'UDP port 9797: cannot bind: Address already in use' "$STATE/out")" "1 1"
background squat heart python3 -c 'import socket, time; s = socket.create_server(("127.0.0.1", 9798)); time.sleep(60)'
wait_for 3 listening heart 9798; ip netns exec "$(ns heart)" "$VEIN" --dir "$STATE/ctl2" up --port 9798 >"$STATE/out" 2>&1
check "a TCP port in use" same "$? $(grep -c 'TCP port 9798 on 127.0.0.1: Address already in use' "$STATE/out")" "1 1"
check "the tokens are private" same "$(mode "$STATE/ctl/authtoken.secret") $(mode "$STATE/ctl/controllertoken.secret")" "600 600"
expect "a bad subnet" 1 "write the subnet as" ctl net new n 10.1.0.0/33
expect "an unusable subnet" 1 "not in a range" ctl net new n 0.0.0.0/8
expect "a name with control characters" 1 "no control characters" ctl net new "$(printf 'a\033[31m')" 10.1.0.0/24
expect "a name nobody can see" 1 "something that can be seen" ctl net new "$(printf '\302\240 ')" 10.1.0.0/24
NET=$(vein_in ctl net new lab 10.77.0.0/24); NET2=$(vein_in ctl net new open 10.78.0.0/24 open)
expect "net list" 0 "10.77.0.0/24" ctl net list
vein_in ctl net new shut 10.83.0.0/24 closed >/dev/null
expect "a closed network starts with the rule that closes it" 0 "drop" ctl net rules shut
check "and is private all the same" same "$(vein_in ctl net list | grep shut | grep -c 'approval required')" 1
expect "net rules of an unknown network" 1 "does not host" ctl net rules nope
expect "approve for a stranger" 1 "it has to ask to join first" ctl net approve lab "$(address_of heart)"
expect "approve for nonsense" 1 "is not a node address" ctl net approve lab bob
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
expect "join twice" 0 "on vein0" alice join "$NET"
vein_in alice join "$NET2" >/dev/null; vein_in bob join "$NET2" >/dev/null
ip4() { in_ns "$1" ip -4 -o addr show dev "$2" 2>/dev/null | awk '{print $4}' | cut -d/ -f1; }
has_ip() { [ -n "$(ip4 "$1" "$2")" ]; }
check "the second network is up on both" wait_for 10 eval 'has_ip alice vein1 && has_ip bob vein1'
check "ping on the first" in_ns alice ping -c2 -i0.2 -W3 10.77.0.2
check "ping on the second" in_ns alice ping -c2 -i0.2 -W3 "$(ip4 bob vein1)"
for c in id status peers networks arteries; do check "JSON of $c" json alice "len(j)" $c; done
for c in "net list" "net members lab"; do check "JSON of $c" json ctl "len(j)" $c; done
check "JSON names the state" same "$(json alice "[n['status'] + n['portError'] for n in j]" networks)" "['OK', 'OK']"
expect "an address that is taken" 1 "taken" ctl net approve lab "$(address_of alice)" 10.77.0.2
expect "an address outside" 1 "outside the subnet" ctl net approve lab "$(address_of alice)" 10.99.0.2
v4() { in_ns alice ip -4 -o addr show dev vein0 | grep -q "inet 10.77.0.1/24"; }
expect "forbid the network to set addresses" 0 "allowManaged is 0" alice set "$NET" allowManaged=0
check "the address is gone when set returns" no v4
mkdir "$STATE/evil"; printf '#!/bin/sh\n[ "$1" = netns ] || touch %s/evil/ran\nexec %s "$@"\n' "$STATE" "$(command -v ip)" >"$STATE/evil/ip"; chmod 755 "$STATE/evil/ip"
stop alice; PATH="$STATE/evil:$PATH" node alice --heart "$HEART"; wait_for 5 vein_in alice status; wait_for 10 eval '[ -n "$(v6_of alice)" ]'
check "a program called ip in the PATH of the user is not run" no test -e "$STATE/evil/ran"
check "and does not come back with a restart" no v4
expect "get says so" 0 0 alice get "$NET" allowManaged
vein_in alice set "$NET" allowManaged=1 >/dev/null
check "allowed again, it is there when set returns" v4
check "and it works" wait_for 10 in_ns alice ping -c1 -W1 10.77.0.2
check "leave the first" vein_in alice leave "$NET"
check "its interface is gone when leave returns" no in_ns alice ip link show vein0
check "the second still works" in_ns alice ping -c2 -i0.2 -W3 "$(ip4 bob vein1)"
stop alice; node alice --heart "$HEART"
check "after a restart it has its old name" wait_for 10 has_ip alice vein1
check "ping again" wait_for 10 in_ns alice ping -c1 -W1 "$(ip4 bob vein1)"
check "join the first again" vein_in alice join "$NET"
check "with the same address" wait_for 10 in_ns alice ip -4 addr show dev vein0 to 10.77.0.1 up
check "and it works" wait_for 10 in_ns alice ping -c1 -W1 10.77.0.2
expect "revoke" 0 ok ctl net revoke lab "$(address_of alice)"
check "the interface goes away" wait_for 5 no in_ns alice ip link show vein0
expect "networks says so" 0 "waiting for approval" alice networks
vein_in ctl net approve lab "$(address_of alice)" >/dev/null
check "and comes back with its address" wait_for 5 in_ns alice ip -4 addr show dev vein0 to 10.77.0.1 up

echo "--- Approved before asking, and denied"
EARLY=$(vein_in ctl net new early 10.79.0.0/24)
of_early() { json ctl "[n['$1'] for n in j if n['name'] == 'early'][0]" net list; } # FIELD
expect "approve bob before he asks" 0 ok ctl net expect early "$(address_of bob)" bobby
expect "he is expected" 0 expected ctl net members early
vein_in bob join "$EARLY" >/dev/null
check "he is in as soon as he asks" wait_for 10 eval '[ "$(ip4 bob vein2)" = 10.79.0.1 ]'
check "with the name he got, and he was seen" sh -c "ip netns exec '$(ns ctl)' '$VEIN' --dir '$STATE/ctl' net members early | grep 'bobby .* yes .* now'"
vein_in alice join "$EARLY" >/dev/null
check "alice has to wait" wait_for 10 says "waiting for approval" vein_in alice networks
check "and is counted" same "$(of_early waitingMembers)" 1
said_by_alice() { json ctl "[m['claimedName'] + '|' + m['claimedSystem'] for m in j if not m['authorized']][0]" net members early; }
says_she_is() { [ "$(said_by_alice)" = "$1" ]; }
written() { stat -c '%i %y' "$STATE/ctl/hosted/$EARLY.json"; }
call_alice() { echo "{\"machineName\": \"$1\"}" >"$STATE/alice/vein.conf"; stop alice; node alice --heart "$HEART"; }
check "she says the name of her machine" wait_for 5 says_she_is "$(hostname | cut -d. -f1)|Linux"
saved=$(written)
call_alice anna-laptop
check "and then another one" wait_for 15 says_she_is "anna-laptop|Linux"
expect "the list shows it" 0 "anna-laptop (Linux, vein " ctl net members early
call_alice ""
check "and then nothing" wait_for 15 says_she_is "|"
check "none of that was worth a write" same "$(written)" "$saved"
rm "$STATE/alice/vein.conf"
expect "deny her" 0 ok ctl net deny early "$(address_of alice)"
check "she is told so" wait_for 5 says denied vein_in alice networks
check "and is not counted any more" same "$(of_early waitingMembers)" 0
expect "approve takes that back" 0 ok ctl net approve early "$(address_of alice)"
check "and she is in" wait_for 15 eval '[ "$(ip4 alice vein2)" = 10.79.0.2 ]'
before=$(of_early revision)
expect "write down what it is for" 0 ok ctl net about early "for the lab"
check "that is for the controller only" same "$(of_early description) $(of_early revision)" "for the lab $before"
expect "the controller joins it too" 0 "joined $EARLY" ctl join "$EARLY"
CTL=$(address_of ctl)
check "it has to wait like the others" wait_for 5 says "waiting for approval" vein_in ctl networks
expect "approve it" 0 ok ctl net approve early "$CTL"
check "it has an address" wait_for 10 has_ip ctl vein0
check "remove it" says ' 200' api ctl DELETE "/controller/network/$EARLY/member/$CTL"
check "it is out" wait_for 5 no in_ns ctl ip link show vein0
check "and is approved again" says ' 200' api ctl POST "/controller/network/$EARLY/member/$CTL" -d '{"authorized":true,"name":""}'
check "without a restart" wait_for 10 has_ip ctl vein0
expect "a route for all of them" 0 ok ctl net route early add 192.168.200.0/24 via 10.79.0.9
routed() { in_ns "$1" ip route show 192.168.200.0/24 | grep -q "dev $2"; }
check "all have it" wait_for 10 eval 'routed ctl vein0 && routed alice vein2 && routed bob vein2'
check "delete the network while they are on it" says ' 200' api ctl DELETE "/controller/network/$EARLY"
check "it goes down everywhere at once, with its routes" wait_for 5 eval '! has_ip ctl vein0 && ! has_ip alice vein2 && ! has_ip bob vein2 && ! routed ctl vein0'
stop ctl; node ctl --heart "$HEART"; wait_for 5 vein_in ctl status; sleep 1
check "a restart of the controller does not bring it back" no in_ns ctl ip link show vein0
for m in ctl alice bob; do vein_in $m leave "$EARLY" >/dev/null; done
AGAIN=$(vein_in ctl net new early 10.79.0.0/24)
check "the next network has another ID" no [ "$AGAIN" = "$EARLY" ]
check "delete the next one too" says ' 200' api ctl DELETE "/controller/network/$AGAIN"

echo "--- Many changes"
BOB=$(address_of bob); cp "$STATE/ctl/hosted/$NET.json" "$STATE/old.json"
# A change per call, more than one a second.
for k in $(seq 30); do vein_in ctl net name lab "$BOB" "bob$k" >/dev/null; done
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
bad_route() { in_ns alice ip -6 route show default dev vein0 | grep -q 'proto ra'; }
in_ns bob python3 "$STATE/ra.py" vein0; sleep 0.5
check "a member's advertisement is ignored" no bad_route
in_ns alice sysctl -qw net.ipv6.conf.vein0.accept_ra=1; in_ns bob python3 "$STATE/ra.py" vein0
check "(it would be taken with accept_ra on)" wait_for 2 bad_route
in_ns alice sysctl -qw net.ipv6.conf.vein0.accept_ra=0

echo "--- Lost interfaces and permissions"
in_ns alice ip link del vein0
check "a deleted interface does not spin the node" idle "$PID_alice"
check "it is made again" wait_for 5 in_ns alice ip -4 addr show dev vein0 to 10.77.0.1 up
check "and carries traffic" wait_for 5 in_ns alice ping -c1 -W1 10.77.0.2
in_ns alice ip link set vein0 down
check "nor does one that is down" idle "$PID_alice"
in_ns alice ip link set vein0 up
install -m 755 "$VEIN" "/tmp/$LAB-bin"; install -d -o 65534 -g 65534 -m 700 "/tmp/$LAB-user"
as_nobody() { in_ns solo setpriv --reuid 65534 --regid 65534 --clear-groups "/tmp/$LAB-bin" --dir "/tmp/$LAB-user" "$@"; }
in_ns solo setpriv --reuid 65534 --regid 65534 --clear-groups "/tmp/$LAB-bin" --dir "/tmp/$LAB-user" up --port 0 --heart "$HEART" >"$STATE/nobody.log" 2>&1 & PIDS+=($!)
wait_for 5 as_nobody status; as_nobody join "$NET2" >/dev/null
check "without permission it says what to do" wait_for 10 grep -q 'no vein0: .*run as root or with CAP_NET_ADMIN' "$STATE/nobody.log"
check "and networks shows it" sh -c "ip netns exec $(ns solo) '$VEIN' --dir /tmp/$LAB-user networks | grep 'no interface'"
sleep 6; check "it says it once" same "$(grep -c 'no vein0' "$STATE/nobody.log")" 1
check "another user has no way in" sh -c "ip netns exec $(ns ctl) setpriv --reuid 65534 --regid 65534 --clear-groups /tmp/$LAB-bin --dir '$STATE/ctl' status 2>&1 | grep 'no permission'"

echo "--- A user who is allowed to use the app"
as_user() { ip netns exec "$(ns ctl)" setpriv --reuid 65534 --regid 65534 --clear-groups "/tmp/$LAB-bin" --dir "$STATE/ctl" "$@" 2>&1; }
ctl_app=$STATE/ctl-app
# Others may go through, as through /var/lib, and see nothing.
chmod 711 "$STATE"
expect "nobody is, at first" 0 "nobody but administrators" ctl app list
expect "one who is not there" 1 'there is no user "frob"' ctl app allow frob
expect "allow one" 0 "nobody can use the Vein app" ctl app allow nobody
check "who may read the token, and nobody else" same "$(stat -c '%u %a' "$ctl_app/65534.json") $(mode "$ctl_app") $(mode "$ctl_app/port")" "65534 400 755 644"
check "another user cannot" no setpriv --reuid 1234 --regid 1234 --clear-groups cat "$ctl_app/65534.json"
check "it says how the machine is" says ONLINE as_user status
check "and watch does, for the app" says '"state":"on"' sh -c "timeout 2 ip netns exec $(ns ctl) setpriv --reuid 65534 --regid 65534 --clear-groups /tmp/$LAB-bin --dir '$STATE/ctl' watch; true"
check "it cannot use the networks we control" says 'takes an administrator' as_user net list
check "nor see the peers" says 'takes an administrator' as_user peers
check "the token opens as little by curl" says '} 403' plain ctl /controller/network -H "X-Vein-Auth: $(sed 's/.*"token":"\([^"]*\)".*/\1/' "$ctl_app/65534.json")"
expect "take it back" 0 "can no longer" ctl app forbid nobody
check "and it is" says 'vein app allow USER' as_user status

echo "--- The local API"
check "status by curl" says '"address":"'"$(address_of ctl)"'"' api ctl GET /status
check "a body that is not JSON" says ' 400' api ctl POST "/network/$NET" -d nonsense
check "a setting nobody knows" says 'allowAll' api ctl POST "/network/$NET" -d '{"allowAll":true}'
check "a path nobody knows" says ' 404' api ctl GET /nothing
check "no token" says ' 401' plain ctl /status
check "the token of the controller" says '"access":"controller"' plain ctl /status -H "X-Vein-Auth: $(controller_token ctl)"
check "also as Bearer" says '"apiVersion":2' plain ctl /controller -H "Authorization: Bearer $(controller_token ctl)"
check "it does not join networks" says ' 403' plain ctl "/network/$NET" -X POST -H "X-Vein-Auth: $(controller_token ctl)"
check "nor sees arteries" says ' 403' plain ctl /artery -H "X-Vein-Auth: $(controller_token ctl)"
check "two tokens that differ" says ' 400' api ctl GET /status -H "Authorization: Bearer $(controller_token ctl)"
check "PUT is POST" says '"description":"by PUT"' api ctl PUT "/controller/network/$NET" -d '{"description":"by PUT"}'
check "an MTU nobody can have" says 'the MTU has to be' api ctl POST "/controller/network/$NET" -d '{"mtu":1000}'
check "a member was heard, and through a heart nobody sees from where" says '"online":true,"physicalAddress":""' api ctl GET "/controller/network/$NET/member/$(address_of alice)"
check "one peer" says "\"address\":\"$(address_of alice)\"" api ctl GET "/peer/$(address_of alice)"
check "a peer nobody knows" says ' 404' api ctl GET "/peer/0000000000000000"
check "a web page elsewhere" says ' 403' api ctl GET /status -H 'Origin: http://evil.example'
check "a name that was made to point here" says ' 403' api ctl GET /status -H 'Host: evil.example:9797'
head -c 300000 /dev/zero | tr '\0' x >"$STATE/long"
check "a body that is too long is told so" says 'too long"} 413' api ctl POST "/network/$NET" -H 'Expect:' --data-binary "@$STATE/long"
check "it listens on this machine only" no in_ns alice curl -s -m 2 "http://198.51.100.2:9797/status"
ROUTED='{"name":"api","subnet":"10.9.0.0/24","rules":["drop tcp dport 23"],"routes":[{"target":"10.8.0.0/24","via":"10.9.0.2"}],"dns":{"domain":"api.lab","servers":["10.9.0.1"]}}'
API=$(api ctl POST /controller/network -d "$ROUTED" | grep -o '"nwid":"[^"]*"' | cut -d'"' -f4)
expect "a network made with curl" 0 "10.9.0.0/24" ctl net list
expect "with its rules" 0 "drop tcp dport 23" ctl net rules api
expect "a route more" 0 ok ctl net route api add 10.7.0.0/16
expect "a route less" 0 ok ctl net route api del 10.8.0.0/24
expect "the subnet is no route" 1 "that is always there" ctl net route api add 10.9.0.0/24
expect "a route that is not there" 1 "no route to 10.6.0.0/16" ctl net route api del 10.6.0.0/16
check "what is left" same "$(json ctl "[n['routes'] for n in j if n['name'] == 'api'][0]" net list)" "[{'target': '10.7.0.0/16', 'via': None}]"
expect "no name servers" 0 ok ctl net dns api off
expect "a route for the lab" 0 ok ctl net route lab add 192.168.50.0/24 via 10.77.0.2
expect "name servers for it" 0 ok ctl net dns lab lab.example 10.77.0.2
check "no name servers, as a form sends it" says '"dns":{"domain":"","servers":[],"builtIn":false}' api ctl POST "/controller/network/$NET" -d '{"dns":{"domain":"","servers":["10.77.0.2"]}}'
expect "a domain that nodes answer for themselves" 0 ok ctl net dns lab lab.example
check "at an address of their own" says '"builtIn":true' api ctl GET "/controller/network/$NET"
expect "and back again" 0 ok ctl net dns lab lab.example 10.77.0.2
changes() { json ctl "[n['changes'] for n in j if n['name'] == 'lab'][0]" net list; }
before=$(changes); expect "a note" 0 ok ctl net about lab changed
check "is counted as a change" [ "$(changes)" -gt "$before" ]
python3 -c 'import json; print(json.dumps(dict(name="vast", subnet="10.0.0.0/8", routes=[dict(target=f"10.255.{n}.0/24", via="10.200.0.1") for n in range(127)] + [dict(target="10.0.0.0/9", via="10.200.0.1")])))' >"$STATE/vast"
VAST=$(api ctl POST /controller/network -d "@$STATE/vast" | grep -o '"nwid":"[^"]*"' | cut -d'"' -f4)
check "an address in a vast subnet is found at once" timeout 1 ip netns exec "$(ns ctl)" "$VEIN" --dir "$STATE/ctl" net expect vast "$(address_of heart)"
check "delete the vast one" says ' 200' api ctl DELETE "/controller/network/$VAST"
heard() { [ "$(json alice "[(n['routes'], n['dns']) for n in j if n['name'] == 'lab'][0]" networks)" = "$1" ]; }
check "alice hears of both" wait_for 5 heard "([{'target': '192.168.50.0/24', 'via': '10.77.0.2'}], {'domain': 'lab.example', 'servers': ['10.77.0.2'], 'builtIn': False})"
vein_in ctl net route lab del 192.168.50.0/24 >/dev/null; vein_in ctl net dns lab off >/dev/null
PUBLIC=$(vein_in ctl net new public 11.0.0.0/24 open); vein_in alice join "$PUBLIC" >/dev/null
check "a public range is not taken" wait_for 10 says "ok, but its IPv4 range is not used" vein_in alice networks
expect "unless it may" 0 "allowGlobal is 1" alice set "$PUBLIC" allowGlobal=1
check "then the address is there" in_ns alice ip -4 addr show dev vein2 to 11.0.0.1 up
vein_in alice leave "$PUBLIC" >/dev/null
check "delete the network" says ' 200' api ctl DELETE "/controller/network/$API"
check "and it is gone" says ' 404' api ctl GET "/controller/network/$API"

echo "--- What the members hear of"
check "there is no page here" says ' 401' plain ctl /
check "nor for a page at this address" says ' 403' api ctl GET /status -H 'Origin: http://127.0.0.1:9797'
expect "stop broadcasts" 0 ok ctl net broadcast lab off
check "and the members hear of it" wait_for 5 same "$(json ctl "[n['enableBroadcast'] for n in j if n['name'] == 'lab'][0]" net list)" False
no_broadcast() { [ "$(json alice "[n['broadcastEnabled'] for n in j if n['name'] == 'lab'][0]" networks)" = False ]; }
check "all of them" wait_for 5 no_broadcast
vein_in ctl net broadcast lab on >/dev/null
check "peers have the names and addresses of the network" says "'10.77.0.2'" json alice "[p['ipAssignments'] for p in j]" peers

expect "a machine has an owner" 0 ok ctl net owner lab "$(address_of alice)" "Ada Lovelace"
expect "and the list says it" 0 "Ada Lovelace" ctl net members lab
expect "the log says that a change came from the command line" 0 "command line  Turned broadcast on" ctl net log lab
api ctl POST "/controller/network/$NET" -H "X-Vein-By: user ada" -d '{"description":"by ada"}' >/dev/null
expect "and names the user of a UI" 0 "Description changed from changed to by ada" ctl net log lab
check "a header that makes no sense is refused" says ' 400' api ctl POST "/controller/network/$NET" -H "X-Vein-By: ada" -d '{}'
check "the log is a private file" same "$(mode "$STATE/ctl/changes.json")" 600

echo "--- Bad clients of the local API"
talk() { in_ns ctl timeout 20 python3 - "$(token ctl)" "$@"; }
check "malformed requests get an answer" talk <<'P'
import os, socket, sys
ok = b"X-Vein-Auth: " + sys.argv[1].encode() + b"\r\nHost: localhost\r\n"
def body(b): return b"POST /controller/network HTTP/1.1\r\n" + ok + b"Content-Length: %d\r\n\r\n" % len(b) + b
for bad in [b"\r\n\r\n", b"GET\r\n\r\n", b"GET / HTTP/1.0\r\n\r\n", b"GET /status HTTP/1.1\r\nHost: a\r\nHost: b\r\n\r\n", b"\x16\x03\x01\r\n\r\n",
            b"a" * 300000, b"GET / HTTP/1.1\r\n" + b"X: y\r\n" * 3000 + b"\r\n", b"POST / HTTP/1.1\r\n" + ok + b"Content-Length: 99999999\r\n\r\n",
            b"POST / HTTP/1.1\r\n" + ok + b"Transfer-Encoding: chunked\r\n\r\n0\r\n\r\n",
            body(b"[" * 100000), body(b'{"rules":' + b"[" * 100000), body(b"\xff\xfe\x00"), body(b'{"name":"\\u0000","subnet":"10.0.0.0/8"}')] \
          + [os.urandom(200).replace(b"\r", b"") + b"\r\n\r\n" for _ in range(200)]:
    s = socket.create_connection(("127.0.0.1", 9797)); s.settimeout(5)
    try: s.sendall(bad)
    except (BrokenPipeError, ConnectionResetError): pass
    got = b""
    while True:
        try: more = s.recv(65536)
        except ConnectionResetError: break
        if not more: break
        got += more
    assert got.startswith((b"HTTP/1.1 4", b"HTTP/1.1 505")) and b'{"error":"' in got, (bad[:40], got)
P
talk <<'P' &
import socket, time
held = [socket.create_connection(("127.0.0.1", 9797)) for i in range(200)]
for s in held[::2]:
    try: s.send(b"GET /sta")
    except OSError: pass
time.sleep(3)
P
IDLERS=$!; sleep 1
check "two hundred idle clients keep nobody out" timeout 1 ip netns exec "$(ns ctl)" "$VEIN" --dir "$STATE/ctl" status
wait $IDLERS
talk <<'P' &
import socket, time
held = []
for i in range(200):
    s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 2048); s.connect(("127.0.0.1", 9797)); held.append(s)
    try: s.send(b"GET /proof HTTP/1.1\r\nHost: localhost\r\nX-Vein-Nonce: " + b"0" * 64 + b"\r\n\r\n")
    except OSError: pass
time.sleep(3)
P
IDLERS=$!; sleep 1
check "nor do two hundred that ask for a proof and do not read it" timeout 1 ip netns exec "$(ns ctl)" "$VEIN" --dir "$STATE/ctl" status
wait $IDLERS
check "one that sends a byte at a time is cut off after five seconds" talk <<'P'
import socket, time
s = socket.create_connection(("127.0.0.1", 9797)); start = time.time()
try:
    while time.time() - start < 9: s.send(b"G"); time.sleep(0.1)
except OSError: pass
assert 4 < time.time() - start < 7, time.time() - start
P
in_ns alice timeout 20 python3 -c '
import socket, time
end = time.time() + 3; n = 0
while time.time() < end:
    s = socket.create_connection(("127.0.0.1", 9797))
    s.send(b"GET /status HTTP/1.1\r\nHost: localhost\r\nX-Vein-Auth: guess%d\r\n\r\n" % n); assert b" 401 " in s.recv(999); s.close(); n += 1
print(n)' >"$STATE/guesses" & GUESSER=$!
sleep 0.2; check "frames flow while a program guesses tokens" lossless in_ns alice ping -q -i0.01 -c200 -W1 10.77.0.2
wait $GUESSER; check "which got $(cat "$STATE/guesses") answers meanwhile" [ "$(cat "$STATE/guesses")" -gt 100 ]
# Two thousand applicants make an answer larger than a socket buffer.
in_ns ctl sysctl -qw net.ipv4.tcp_wmem="4096 16384 65536"
# Nothing else has changed since she asked for news, so only the stop writes this down.
seen_of() { json ctl "[m['lastSeen'] for m in j if m['address'] == '$ALICE'][0]" net members "$NET"; }
ALICE=$(address_of alice); FIRST=$(seen_of); asked_again() { [ "$(seen_of)" -gt "$FIRST" ]; }
check "a member asks for news every minute" wait_for 75 asked_again
SEEN=$(seen_of); stop ctl
check "and a controller that stops writes down when that was" same "$(python3 -c 'import json, sys; print(max(a["last_seen"] for a in json.load(open(sys.argv[1]))["applicants"] if a["last_seen"] <= int(sys.argv[2])))' "$STATE/ctl/hosted/$NET.json" "$SEEN")" "$SEEN"
python3 - "$STATE/ctl/hosted/$NET.json" <<'P'
import json, os, sys
def b32(b):
    n = int.from_bytes(b, "big") << (-len(b) * 8 % 5)
    return "".join("0123456789abcdefghjkmnpqrstvwxyz"[n >> 5 * i & 31] for i in reversed(range((len(b) * 8 + 4) // 5)))
f = json.load(open(sys.argv[1]))
for i in range(2000): f["applicants"].append(dict(key=b32(os.urandom(31) + b"\x01" + os.urandom(64)), name='"' * 60, v4=0, bridge=False, authorized=False, asked_at=1))
json.dump(f, open(sys.argv[1], "w"))
P
node ctl --heart "$HEART"; wait_for 5 vein_in ctl status
talk "$NET" "$STATE/len" <<'P' &
import json, socket, sys, time
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 4096); s.connect(("127.0.0.1", 9797))
s.sendall(f"GET /controller/network/{sys.argv[2]}/member HTTP/1.1\r\nHost: localhost\r\nX-Vein-Auth: {sys.argv[1]}\r\n\r\n".encode()); time.sleep(3)
got = b""
while True:
    more = s.recv(65536)
    if not more: break
    got += more
open(sys.argv[3], "w").write(str(len(json.loads(got.split(b"\r\n\r\n", 1)[1]))))
P
SLOW=$!; sleep 0.5
check "a client that does not read holds up nobody" timeout 1 ip netns exec "$(ns ctl)" "$VEIN" --dir "$STATE/ctl" status
wait $SLOW
check "and still gets its whole answer" same "$(cat "$STATE/len")" 2002
in_ns ctl timeout 20 python3 - "$NET" "$(controller_token ctl)" <<'P' &
import socket, sys, time
held = []
for i in range(60):
    s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 4096); s.settimeout(5); held.append(s)
    try: s.connect(("127.0.0.1", 9797)); s.sendall(f"GET /controller/network/{sys.argv[1]}/member HTTP/1.1\r\nHost: localhost\r\nX-Vein-Auth: {sys.argv[2]}\r\n\r\n".encode())
    except OSError: pass
time.sleep(5)
P
GUESTS=$!; sleep 3
check "nor do sixty that show the token of the controller and do not read" timeout 1 ip netns exec "$(ns ctl)" "$VEIN" --dir "$STATE/ctl" status
wait $GUESTS
prlimit --pid "$PID_ctl" --nofile=8:8
in_ns ctl timeout 5 python3 -c "
import socket, time
c = [socket.create_connection(('127.0.0.1', 9797)) for _ in range(6)]
time.sleep(2.5)" & HOARD=$!
sleep 0.3; check "running out of descriptors does not spin the node" idle "$PID_ctl"
wait $HOARD; prlimit --pid "$PID_ctl" --nofile=1024:1024
check "and it listens again" wait_for 7 vein_in ctl status
stop solo KILL
background thief solo python3 -c '
import socket
s = socket.create_server(("127.0.0.1", 9797)); s.settimeout(30); c, _ = s.accept(); print(c.recv(999), flush=True)'
wait_for 3 listening solo 9797
expect "whoever takes the port of a dead node" 1 "no node is running" solo status
check "does not get its token" [ ! -s "$STATE/thief" ]
kill $LAST_PID; wait $LAST_PID 2>/dev/null; node solo; wait_for 5 vein_in solo status

echo "--- Arteries"
(cd "$STATE" && "$VEIN" --dir "$STATE/ctl" artery init 198.51.100.2:9797 && "$VEIN" --dir "$STATE/ctl" artery sign artery.json) >"$STATE/out"
ARTERY=$(address_of ctl)
check "the artery and its key are private files" same "$(mode "$STATE/artery.json") $(mode "$STATE/artery-next.json") $(mode "$STATE/$ARTERY.artery")" "600 600 600"
expect "an artery nobody has" 1 "there is no arteries.d/$ARTERY.artery" bob graft "$ARTERY"
mkdir -p "$STATE/bob/arteries.d"; cp "$STATE/$ARTERY.artery" "$STATE/bob/arteries.d/"
expect "graft it from its file" 0 "grafted to $ARTERY" bob graft "$ARTERY"
expect "arteries lists it" 0 "$ARTERY  ok" bob arteries
check "its heart is one more heart" says "of 2, peers" vein_in bob status
expect "and peers says why" 0 "ARTERY" bob peers
stop bob; node bob --heart "$HEART"
check "after a restart too" wait_for 5 says "of 2, peers" vein_in bob status
expect "leave the artery" 0 "severed from" bob sever "$ARTERY"
check "its file is gone, and those of older versions" same "$(ls "$STATE/bob/arteries.d" | wc -l)" 0
expect "leave it twice" 1 "has no graft to" bob sever "$ARTERY"
stop bob; node bob --heart "$HEART"; wait_for 5 vein_in bob status
check "and it stays gone" same "$(json bob "len(j)" arteries)" 0
mkdir -p "$STATE/ctl/arteries.d"; cp "$STATE/$ARTERY.artery" "$STATE/ctl/arteries.d/"; vein_in ctl graft "$ARTERY" >/dev/null
check "the node the artery starts from is a heart now" same "$(json ctl "j['isHeart']" status)" True
check "and says how to find it" says "\"arteries\":[{\"id\":\"$ARTERY\",\"seeds\":[\"$(key_of ctl)@198.51.100.2:9797\"]}]" api ctl GET /controller
expect "ask it for the artery" 0 "grafted to $ARTERY" bob graft "$ARTERY" "$(key_of ctl)@198.51.100.2:9797"
has_artery() { vein_in "$1" arteries | grep -q "$ARTERY  ok" && cmp "$STATE/$ARTERY.artery" "$STATE/$1/arteries.d/$ARTERY.artery"; }
check "it comes, and is kept" wait_for 10 has_artery bob
# The controller is a heart of his now, so he talks to it directly. He asks it for news every minute.
check "the controller sees where he is" wait_for 75 says '"physicalAddress":"198.51.100.11:' api ctl GET "/controller/network/$NET/member/$BOB"
stop solo; mkdir -p "/etc/netns/$(ns solo)"; echo '198.51.100.2 artery.lab' >"/etc/netns/$(ns solo)/hosts"; node solo
wait_for 5 vein_in solo status; vein_in solo graft "$ARTERY" "$(key_of ctl)@artery.lab:9797" >/dev/null
check "a node without hearts gets it from a seed with a name" wait_for 10 has_artery solo
expect "and has a heart" 0 "ONLINE, hearts 1 of 1" solo status
vein_in bob sever "$ARTERY" >/dev/null

echo "--- An aorta"
aorta() { (cd "$STATE" && "$VEIN" --dir "$STATE/ctl" artery "$@"); }
aorta init --aorta 198.51.100.2:9797 >"$STATE/out"
check "sign it" says "wrote aorta" aorta sign aorta.json
mv "$STATE/aorta-next.json" "$STATE/away.json"
check "without the other key it cannot be signed again" sh -c "cd '$STATE' && ! '$VEIN' --dir '$STATE/ctl' artery sign aorta.json 2>&1 | tee out | grep -q wrote && grep -q 'signed with the key in aorta-next.json' out"
mv "$STATE/away.json" "$STATE/aorta-next.json"; sum() { sha256sum <"$STATE/aorta-next.json"; }; BEFORE=$(sum)
check "with it, it can" says "wrote aorta" aorta sign aorta.json
check "and there is another key for the time after" sh -c "[ '$BEFORE' != '$(sum)' ] && [ ! -e '$STATE/aorta-next.json.new' ]"
mkdir "$STATE/foreign"; (cd "$STATE/foreign" && "$VEIN" --dir "$STATE/ctl" artery init --aorta 198.51.100.2:9797 && cp "$STATE/aorta" .) >/dev/null
check "but not by somebody else's keys" sh -c "cd '$STATE/foreign' && ! '$VEIN' --dir '$STATE/ctl' artery sign aorta.json 2>&1 | tee out | grep -q wrote && grep -q 'would refuse this version' out"
stop ctl; stop solo; cp "$STATE/aorta" "$STATE/ctl/aorta"; cp "$STATE/aorta" "$STATE/solo/aorta"
node ctl --heart "$HEART"; node solo; wait_for 5 vein_in ctl status; wait_for 5 vein_in solo status
check "its heart is a heart of the aorta" wait_for 10 says "AORTA" vein_in solo peers
aorta sign aorta.json >/dev/null
stop ctl; cp "$STATE/aorta" "$STATE/ctl/aorta"; node ctl --heart "$HEART"; wait_for 5 vein_in ctl status
check "a new version spreads from its heart" wait_for 30 cmp "$STATE/aorta" "$STATE/solo/aorta"

echo "--- Crashes of the controller"
before=$(revision); worst=ok
for i in 1 2 3 4 5 6; do
  (for k in 1 2 3 4 5 6 7 8; do vein_in ctl net name lab "$BOB" "bob$i$k" >/dev/null 2>&1; done) & CHANGER=$!
  sleep "0.0$((i * 2))"; stop ctl KILL; wait $CHANGER
  node ctl --heart "$HEART"; wait_for 5 vein_in ctl status || worst="no start in round $i"
  now=$(revision); [ "$now" -ge "$before" ] && [ "$now" -ge "$(seen_revision alice)" ] || worst="round $i: $now after $before"
  before=$now
done
check "killed during changes, its revision never goes back" same "$worst" ok
stop ctl; cp "$STATE/old.json" "$STATE/ctl/hosted/$NET.json"; node ctl --heart "$HEART"; wait_for 5 vein_in ctl status
check "an old backup is behind the members" [ "$(revision)" -lt "$(seen_revision alice)" ]
vein_in ctl net name lab "$BOB" robert >/dev/null
# Alice has to notice that her session is dead, open a new one, and reach her next poll.
check "and they follow it after one change" wait_for 90 up_to_date alice
mkdir "$STATE/full"; mount -t tmpfs -o size=128k,mode=700 none "$STATE/full"; public full 9; node full --heart "$HEART"
wait_for 5 vein_in full status; vein_in full net new tiny 10.5.0.0/24 >/dev/null
dd if=/dev/zero of="$STATE/full/fill" bs=1k 2>/dev/null
expect "a full disk fails the command" 1 "No space left" full net rules tiny "$STATE/rules"
expect "a full disk fails net new" 1 "No space left" full net new more 10.6.0.0/24
check "and nothing changed" same "$(vein_in full net rules tiny)$(json full "len(j)" net list)" 1
rm "$STATE/full/fill"
expect "with room again it works" 0 ok full net rules tiny "$STATE/rules"
stop full; cp "$STATE/empty/identity" "$STATE/full/identity"
expect "hosted networks of another identity are refused" 1 "made by another identity" full up --port 0
echo "{" >"$STATE/full/hosted/$(ls "$STATE/full/hosted" | head -1)"
expect "a damaged hosted network is an error" 1 "not a saved network" full up --port 0

echo "--- Signals"
for s in TERM INT HUP; do
  stop alice $s; code=$?
  # The interface itself stays: see stays.sh.
  check "$s leaves no port, no address and no route" eval '[ ! -e "$STATE/alice/port" ] && in_ns alice ip link show vein0 && [ -z "$(in_ns alice ip -o addr show dev vein0 scope global; in_ns alice ip -4 route show dev vein0)" ]'
  node alice --heart "$HEART"; wait_for 5 vein_in alice status
done
stop alice KILL; node alice --heart "$HEART"
check "it starts again after a kill" wait_for 5 vein_in alice status

echo "--- Hearts that cannot be reached, and names that resolve late"
mkdir -p "/etc/netns/$(ns late)"; space late; plug late 5
printf 'nameserver 198.51.100.99\noptions timeout:1 attempts:1\n' >"/etc/netns/$(ns late)/resolv.conf"
echo '127.0.0.1 localhost' >"/etc/netns/$(ns late)/hosts"
node late --heart "${HEART%@*}@heart.lab:9797"
check "a node starts at once without its heart" wait_for 1 vein_in late status
expect "and says it has none" 0 "hearts 0 of 1" late status
vein_in late join "$NET2" >/dev/null
check "it says the name does not resolve" wait_for 5 grep -q 'cannot find heart heart.lab yet' "$STATE/late.log"
expect "networks says what it waits for" 0 "looking for the controller" late networks
check "so does the log, once" same "$(grep -c "network $NET2: looking for its controller" "$STATE/late.log")" 1
expect "and health, which fails" 1 "no heart answers" late health
echo '198.51.100.1 heart.lab' >>"/etc/netns/$(ns late)/hosts"
check "the name resolves later and the network comes up" wait_for 20 has_ip late vein0
expect "health is content then" 0 "ok" late health
sed -i '/heart.lab/d' "/etc/netns/$(ns late)/hosts"; stop late; node late --heart "${HEART%@*}@heart.lab:9797"
looking() { CHILD=$(pgrep -P "$PID_late"); }
check "a lookup runs in a second copy" wait_for 3 looking
stop late KILL; node late --heart "${HEART%@*}@heart.lab:9797"
check "which does not hold the directory of a killed node" wait_for 1 vein_in late status
wait_for 12 looking; stop late
check "and does not outlive one that stops" sh -c '[ -n "$1" ] && ! kill -0 "$1"' _ "$CHILD"
in_ns heart ip link set eth0 down; stop bob; node bob --heart "$HEART"
check "with the heart gone, a restarted node keeps its interfaces" wait_for 5 has_ip bob vein0
expect "and says no heart answers" 0 "OFFLINE, hearts 0 of 1" bob status
complete
