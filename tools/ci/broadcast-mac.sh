#!/bin/bash
# On a Mac, a program that asks everybody at the interface of a network reaches it, and one that names no interface still asks the LAN:
# VEIN=PROGRAM tools/ci/broadcast-mac.sh
# It runs a node as root, listens to its interface and turns forwarding off, so it is for a machine that you can throw away, as CI has them.
set -u
[ "${CI:-}" = true ] || { echo "this runs a node as root: it only runs in CI"; exit 1; }
dir=$(mktemp -d); bad=1
# A node takes no directory of another user.
sudo chown root "$dir"
vein() { sudo "$VEIN" --dir "$dir" "$@"; }
finish() { sudo pkill -f "$VEIN --dir $dir up"; sudo pkill -f "tcpdump -lni feth"; sleep 1; [ "$bad" = 0 ] || cat "$dir.log" "$dir.seen"; exit "$bad"; }
trap finish EXIT
wait_for() { local end=$((SECONDS + $1)); shift; until "$@" >/dev/null 2>&1; do [ $SECONDS -lt $end ] || return 1; sleep 0.3; done; }
need() { local what=$1; shift; if "$@"; then echo "ok    $what"; else echo "FAIL  $what"; netstat -rnf inet; exit 1; fi; }
# As root: macOS lets other programs ask everybody only once somebody has allowed them the local network, and says "No route to host" until then,
# also on the LAN. Nobody has, in CI. Sends one datagram to $1, with the port as its mark. From the address $3, bound to the interface with number $4, or from wherever the system likes.
say() { sudo perl -MSocket -e 'my ($to, $port, $from, $if) = @ARGV; socket(my $s, PF_INET, SOCK_DGRAM, 0); setsockopt($s, SOL_SOCKET, SO_BROADCAST, 1);
  bind($s, sockaddr_in(0, $from ? inet_aton($from) : INADDR_ANY)) or die "bind: $!\n"; !$if || setsockopt($s, IPPROTO_IP, 25, pack("I", $if)) or die "IP_BOUND_IF: $!\n";
  send($s, "x", 0, sockaddr_in($port, inet_aton($to))) or die "send: $!\n"' "$@"; }
seen() { grep -q "> $1.$2: UDP" "$dir.seen"; }

# Those of whole interfaces, whose gateway is a link. The others are neighbours, which come and go.
own_routes() { netstat -rnf inet | awk '($1 ~ /^255\./ || $1 ~ /^224/) && $2 ~ /^link/ && $4 !~ /^feth/' | sort; }
before=$(own_routes)
# A Mac that passes on packets for others does not keep to the routes of one interface. The test about forwarding leaves that on.
sudo sysctl -w net.inet.ip.forwarding=0
sudo "$VEIN" --dir "$dir" up --port 9831 >"$dir.log" 2>&1 &
need "the node runs" wait_for 10 vein status
net=$(vein net new home 10.9.0.0/24 open)
vein join "$net"
card() { ifconfig | awk '/^feth/ { sub(":.*", ""); i = $0 } /inet 10\.9\.0\.1 / { print i }' | grep .; }
need "it has its address" wait_for 20 card
card=$(card); number=$(ifconfig -v "$card" | sed -n 's/.*index \([0-9]*\).*/\1/p' | head -1)
sudo tcpdump -lni "$card" udp portrange 7101-7106 >"$dir.seen" 2>"$dir.dump" &
need "somebody listens to $card" wait_for 10 grep -q listening "$dir.dump"
port=7101
for to in 255.255.255.255 239.7.7.7; do
  need "a program with our address may ask $to" say $to $port 10.9.0.1
  need "and it goes to the network" wait_for 5 seen $to $port
  need "so may one that names only the interface" say $to $((port + 1)) "" "$number"
  need "and that goes there too" wait_for 5 seen $to $((port + 1))
  # The system may have no network at all for that, so whether it can be sent does not matter here.
  say $to $((port + 2)) 2>/dev/null; sleep 1
  need "one that names nothing does not ask the network" eval "! seen $to $((port + 2))"
  port=$((port + 3))
done
need "the routes of the other interfaces are as they were" test "$(own_routes)" = "$before"
vein leave "$net"
gone() { ! netstat -rnf inet | grep -q feth; }
need "after leaving, no route of ours is left" wait_for 10 gone
bad=0
