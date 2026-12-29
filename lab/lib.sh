# Builds small internets out of Linux network namespaces. Source this, then call the functions.
# Needs root, iproute2 and iptables. Every name starts with $LAB, so labs can run side by side.
#
#   internet            a bridge, 198.51.100.0/24
#   public NAME N       a machine at 198.51.100.N
#   nat NAME N [KIND] [LAN]
#                       a gateway at 198.51.100.N with LAN 192.168.N.0/24, or 192.168.LAN.0/24
#                       KIND: cone (default) keeps source ports, symmetric picks a random one per flow
#   behind NAME GW H    a machine at address H on the LAN of gateway GW
set -u
: "${LAB:=lab$$}"
: "${VEIN:=/root/vein-bin}"
[ -x "$VEIN" ] || { echo "no program at $VEIN: run lab/build.sh first"; exit 1; }
STATE=$(mktemp -d "/tmp/$LAB.XXXX")
PIDS=()
FAILED=0
PASSED=0
declare -A LAN_OF
# The IPv4 range of the network, a /24. `backbone` can pick another one.
RANGE=10.77.0.0/24

ns() { echo "$LAB-$1"; }
in_ns() { local n=$1; shift; ip netns exec "$(ns "$n")" "$@"; }

# Links are named after a counter: interface names are limited to 15 characters.
LINKS=0
wire() { # NS_A IF_A NS_B IF_B
  LINKS=$((LINKS + 1))
  local a="v$$a$LINKS" b="v$$b$LINKS"
  ip link add "$a" type veth peer name "$b"
  ip link set "$a" netns "$(ns "$1")" name "$2"
  ip link set "$b" netns "$(ns "$3")" name "$4"
  in_ns "$1" ip link set "$2" up
  in_ns "$3" ip link set "$4" up
}

# A run that was killed leaves its namespaces behind.
sweep() { ip netns list | awk '{print $1}' | grep "^$LAB-" | while read -r n; do ip netns pids "$n" | xargs -r kill 2>/dev/null; ip netns del "$n"; done; }
sweep
trap 'exit 1' TERM INT

space() { ip netns add "$(ns "$1")"; in_ns "$1" ip link set lo up; }

internet() { space net; in_ns net ip link add br0 type bridge; in_ns net ip link set br0 up; }

plug() { wire "$1" eth0 net "p$2"; in_ns net ip link set "p$2" master br0; in_ns "$1" ip addr add "198.51.100.$2/24" dev eth0; }

public() { space "$1"; plug "$1" "$2"; }

nat() {
  space "$1"; plug "$1" "$2"
  LAN_OF[$1]=${4:-$2}
  in_ns "$1" ip link add lan type bridge
  # A bridge has the lowest MAC of its ports, so by itself it would get another one when a machine comes or goes. The others
  # would then send to the old one for a while. No router does that.
  in_ns "$1" ip link set lan address "$(printf '02:00:00:00:00:%02x' "$2")"
  in_ns "$1" ip addr add "192.168.${LAN_OF[$1]}.1/24" dev lan
  in_ns "$1" ip link set lan up
  in_ns "$1" sysctl -qw net.ipv4.ip_forward=1
  local random=""
  [ "${3:-cone}" = symmetric ] && random="--random-fully"
  in_ns "$1" iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE $random
  in_ns "$1" iptables -A FORWARD -i lan -j ACCEPT
  in_ns "$1" iptables -A FORWARD -m state --state ESTABLISHED,RELATED -j ACCEPT
  in_ns "$1" iptables -P FORWARD DROP
  # Like a home router, ignore strangers. Answering them would claim the port and break hole punching.
  in_ns "$1" iptables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
  in_ns "$1" iptables -A INPUT -i lan -j ACCEPT
  in_ns "$1" iptables -P INPUT DROP
}

behind() {
  local n=${LAN_OF[$2]}
  space "$1"; wire "$1" eth0 "$2" "h$3"
  in_ns "$2" ip link set "h$3" master lan
  in_ns "$1" ip addr add "192.168.$n.$3/24" dev eth0
  in_ns "$1" ip route add default via "192.168.$n.1"
}

# Unplugs NAME and plugs it in behind another gateway. Its programs keep running.
move() { # NAME GW H
  local n=${LAN_OF[$2]}
  in_ns "$1" ip link del eth0
  wire "$1" eth0 "$2" "h$3"
  in_ns "$2" ip link set "h$3" master lan
  in_ns "$1" ip addr add "192.168.$n.$3/24" dev eth0
  in_ns "$1" ip route add default via "192.168.$n.1" dev eth0
}

