#!/bin/bash
# A network that hides its members. A laptop sees the servers that it may reach, and nobody else, also on its disk. A server that cannot reach the
# controller hears from one laptop that another one was stolen, though that one never knew of it. And only a member with the whole list can take over.
LAB=${LAB:-hide}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13; nat gw4 14
behind anna gw1 2; behind ben gw2 2; behind nas gw3 2; behind backup gw4 2
# Another heart, which the controller does not know, so that members find each other when they cannot reach it.
public heart2 3; HEART2="$(key_of heart2)@198.51.100.3:9797"
node heart2 --serve-heart; wait_for 5 vein_in heart2 status

says() { vein_in "$@" 2>&1; }
check "a network says that all see all" eval 'says ctl net hide lab | grep "^off: every machine on this network sees all others"'
for g in laptops servers; do vein_in ctl net groups lab add $g >/dev/null; done
printf '%s\n' 'accept icmp from @laptops to @servers' 'accept icmp6 from @laptops to @servers' 'accept tcp from @laptops to @servers dport 80' drop >"$STATE/rules"
vein_in ctl net rules lab "$STATE/rules" >/dev/null
check "now it hides them" eval 'says ctl net hide lab on | grep "^on: two machines on this network see each other only if the rules let one of them talk to the other"'
check "a new network that is closed does so from the start" eval 'vein_in ctl net new quiet 10.90.0.0/24 closed && says ctl net hide quiet | grep "^on: "'
joins_as() { # NAME LAST GROUP
  member "$1" "$2"
  vein_in ctl net group lab "$(address_of "$1")" "$3" >/dev/null
  local p; eval "p=\$PID_$1"; kill "$p"; wait "$p" 2>/dev/null
  node "$1" --heart "$HEART" --heart "$HEART2"
}
joins_as anna 1 laptops; joins_as ben 2 laptops; joins_as nas 3 servers; joins_as backup 4 servers

