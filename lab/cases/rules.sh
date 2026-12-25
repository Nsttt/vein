#!/bin/bash
# Flow rules from the controller: what they block, what they let through, and that a running network follows them.
LAB=${LAB:-rules}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12
behind alice gw1 2; behind bob gw2 2
member alice 1; member bob 2
V6=$(v6_of bob)
for m in alice bob; do for port in 22 80; do
  background "$m$port" $m socat "TCP6-LISTEN:$port,ipv6only=0,fork,reuseaddr" SYSTEM:'echo hello'
  wait_for 3 listening $m $port
done; done

says_hello() { [ "$(in_ns "$1" timeout 3 socat -u "TCP:$2,connect-timeout=1.2" - 2>/dev/null)" = hello ]; } # FROM ADDRESS:PORT
pings() { in_ns "$1" ping -c2 -i0.2 -W1 "$2"; }
# Sets the rules, and waits until every machine named has them.
rules() { # TEXT MACHINE...
  printf '%s\n' "$1" >"$STATE/rules"; shift
  vein_in ctl net rules "$NET" "$STATE/rules" >/dev/null || return 1
  WANT=$(vein_in ctl net list --json | jq -r ".[] | select(.id == \"$NET\") | .revision")
  for m in "$@"; do wait_for 5 has_revision "$m" "$WANT" || return 1; done
}
has_revision() { [ "$(network_says "$1" netconfRevision)" = "$2" ]; }
WANT=$(network_says alice netconfRevision)
wait_for 5 has_revision bob "$WANT"

check "without rules, port 22 answers" says_hello alice 10.77.0.2:22
check "and so does port 80" says_hello alice 10.77.0.2:80
check "the path is direct" wait_for 10 path_is alice bob direct

check "rule: drop tcp dport 22" rules "drop tcp dport 22" alice bob
refute "alice cannot reach bob's port 22" says_hello alice 10.77.0.2:22
refute "bob cannot reach alice's port 22" says_hello bob 10.77.0.1:22
refute "nor over IPv6" says_hello alice "[$V6]:22"
check "port 80 answers" says_hello alice 10.77.0.2:80
check "port 80 answers over IPv6" says_hello alice "[$V6]:80"

check "rule: bob may not open connections to alice" rules "drop tcp syn from 10.77.0.2/32 to 10.77.0.1/32" alice bob
check "alice connects to bob, and his answers come back" says_hello alice 10.77.0.2:22
refute "bob cannot connect to alice" says_hello bob 10.77.0.1:80

background ping alice ping -D -i0.05 10.77.0.2
sleep 0.5
START=$(seconds)
check "rule: drop icmp" rules "drop icmp" alice bob
refute "ping is blocked" pings alice 10.77.0.2
check "IPv6 ping is another protocol, and passes" pings alice "$V6"
check "TCP passes" says_hello alice 10.77.0.2:80
END=$(seconds)
check "no rules" rules "" alice bob
check "ping answers again" pings alice 10.77.0.2
tr -d '[]' <"$STATE/ping" | awk -v start="$START" -v end="$END" '/ time=/ { if ($1 < end) last = $1; else if (!first) first = $1 }
  END { printf "      a ping that was running stopped %.2f s after the command, and resumed %.2f s after the next\n", (last > start ? last - start : 0), first - end
        exit !(last - start < 1 && first && first - end < 1) }' >"$STATE/timing"
check "each change took effect in under a second" [ $? = 0 ]
cat "$STATE/timing"

# A network that closes: only what somebody may open passes, and what belongs to it.
for m in alice bob; do
  background "$m-tcp443" $m socat TCP6-LISTEN:443,ipv6only=0,fork,reuseaddr SYSTEM:'echo hello'
  wait_for 3 listening $m 443
  for port in 53 443; do background "$m-udp$port" $m socat -b 9000 "UDP6-RECVFROM:$port,ipv6only=0,fork,reuseaddr" EXEC:cat; done
