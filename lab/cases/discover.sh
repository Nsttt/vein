#!/bin/bash
# Programs that find each other by broadcast and multicast: between two members, and between a member and a machine behind a bridge. The
# bridge is the one of https://vein.nstlopez.com/docs/reach/bridge/: bob is at home on a LAN with a router, and the network has the range of that LAN.
LAB=${LAB:-disco}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
here=$(cd "$(dirname "$0")" && pwd)
backbone 192.168.12.0/24
nat gw1 11; nat gw2 12; nat gw3 13
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2
# In bob's home, without Vein.
behind printer gw2 50
A=192.168.12.201 C=192.168.12.202 P=192.168.12.50
admit alice 201; admit carol 202; admit bob 2
check "the controller lets bob bridge" vein_in ctl net bridge "$NET" "$(address_of bob)" on
withheld() { vein_in bob networks | grep -q 'its IPv4 range is not used'; }
check "bob's node takes no address, since his LAN has that range" wait_for 15 withheld

# What https://vein.nstlopez.com/docs/reach/bridge/ says to do.
in_ns bob ip link add br0 type bridge
in_ns bob ip link set eth0 master br0
in_ns bob ip link set vein0 master br0
in_ns bob ip addr del 192.168.12.2/24 dev eth0
in_ns bob ip addr add 192.168.12.2/24 dev br0
in_ns bob ip link set br0 up
in_ns bob ip route add default via 192.168.12.1

# Runs checks at the same time, and counts them after that. Each is a line: WORDS | COMMAND.
together() {
  local i=0 line; local -a what=() pid=()
  while IFS= read -r line; do
    what+=("${line%% | *}"); ( eval "${line#* | }" ) >"$STATE/side$i" 2>&1 & pid+=($!); i=$((i + 1))
  done
  for i in "${!pid[@]}"; do wait "${pid[$i]}" && check "${what[$i]}" true || check "${what[$i]}" eval "cat $STATE/side$i; false"; done
}
together <<'T'
alice pings the printer | wait_for 15 pings alice $P
so does carol | wait_for 15 pings carol $P
alice pings bob, who bridges | wait_for 15 pings alice 192.168.12.2
the printer pings alice | wait_for 15 pings printer $A
the printer still reaches its router | wait_for 15 pings printer 192.168.12.1
bob still reaches it | wait_for 15 pings bob 192.168.12.1
T

py() { local n=$1; shift; in_ns "$n" python3 -I "$here/discover.py" "$@"; }
finds() { local n=$1 want=$2; shift 2; local got; got=$(py "$n" who "$@"); echo "$got"; [ "$got" = "$want" ]; }
all="carol $C
printer $P"
for m in carol printer; do
  background "here-$m" $m python3 -I "$here/discover.py" here $m 7001
  background "game-$m" $m /usr/games/chocolate-server -privateserver
done
background group-carol carol python3 -I "$here/discover.py" here carol 7002 239.7.7.7 $C
background group-printer printer python3 -I "$here/discover.py" here printer 7002 239.7.7.7 $P
up() { for m in carol printer; do in_ns $m ss -Hlun | grep -q :7001 && in_ns $m ss -Hlun | grep -q :7002 && in_ns $m ss -Hlun | grep -q :2342 || return 1; done; }
check "the programs are up" wait_for 10 up
# The LAN list of a real game, which asks 255.255.255.255 and names no interface.
games() { local list; list=$(HOME=$STATE in_ns "$1" timeout 10 /usr/games/chocolate-doom -localsearch); echo "$list"; shift
  [ "$(grep -oE '192\.168\.12\.[0-9]+' <<<"$list" | sort -u | xargs)" = "$*" ]; }
together <<'T'
to 255.255.255.255 from alice's address there: a member and a machine behind the bridge | finds alice "$all" 255.255.255.255 7001 $A
to the subnet, without naming an interface | finds alice "$all" 192.168.12.255 7001
to a group that both joined | finds alice "$all" 239.7.7.7 7002 $A
from behind the bridge to 255.255.255.255 | finds printer "$all" 255.255.255.255 7001
from behind the bridge to the group | finds printer "$all" 239.7.7.7 7002
a game behind the bridge lists the one of a member | games printer $C $P
without a choice alice sends 255.255.255.255 to her own LAN | finds alice "" 255.255.255.255 7001
and so does the game | games alice
T