# Another network card for NAME, behind GW. The system prefers the first, since this one has a higher metric.
second_card() { # NAME CARD GW H
  local n=${LAN_OF[$3]}
  wire "$1" "$2" "$3" "h$4"
  in_ns "$3" ip link set "h$4" master lan
  in_ns "$1" ip addr add "192.168.$n.$4/24" dev "$2"
  in_ns "$1" ip route add default via "192.168.$n.1" dev "$2" metric 600
  # With 1 the system drops answers that come in on a card it would not use itself.
  for i in all eth0 "$2"; do in_ns "$1" sysctl -qw "net.ipv4.conf.$i.rp_filter=2"; done
}

# Cuts everyone behind GW off from the heart and the controller, and leaves direct paths alone.
strand() { for h in 198.51.100.1 198.51.100.2; do in_ns "$1" iptables -I FORWARD -s $h -j DROP; in_ns "$1" iptables -I FORWARD -d $h -j DROP; done; }
# Members tell each other of a change in the network with one kind of message, NET_NEWS, and its packets are 236 bytes long with the headers of IPv4 and UDP. The router
# GATEWAY loses them on their way in, so whoever is behind it hears of changes from the controller alone. Anything else of that length is lost too.
hush() { in_ns "$1" iptables -I FORWARD -i eth0 -p udp -m length --length 236 -j DROP; }
unhush() { in_ns "$1" iptables -D FORWARD -i eth0 -p udp -m length --length 236 -j DROP; }
hushed() { in_ns "$1" iptables -nvxL FORWARD | awk '/length 236/ { n += $1 } END { print n + 0; exit !n }'; } # Whether there was any
unstrand() { for h in 198.51.100.1 198.51.100.2; do in_ns "$1" iptables -D FORWARD -s $h -j DROP; in_ns "$1" iptables -D FORWARD -d $h -j DROP; done; }

vein_in() { local n=$1; shift; in_ns "$n" "$VEIN" --dir "$STATE/$n" "$@"; }

node() { # NAME [options for vein up]
  local n=$1; shift
  ip netns exec "$(ns "$n")" "$VEIN" --dir "$STATE/$n" up "$@" >>"$STATE/$n.log" 2>&1 &
  PIDS+=($!)
  eval "PID_$n=$!"
}

wait_for() { # SECONDS COMMAND...
  local end=$(($(date +%s%N) + $1 * 1000000000)); shift
  until "$@" >/dev/null 2>&1; do
    [ "$(date +%s%N)" -gt "$end" ] && return 1
    sleep 0.1
  done
}

check() { # DESCRIPTION COMMAND...
  local what=$1; shift
  if "$@" >"$STATE/last" 2>&1; then PASSED=$((PASSED + 1)); echo "ok    $what"
  else FAILED=$((FAILED + 1)); echo "FAIL  $what"; sed 's/^/      /' "$STATE/last" | tail -5; fi
}

# In this shell, not a new one: a new one does not know our functions, and "not found" would count as refuted.
fails() { ! "$@"; }
refute() { local what=$1; shift; check "$what" fails "$@"; }

address_of() { "$VEIN" --dir "$STATE/$1" id | awk '/^address/ {print $2}'; }
key_of() { "$VEIN" --dir "$STATE/$1" id | awk '/^key/ {print $2}'; }

# A heart and a controller on public addresses, and the network called "lab".
backbone() { # [RANGE, a /24]
  RANGE=${1:-$RANGE}
  internet; public heart 1; public ctl 2
  HEART="$(key_of heart)@198.51.100.1:9797"
  node heart --serve-heart
  node ctl --heart "$HEART"
  wait_for 5 vein_in ctl status
  NET=$(vein_in ctl net new lab "$RANGE")
}

# Joins NAME to the network at address LAST of its range.
admit() { # NAME LAST [heart string]
  node "$1" --heart "${3:-$HEART}"
  wait_for 5 vein_in "$1" status
  vein_in "$1" join "$NET" >/dev/null
  wait_for 10 has_asked "$1"
  vein_in ctl net approve "$NET" "$(address_of "$1")" "${RANGE%.*}.$2" >/dev/null
  vein_in ctl net name "$NET" "$(address_of "$1")" "$1" >/dev/null
}
# The same, and waits for its interface.
member() { admit "$@"; wait_for 10 has_addresses "$1" "$2"; }
has_addresses() { in_ns "$1" ip -4 addr show dev vein0 to "${RANGE%.*}.$2" up | grep -q . && [ -n "$(v6_of "$1")" ]; }
v6_of() { in_ns "$1" ip -6 -o addr show dev vein0 scope global -tentative 2>/dev/null | awk '{print $4}' | cut -d/ -f1; }
has_asked() { vein_in ctl net members "$NET" | grep -q "$(address_of "$1")"; }

