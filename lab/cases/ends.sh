#!/bin/bash
# End dates: a member is off the network when its date comes, also when the controller is off just then, and comes back with a later one.
# The hour that members wait for a controller which stays away is in core/network/ends_tests.blood, since a namespace has no clock of its own.
LAB=${LAB:-ends}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13
behind anna gw1 2; behind ben gw2 2; behind cora gw3 2
member anna 1; member ben 2; member cora 3
pings() { in_ns "$1" ping -c2 -i0.2 -W1 "$2"; }
says() { local want=$1; shift; "$@" >"$STATE/said" 2>&1; cat "$STATE/said"; tr -s " " <"$STATE/said" | grep -qF -- "$want"; }
gone() { ! in_ns "$1" ip link show vein0; }
# Through the API, since the command line has hours. END is when, in seconds.
ends_in() { # NAME SECONDS
  END=$(awk -v n="$(seconds)" -v s="$2" 'BEGIN { printf "%d", n + s }')
  in_ns ctl curl -sf -m 10 -X POST -H "X-Vein-Auth: $(cat "$STATE/ctl/authtoken.secret")" -d "{\"until\":${END}000}" "http://127.0.0.1:$(cat "$STATE/ctl/port")/controller/network/$NET/member/$(address_of "$1")"; }
until_end() { sleep "$(awk -v e="$END" -v n="$(seconds)" -v s="$1" 'BEGIN { d = e + s - n; print (d > 0 ? d : 0) }')"; } # SECONDS after it

# A machine says what it knows with its second question, up to a second after it has joined.
has_said() { vein_in ctl net members lab | grep "^$(address_of "$1")" | grep -q "vein "; }
for m in anna ben cora; do wait_for 5 has_said $m; done
check "cora is a guest for a week" vein_in ctl net until lab "$(address_of cora)" 7d
check "and the list says so" says "days more" vein_in ctl net members lab
check "anna and ben talk" pings ben 10.77.0.1
check "anna gets an end in a few seconds" ends_in anna 8
check "until then nothing changes" pings ben 10.77.0.1
until_end 0
check "then her interface goes away" wait_for 4 gone anna
echo "      $(since "$END") s after the end"
refute "and ben cannot reach her" pings ben 10.77.0.1
check "she waits for approval like anybody who was put out" says "waiting for authorization" vein_in anna networks
check "the log says why" says "its end date Put anna out" vein_in ctl net log lab
check "nobody else was touched" pings ben 10.77.0.3
refute "she does not come back with the date that she had" vein_in ctl net allow lab "$(address_of anna)"

check "ben gets one too" ends_in ben 6
crash ctl
until_end 2
check "the controller is off when it comes, so he is still there" pings cora 10.77.0.2
START=$(seconds)
node ctl --heart "$HEART"
check "he is out as soon as it runs again" wait_for 15 gone ben
echo "      $(since "$START") s after it started"
refute "cora cannot reach him" pings cora 10.77.0.2
check "and the log has that too" says "its end date Put ben out" vein_in ctl net log lab

check "anna gets no end" vein_in ctl net until lab "$(address_of anna)" forever
check "and is let in again" vein_in ctl net allow lab "$(address_of anna)"
check "with the address that she had" wait_for 20 has_addresses anna 1
check "she talks to cora" wait_for 10 pings anna 10.77.0.3
complete
