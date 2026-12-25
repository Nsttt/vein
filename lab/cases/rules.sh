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

# Bob stops hearing from the controller, so only alice knows the next rule. She must enforce it both ways.
strand gw2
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
complete