in_ns alice ip route >"$STATE/routes"
check "alice prefers the network for games" vein_in alice set "$NET" preferForGames=1
check "so does carol" vein_in carol set "$NET" preferForGames=1
preferred() { [ "$(in_ns "$1" ip -4 route show proto 118 | awk '{print $1, $3}' | sort | xargs)" = "224.0.0.0/4 vein0 255.255.255.255 vein0" ]; }
check "the interface follows" wait_for 10 eval "preferred alice && preferred carol"
# This program joins without naming an interface, as many do. It gets the one that comes first at that moment.
background later-carol carol python3 -I "$here/discover.py" here carol 7003 239.7.7.8 0.0.0.0
later() { in_ns carol ss -Hlun | grep -q :7003; }; wait_for 5 later
together <<'T'
now 255.255.255.255 reaches both | finds alice "$all" 255.255.255.255 7001
and so does a group | finds alice "$all" 239.7.7.7 7002
also one that the other program joined without naming an interface | finds alice "carol $C" 239.7.7.8 7003
the game lists both | games alice $C $P
alice still reaches the internet and her router | pings alice 198.51.100.1 && pings alice 192.168.11.1
T
check "alice takes it back" vein_in alice set "$NET" preferForGames=0
same_routes() { in_ns alice ip route | diff "$STATE/routes" -; }
check "and has the routes she had" wait_for 10 same_routes

# mDNS as Linux does it. Each machine gets a bus and a daemon of its own. The printer is software, but announces itself, answers and takes
# paper like a real one.
export DBUS_SYSTEM_BUS_ADDRESS
bus() { DBUS_SYSTEM_BUS_ADDRESS=unix:path=$STATE/$1.bus; }
for m in alice carol printer; do
  bus $m; background dbus-$m $m dbus-daemon --config-file=/usr/share/dbus-1/system.conf --address="$DBUS_SYSTEM_BUS_ADDRESS" --nofork --nopidfile
done
for m in alice carol printer; do
  bus $m; wait_for 5 test -S "$STATE/$m.bus"
  sed "s/^#*host-name=.*/host-name=$m/" /etc/avahi/avahi-daemon.conf >"$STATE/$m.avahi"
  # They would share one file with their number. `ip netns exec` gives each a view of the files that is its own.
  background avahi-$m $m sh -c "mount -t tmpfs none /run && exec avahi-daemon --no-rlimits --no-drop-root --no-chroot -f $STATE/$m.avahi"
done
bus carol; background files carol sh -c 'until avahi-publish -s "files of carol" _smb._tcp 445; do sleep 0.2; done'
mkdir "$STATE/spool" "$STATE/media" "$STATE/db"
bus printer; background paper printer sh -c "until avahi-browse -tp _ipp._tcp; do sleep 0.2; done; exec ippeveprinter -k -d $STATE/spool -p 8631 -f application/pdf,text/plain,image/pwg-raster 'printer at home'"
printf 'port=8200\nnetwork_interface=eth0\nmedia_dir=%s\ndb_dir=%s\nfriendly_name=films at home\nnotify_interval=60\n' "$STATE/media" "$STATE/db" >"$STATE/dlna"
background films printer minidlnad -d -f "$STATE/dlna" -P "$STATE/dlna.pid"
sed 's/^port=8200/port=8201/; s/eth0/vein0/; s/films at home/films of carol/; s#/db$#/db2#' "$STATE/dlna" >"$STATE/dlna2"; mkdir "$STATE/db2"
background films2 carol minidlnad -d -f "$STATE/dlna2" -P "$STATE/dlna2.pid"

names() { bus "$1"; in_ns "$1" avahi-browse -rtp "$2" | grep '^=' | cut -d';' -f4,8 | tr -d '\\' | grep -F "$3" | grep -F "$4"; }
devices() { py "$1" ssdp "$2" | grep -F "$3"; }
described() { local at; at=$(devices "$@") && in_ns "$1" curl -sf -m 3 "$at" | grep -F "$4"; }
together <<'T'
alice finds the printer by mDNS | wait_for 20 names alice _ipp._tcp printer ";$P"
and what carol shares | wait_for 20 names alice _smb._tcp carol ";$C"
the printer's side finds it too | wait_for 20 names printer _smb._tcp carol ";$C"
alice finds the media server behind the bridge by SSDP, and it says what it is | wait_for 20 described alice $A "http://$P:8200/" "films at home"
and the one of carol | wait_for 20 described alice $A "http://$C:8201/" "films of carol"
the machine behind the bridge finds that one too | wait_for 20 described printer $P "http://$C:8201/" "films of carol"
T
printf '%%PDF-1.4\nfrom alice, who is away\n' >"$STATE/letter.pdf"
# With what mDNS says of it, and nothing that this lab knows. The system here does not look up names that end with .local by itself.
prints() {
  bus alice; local uri at
  uri=$(in_ns alice ippfind -T 5 --print | head -1); at=${uri#ipp://}; at=${at%%:*}
  at=$(in_ns alice avahi-resolve -4 -n "$at" | cut -f2); echo "$uri is at $at"
  in_ns alice ipptool -t -f "$STATE/letter.pdf" "ipp://$at:${uri##*:}" print-job.test && cmp "$STATE"/spool/*.pdf "$STATE/letter.pdf"
}
check "alice prints on it, and the paper has her words" prints
check "nothing was dropped at bob's" [ "$(network_says bob dropped)" = 0 ]
complete
