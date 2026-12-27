#!/bin/bash
# Invites that let a machine in by themselves: a fresh server with one command, two machines with one invite at the same moment, a controller that dies
# or is off just then, an hour for all who come, and where the secret is left behind.
LAB=${LAB:-tick}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
internet; public near 1
mkdir "$STATE/list"
(cd "$STATE/list" && "$VEIN" --dir "$STATE/near" artery init --aorta 198.51.100.1:9797 && "$VEIN" --dir "$STATE/near" artery sign aorta.json) >/dev/null
machines="home web one two third late many some none"
i=11; for m in near $machines; do
  mkdir -p -m 700 "$STATE/$m"; cp "$STATE/list/aorta" "$STATE/$m/aorta"
  [ $m = near ] || { nat gw$m $i; behind $m gw$m 2; i=$((i + 1)); }
done
for m in near home web one two third late many some; do node $m; done
for m in $machines; do [ $m = none ] || wait_for 10 vein_in $m status; done
NET=$(vein_in home net new home "$RANGE")
vein_in home net expect "$NET" "$(address_of home)" >/dev/null; vein_in home join "$NET" >/dev/null
has_v6() { [ -n "$(v6_of home)" ]; }
wait_for 10 has_v6
invite() { vein_in home net invite home "$@" 2>>"$STATE/words"; }
up() { vein_in "$1" networks | grep -q ' ok$'; }
says() { local want=$1; shift; "$@" >"$STATE/said" 2>&1; cat "$STATE/said"; grep -qF -- "$want" "$STATE/said"; }

ONCE=$(invite once web)
check "an invite that lets in looks different: ${ONCE:0:34}..." [ "${ONCE:0:34}" = "vein1-secret/$NET/" ]
check "and whoever makes one is told that it is a secret" grep -q "This is a secret: whoever has it gets in, once" "$STATE/words"
START=$(seconds)
check "a fresh server joins with one command and no click" says "joined $NET on vein0 as 10.77.0." vein_in web join "$ONCE"
echo "      $(since "$START") s"
check "it is on the network when the command returns" in_ns web ping -c1 -W5 "$(v6_of home)"
check "under the name that the invite says" says "web " vein_in home net members home
check "and the log says how it came" says "an invite of the command line  Let web in" vein_in home net log home
refute "the same invite lets nobody else in" vein_in third join "$ONCE"
check "who tries hears why" says "it was used, is over, or was taken back" vein_in third networks
check "and may ask without one, like anybody else" says "Whoever runs it has to let $(address_of third) in" vein_in third join "$NET"

BOTH=$(invite once)
in_ns one "$VEIN" --dir "$STATE/one" join "$BOTH" >"$STATE/one.said" 2>&1 & A=$!
in_ns two "$VEIN" --dir "$STATE/two" join "$BOTH" >"$STATE/two.said" 2>&1 & B=$!
wait $A; A=$?; wait $B; B=$?
check "of two machines with one invite at the same moment one gets in" [ "$A$B" = 01 -o "$A$B" = 10 ]
check "and the controller has only that one" [ "$(vein_in home net members home | grep -cE "($(address_of one)|$(address_of two)) .* yes ")" = 1 ]
cat "$STATE/one.said" "$STATE/two.said" | sed 's/^/      /'
crash home; node home; wait_for 10 vein_in home status
[ $A = 0 ] && loser=two || loser=one
refute "a controller that was killed does not take it once more" eval 'vein_in $loser leave "$NET"; vein_in $loser join "$BOTH"'

# The controller is off, and the machine starts again before it is back.
LATE=$(invite once); crash home
check "without the controller the command says that it goes on by itself" says "goes on asking by itself" vein_in late join "$LATE"
crash late; node late; node home
check "and it is in as soon as the controller is back" wait_for 40 up late

HOUR=$(invite hour)
check "one for an hour lets in all who come" says " as 10.77.0." vein_in many join "$HOUR"
check "also from a pipe, where nobody sees it" eval 'echo "$HOUR" | vein_in some join - | tee /dev/stderr | grep -q " as 10.77.0."'
ID=$(vein_in home net invite home list | awk '/any number/ {print $1}')
check "it is on the list, which does not say it" eval '[ -n "$ID" ] && ! vein_in home net invite home list | grep -q "$(cut -d/ -f3 <<<"$HOUR")"'
check "and can be taken back" vein_in home net invite home take-back "$ID"
export VEIN_JOIN=$HOUR; node none; unset VEIN_JOIN
wait_for 10 vein_in none status
check "then it is of no use, and a machine that nobody sits at has it in its log" wait_for 20 grep -q "network $NET: the invite does not work any more" "$STATE/none.log"

left() { # Files with a secret in them. The machines that went away with one had it on the disk until it was used.
  for s in "$ONCE" "$BOTH" "$LATE" "$HOUR"; do grep -rlF "$(cut -d/ -f3 <<<"$s")" "$STATE" --include='*.json' --include='*.log'; done; }
check "no secret is left on any disk or in any log" [ -z "$(left)" ]
complete