done
V6A=$(v6_of alice)
echoes() { # FROM ADDRESS PORT BYTES: sends one packet, and has all of it back
  [ "$(head -c "$4" /dev/zero | tr '\0' x | in_ns "$1" timeout 4 socat -b 9000 -t 1.5 - "UDP:$2:$3" 2>/dev/null | wc -c)" = "$4" ]
}
large_ping() { in_ns "$1" ping -c2 -i0.2 -W1 -s 4000 "$2"; }
finds() { # MACHINE ADDRESS: asks who has it, and hears
  in_ns "$1" ip neigh flush dev vein0; in_ns "$1" ping -c1 -W1 "$2"; in_ns "$1" ip neigh show "$2" dev vein0 | grep -q lladdr
}
check "all of that works without rules: a large UDP packet" echoes bob 10.77.0.1 443 4000
check "and a large ping" large_ping bob 10.77.0.1
check "rules: alice may reach port 443 and ping, and nothing else passes" rules "accept tcp from 10.77.0.1 dport 443
accept udp from 10.77.0.1 dport 443
accept icmp from 10.77.0.1
accept tcp from $V6A dport 443
accept udp from $V6A dport 443
accept icmp6 from $V6A
drop" alice bob
for to in 10.77.0.2 "[$V6]"; do
  check "alice reaches port 443 of $to over TCP" says_hello alice "$to:443"
  check "over UDP" echoes alice "$to" 443 100
  check "with a packet in four pieces, and so is the answer" echoes alice "$to" 443 4000
  refute "but not port 80" says_hello alice "$to:80"
  refute "nor UDP port 53" echoes alice "$to" 53 100
done
for to in 10.77.0.1 "[$V6A]"; do
  refute "bob cannot reach port 443 of $to over TCP" says_hello bob "$to:443"
  refute "nor over UDP" echoes bob "$to" 443 100
  refute "nor with a packet in pieces" echoes bob "$to" 443 4000
done
check "alice pings bob" pings alice 10.77.0.2
check "with 4000 bytes too" large_ping alice 10.77.0.2
check "and over IPv6" large_ping alice "$V6"
refute "bob cannot ping alice" pings bob 10.77.0.1
refute "nor over IPv6" pings bob "$V6A"
# Addresses that no member has, so that no node answers for them and the question has to cross.
in_ns bob ip addr add 10.77.0.200/24 dev vein0
in_ns bob ip addr add "${V6%:*}:beef/48" dev vein0 nodad
check "alice finds a machine by ARP" finds alice 10.77.0.200
check "and by neighbour discovery" finds alice "${V6%:*}:beef"
check "bob finds one of alice's too" bash -c "$(declare -f in_ns ns finds); LAB=$LAB; in_ns alice ip addr add 10.77.0.201/24 dev vein0; finds bob 10.77.0.201"
in_ns bob ip addr del 10.77.0.200/24 dev vein0; in_ns bob ip addr del "${V6%:*}:beef/48" dev vein0; in_ns alice ip addr del 10.77.0.201/24 dev vein0

# A connection that is up, on which only bob says something, and rules that change under it.
background "bob-tcp444" bob socat TCP-LISTEN:444,reuseaddr SYSTEM:'while echo tick; do sleep 0.1; done'
wait_for 3 listening bob 444
background stream alice bash -c 'exec 3<>/dev/tcp/10.77.0.2/444; cat <&3'
FIRST=$LAST_PID
sleep 1.5
refute "port 444 is closed" grep -q tick "$STATE/stream"
# It would go on trying, and socat takes one connection. So this one must not get it once the port is open.
kill "$FIRST"; wait "$FIRST" 2>/dev/null
check "rules: port 444 opens" rules "accept tcp dport 444
drop" alice bob
background stream2 alice bash -c 'exec 3<>/dev/tcp/10.77.0.2/444; cat <&3'
check "bob goes on saying something" wait_for 5 grep -q tick "$STATE/stream2"
grows() { local n; n=$(wc -c <"$STATE/stream2"); sleep 1.5; [ "$(wc -c <"$STATE/stream2")" -gt "$n" ]; }
check "another rule leaves the connection alone" rules "accept udp dport 53
accept tcp dport 444
drop" alice bob
check "so it goes on" grows
check "the rule for it goes" rules "accept udp dport 53
drop" alice bob
sleep 0.5
refute "and it stops, though it was open" grows
check "no rules" rules "" alice bob