path_is() { # FROM TO direct|relayed|"direct ADDRESS:"
  vein_in "$1" peers | grep "$(address_of "$2")" | grep -qF "$3"
}

# Whether `vein path` gives a reason with these words. With pings, since a pair that says nothing looks for no path.
why_is() { vein_in "$1" path "$2"; vein_in "$1" path "$2" | grep "^why " | grep -qF "$3"; } # FROM TO WORDS
pings() { in_ns "$1" ping -c2 -i0.2 -W1 "$2"; } # FROM ADDRESS
pings_and() { in_ns "$1" ping -c2 -i0.3 -W1 "$2" >/dev/null; shift 2; "$@"; } # FROM ADDRESS COMMAND...

# Pings until the pair's path is what it should be: a pair that says nothing looks for none.
pings_to() { in_ns "$1" ping -c1 -W1 "$2" && path_is "$1" "$4" "$3"; } # FROM ADDRESS WAY TO, with WAY as in path_is
# Stops a ping that the lab has started in the background, with its number in PING_NAME.
stop_ping() { local p; eval "p=\$PING_$1"; kill -INT "$p"; wait "$p"; } # NAME

controller_is() { vein_in "$1" networks --json | grep -o '"controller":"[0-9a-z]*"' | grep -q "\"$2\""; } # NAME ADDRESS
# What the owner of the network runs, on a machine of their own without a node.
owner() { (mkdir -p "$STATE/owner" && cd "$STATE/owner" && "$VEIN" --dir "$STATE/owner/none" "$@"); }

# Run from the EXIT trap. The status says whether every check passed, not how the last command went.
finish() {
  trap '' TERM INT
  for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done
  wait 2>/dev/null
  [ "$FAILED" -gt 0 ] && for f in "$STATE"/*.log; do echo "--- $(basename "$f")"; tail -15 "$f"; done
  sweep
  rm -rf "$STATE"
  echo "$PASSED passed, $FAILED failed"
  [ "$FAILED" -eq 0 ] && [ -n "$COMPLETE" ] && exit 0
  exit 1
}

# The last line of every lab. A script that dies halfway never gets here, and fails.
COMPLETE=
complete() { COMPLETE=yes; }

# Starts a helper in the background that `finish` stops. Its output goes to $STATE/NAME.
background() { # NAME MACHINE COMMAND...
  local out=$STATE/$1 n=$2; shift 2
  ip netns exec "$(ns "$n")" "$@" >"$out" 2>&1 &
  PIDS+=($!)
  LAST_PID=$!
}

listening() { [ -n "$(in_ns "$1" ss -Hltn "sport = :$2")" ]; } # MACHINE PORT

# Stops a node and passes on its status. `node` with the same name starts it again.
stop() { local p; eval "p=\$PID_$1"; kill "-${2:-TERM}" "$p"; wait "$p" 2>/dev/null; } # NAME [SIGNAL]
# Kills a node without letting it say goodbye.
crash() { stop "$1" KILL; return 0; }

seconds() { date +%s.%N; }
since() { awk -v a="$1" -v b="$(seconds)" 'BEGIN { printf "%.1f", b - a }'; }

# One number from what a node says about its network: netconfRevision, dropped, members.
network_says() { vein_in "$1" networks --json | grep -o "\"$2\":[0-9]*" | cut -d: -f2; } # NAME FIELD

# Passes when every ping of COMMAND had an answer. Shows the summary line.
lossless() { "$@" >"$STATE/lossless"; grep 'packet loss' "$STATE/lossless"; grep -q ' 0% packet loss' "$STATE/lossless"; }

# Whether a ping that was stopped with SIGINT had every answer. It counts the request that was still on its way
# as lost, so look for holes in the sequence numbers, and forgive only the last two.
unbroken() { # FILE
  awk '/icmp_seq=/ { match($0, /icmp_seq=[0-9]+/); n = substr($0, RSTART + 9, RLENGTH - 9) + 0
                     if (n > last + 1) { print "lost " last + 1 " to " n - 1 ", before " $1; bad = 1 }
                     if (n > last) last = n }
       /packets transmitted/ { sent = $1 }
       END { print last " answered of " sent " sent"; exit bad || !last || sent - last > 2 }' "$1"
}

# The longest silence, in seconds, between replies in the output of `ping -D`, from the time FROM on.
longest_gap() { # FILE FROM
  tr -d '[]' <"$1" | awk -v from="$2" '/ time=/ { if (last && $1 > from && $1 - last > gap) gap = $1 - last; last = $1 } END { printf "%.1f", gap }'
}