ANNA=$(address_of anna); BEN=$(address_of ben); NAS=$(address_of nas); BACKUP=$(address_of backup)
pings() { in_ns "$1" ping -c2 -i0.2 -W1 "$2"; }
knows() { vein_in "$1" peers | grep -q "$2"; } # NAME ADDRESS
# An address as it is in a certificate: 10 bytes, here in hex, as the files of a node have it.
hex_of() { python3 -c 'import sys
n = 0
for c in sys.argv[1]: n = n * 32 + "0123456789abcdefghjkmnpqrstvwxyz".index(c)
print("%020x" % n)' "$1"; }
has_file() { grep -rqi "$(hex_of "$2")" "$STATE/$1/networks"; } # NAME ADDRESS
# Whether the config in force there, or its own part beside a later charter, has a certificate of somebody. A file that is not there or cannot be read has none.
field_of() { grep -o "\"$2\":\"[0-9a-f]*" "$STATE/$1/networks/"*.json | cut -d'"' -f4; } # NAME signed|part
has_certificate() { field_of "$1" "$2" | grep -qi "$(hex_of "$3")"; } # NAME signed|part ADDRESS
check "anna reaches the nas" wait_for 15 pings anna 10.77.0.3
check "directly" wait_for 10 pings_to anna 10.77.0.3 direct nas
check "and ben does" wait_for 15 pings_to ben 10.77.0.3 direct nas
refute "she does not reach ben" pings anna 10.77.0.2
check "her node has the nas" knows anna "$NAS"
refute "and not of ben" knows anna "$BEN"
check "the certificate of the nas is on her disk" has_file anna "$NAS"
refute "and nothing of ben is" has_file anna "$BEN"
refute "the two servers do not see each other either" eval 'knows nas "$BACKUP" || has_file nas "$BACKUP"'
check "the controller says whom she sees, and why" eval 'says ctl net sees lab anna | tee "$STATE/sees" | grep "$NAS  *nas  *accept icmp from @laptops to @servers"'
refute "and that ben is not among them" grep "$BEN" "$STATE/sees"
check "and how many each one sees" eval 'says ctl net members lab | grep "$NAS" | grep " 2$"'

# Anna's laptop is stolen. The nas can reach neither the controller nor the first heart, and nor can she, so she does not hear that she is out.
strand gw3; strand gw1
crash nas; node nas --heart "$HEART" --heart "$HEART2"
wait_for 5 vein_in nas status
background others ben ping -i0.5 10.77.0.3
check "the nas starts again without the controller, and she reaches it" wait_for 30 pings anna 10.77.0.3
sleep 5
START=$(seconds)
check "the controller removes her, and says who may still talk to her: the nas, and not ben" eval 'says ctl net deny lab "$ANNA" | grep "anna ($ANNA) was put out .* and may still talk to it: nas (last seen [^)]*)\.$"'
check "the nas hears of it from ben, who never saw her" wait_for 75 fails knows nas "$ANNA"
echo "      $(since "$START") s after the command"
refute "and does not answer her" pings anna 10.77.0.3
check "but answers him" pings ben 10.77.0.3
check "it keeps its own part, with him in it" has_certificate nas part "$BEN"
refute "what it has of the later revision names nobody" eval '[ -z "$(field_of nas signed)" ] || has_certificate nas signed "$BEN" || has_certificate nas signed "$ANNA"'
crash nas; node nas --heart "$HEART" --heart "$HEART2"
wait_for 5 vein_in nas status
check "after a restart it still talks to him" wait_for 30 pings ben 10.77.0.3
refute "and not to her" pings anna 10.77.0.3
unstrand gw3
check "once it reaches the controller it has a part of its own again, without her" wait_for 75 eval 'has_certificate nas signed "$BEN" && [ -z "$(field_of nas part)" ] && ! has_file nas "$ANNA"'

# The controller is lost. The backup is to take the network over.
mkdir -p "$STATE/owner"
owner() { (cd "$STATE/owner" && "$VEIN" --dir "$STATE/owner/none" "$@"); }
owner handover init >"$STATE/key"
vein_in ctl net handover lab "$(sed -n 's/.*net handover NETWORK //p' "$STATE/key")" >/dev/null
check "the controller says that nobody could take over" eval 'says ctl net hide lab | grep "none could take over from this controller"'
takes_over() { # NAME
  owner handover sign handover.json "$(vein_in "$1" net take "$NET" | sed -n 's/.*handover sign handover.json //p')" | sed -n 's/.*net take //p' >"$STATE/signed.$1"
  says "$1" net take "$(cat "$STATE/signed.$1")"
}
check "and the backup says that it cannot, before anybody gets the key for it" wait_for 10 eval 'says backup net take "$NET" | grep "only its own part of the list"'
check "it gets the whole list" vein_in ctl net whole lab "$BACKUP" on
check "all of it" wait_for 10 has_file backup "$NAS"
check "and the controller knows that it could take over now" wait_for 10 eval 'says ctl net members lab | grep "$BACKUP" | grep "and has the whole list" && ! says ctl net hide lab | grep "take over"'
refute "but sees the nas no more than before" knows backup "$NAS"
crash ctl
check "now it takes over, with everybody but her" eval 'takes_over backup | tee "$STATE/taken" | grep "this node controls network" && ! grep " not in" "$STATE/taken"'
controller_is() { vein_in "$1" networks --json | grep -o '"controller":"[0-9a-z]*"' | grep -q "\"$2\""; } # NAME ADDRESS
for m in ben nas; do check "$m follows" wait_for 30 controller_is $m "$BACKUP"; done
check "ben reaches the nas" wait_for 15 pings ben 10.77.0.3
check "the network still hides its members" eval 'says backup net hide lab | grep "^on: "'
check "and the nas sees the backup as little as before: it has ben and itself" eval '[ "$(network_says nas members)" = 2 ] && has_certificate nas signed "$BEN" && ! has_certificate nas signed "$BACKUP"'
check "anna stays out" eval 'says backup net sees lab nas | grep "$BEN" && ! says backup net members lab | grep "$ANNA" | grep " yes "'
complete