# Groups: laptops reach the servers on one port, and that is all. Carol is a laptop that comes later.
behind carol gw1 3; member carol 3
wait_for 5 has_revision carol "$(network_says alice netconfRevision)"
in_group() { vein_in ctl net group "$NET" "$@" >/dev/null || return 1; follow alice bob carol; } # MEMBER [GROUP]...
follow() { WANT=$(vein_in ctl net list --json | jq -r ".[] | select(.id == \"$NET\") | .revision"); for m in "$@"; do wait_for 5 has_revision "$m" "$WANT" || return 1; done; }
may() { vein_in ctl net test "$NET" "$1" "$2" tcp "$3" | grep -c ': yes' | grep -qx 2; } # FROM TO PORT, over IPv4 and IPv6
check "two groups" eval 'vein_in ctl net groups "$NET" add laptops && vein_in ctl net groups "$NET" add servers'
check "alice is a laptop" in_group alice laptops
check "bob is a server" in_group bob servers
check "rules: laptops reach port 443 of servers" rules "accept tcp from @laptops to @servers dport 443
drop" alice bob carol
check "alice reaches it" says_hello alice 10.77.0.2:443
check "over IPv6 too" says_hello alice "[$V6]:443"
refute "no other port" says_hello alice 10.77.0.2:80
refute "bob does not reach alice" says_hello bob 10.77.0.1:443
refute "nor does carol reach bob, who is in no group" says_hello carol 10.77.0.2:443
check "the controller says the same of each" eval 'may alice bob 443 && ! may alice bob 80 && ! may bob alice 443 && ! may carol bob 443'
# With alice's address on her interface, carol sends what alice would.
in_ns carol ip addr add 10.77.0.1/32 dev vein0
stolen() { [ "$(in_ns carol timeout 3 socat -u TCP:10.77.0.2:443,bind=10.77.0.1,connect-timeout=1.2 - 2>/dev/null)" = hello ]; }
refute "carol gets no rights with the address of alice" stolen
in_ns carol ip addr del 10.77.0.1/32 dev vein0
RULES=$(vein_in ctl net rules "$NET")
check "carol becomes a laptop" in_group carol laptops
check "and reaches bob without a new rule" says_hello carol 10.77.0.2:443
check "the rules are the same" [ "$(vein_in ctl net rules "$NET")" = "$RULES" ]
check "alice leaves her group" in_group alice
refute "and does not reach bob any more" says_hello alice 10.77.0.2:443
refute "a group that a rule names cannot go" vein_in ctl net groups "$NET" del servers
check "another name for it" vein_in ctl net groups "$NET" rename servers machines
check "the rule follows" eval 'vein_in ctl net rules "$NET" | grep -q "to @machines"'
check "and carol still reaches bob" says_hello carol 10.77.0.2:443
# Each end decides for itself. Bob does not hear of the next rules, neither from the controller nor from alice and carol, so he lets everything in and out.
check "no rules" rules "" alice bob carol
strand gw2; hush gw2
check "rules that only alice and carol hear of" rules "accept tcp from @laptops to @machines dport 443
drop" alice carol
check "carol reaches port 443" says_hello carol 10.77.0.2:443
B=$(network_says bob dropped) A=$(network_says alice dropped)
refute "she sends nothing to port 80, which bob would take" says_hello carol 10.77.0.2:80
refute "alice, who is no laptop, sends nothing at all" says_hello alice 10.77.0.2:443
refute "and takes nothing from bob, who does send" says_hello bob 10.77.0.1:443
check "alice dropped that, and bob dropped nothing" eval '[ "$(network_says alice dropped)" -ge $((A + 2)) ] && [ "$(network_says bob dropped)" = "$B" ]'
refute "bob has not heard of them" has_revision bob "$WANT"
check "though they told him" hushed gw2
unstrand gw2; unhush gw2
check "no rules" rules "" alice bob carol

# Bob stops hearing from the controller and of what the others know, so only they know the next rule. Alice must enforce it both ways.
strand gw2; hush gw2
check "rule: drop tcp dport 22, and only alice hears of it" rules "drop tcp dport 22" alice
refute "bob has not heard of it" has_revision bob "$WANT"
A=$(network_says alice dropped) B=$(network_says bob dropped)
refute "alice does not send to port 22" says_hello alice 10.77.0.2:22
refute "alice does not accept port 22 from bob, who does send" says_hello bob 10.77.0.1:22
check "alice dropped them ($A, then $(network_says alice dropped))" [ "$(network_says alice dropped)" -ge $((A + 2)) ]
check "bob dropped nothing" [ "$(network_says bob dropped)" = "$B" ]
unstrand gw2
START=$(seconds)
check "bob catches up by himself" wait_for 33 has_revision bob "$WANT"
echo "      $(since "$START") s after he was back"
unhush gw2

# He is cut off from the controller again, and this time he hears it from the others.
strand gw2
check "the next rule reaches bob as well, from another member" rules "drop tcp dport 80" alice bob
refute "so he takes nothing on port 80, and sends nothing" eval 'says_hello alice 10.77.0.2:80 || says_hello bob 10.77.0.1:80'
check "port 22 is open again" says_hello bob 10.77.0.1:22
unstrand gw2
complete
