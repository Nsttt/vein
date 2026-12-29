#!/bin/bash
# Nobody here has a heart of their own or sets anything: each machine has the aorta, as a package would bring it. One makes a network, and another one
# joins with the invite. Then machines for which that invite is no good, and which say why.
LAB=${LAB:-fresh}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
internet; public near 1; public other 9
aorta_of() { # NAME LAST
  mkdir -p "$STATE/$1.list"
  (cd "$STATE/$1.list" && "$VEIN" --dir "$STATE/$1" artery init --aorta "198.51.100.$2:9797" && "$VEIN" --dir "$STATE/$1" artery sign aorta.json) >/dev/null
}
aorta_of near 1; aorta_of other 9
has() { mkdir -p -m 700 "$STATE/$1"; cp "$STATE/$2.list/aorta" "$STATE/$1/aorta"; } # NAME WHOSE
for m in near home alice own late; do has $m near; done
has other other; has far other
i=11; for m in home alice none far own late; do nat gw$m $i; behind $m gw$m 2; i=$((i + 1)); done
echo '{"ownHeartsOnly": true}' >"$STATE/own/vein.conf"
for m in near other home alice none far own; do node $m; done
for m in home alice none far own; do wait_for 5 vein_in $m status; done

NET=$(vein_in home net new home "$RANGE")
INVITE=$(vein_in home net invite home)
check "a network and its invite take no settings: $INVITE" [ "$INVITE" = "vein1/$NET/aorta/$(address_of near)/" ]
vein_in home join "$NET" >/dev/null
asks() { vein_in home net members "$NET" | grep -q "$(address_of "$1")"; }
check "alice joins with it" vein_in alice join "$INVITE"
check "and asks to be let in" wait_for 15 asks alice
for m in home alice; do vein_in home net approve "$NET" "$(address_of $m)" >/dev/null; done
up() { vein_in "$1" networks | grep -q ' ok$'; }
check "both are on it" wait_for 15 eval 'up home && up alice'
HOME6=$(v6_of home)
check "she reaches the one who made it" wait_for 10 in_ns alice ping -c1 -W1 "$HOME6"
check "directly after a moment" wait_for 15 eval 'in_ns alice ping -c1 -W1 "$HOME6" && path_is alice home direct'
check "with that, all are well" vein_in alice health

# What `vein join` says, and that it has not joined.
refuses() { ! vein_in "$1" join "$INVITE" 2>"$STATE/said" && cat "$STATE/said" && grep -q "$2" "$STATE/said" && ! vein_in "$1" networks | grep -q "$NET"; } # NAME WORDS
check "a machine without an aorta says so" refuses none "this machine has none"
check "one with another aorta says so" refuses far "this machine uses another one, $(address_of other),"
check "one that wants only its own hearts says so" refuses own "ownHeartsOnly"
export VEIN_JOIN=$INVITE; node late; unset VEIN_JOIN
check "a machine that joins by itself takes it too" wait_for 15 asks late
crash none; export VEIN_JOIN=$INVITE; node none; unset VEIN_JOIN
wait_for 5 vein_in none status
check "and says in its status why it does not" eval 'vein_in none status | tee /dev/stderr | grep -q "problem: VEIN_JOIN, network $NET: .*this machine has none"'
complete
