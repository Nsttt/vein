#!/bin/bash
# Builds the image from out/linux and uses it as somebody who has never seen Vein would: a network made in the browser, a
# machine that joins it through the heart in the container, one that joins by itself, restarts, and a console of its own for a node
# elsewhere. A last one gets the network of the host, as on a NAS.
#   packaging/container/test.sh        needs docker, curl and out/linux
# It takes two minutes. Everything it makes is called vein-container-test, listens on 127.0.0.1 and is gone afterwards. Only the machine with the
# network of the host is on the host itself, with an interface tapvein0, and that is gone afterwards too.
set -u
here=$(cd "$(dirname "$0")" && pwd)
name=vein-container-test
# In the checkout, since the Docker of a Mac may not see the temporary directory, and shows an empty one instead. SCRATCH names another.
scratch=${SCRATCH:-$(cd "$here/../.." && pwd)/out}
# What is below has paths without quotes.
[[ $scratch != *[[:space:]]* ]] || scratch=${TMPDIR:-/tmp}
mkdir -p "$scratch"; scratch=$(cd "$scratch" && pwd)
work=$(mktemp -d "$scratch/container.XXXXXX") || exit 1
free_port() { local p; while p=$((20000 + RANDOM % 20000)); (: <"/dev/tcp/127.0.0.1/$p") 2>/dev/null; do :; done; echo "$p"; }
export VEIN_IMAGE=$name VEIN_PORT=$(free_port) VEIN_CONSOLE_PORT=$(free_port) VEIN_CONSOLE_HOSTS='vein.example.com, nas:8443'
export COMPOSE_PROJECT_NAME=$name COMPOSE_FILE=$here/compose.yaml
# Not what somebody has set for their own.
export COMPOSE_DISABLE_ENV_FILE=1; unset VEIN_HEART VEIN_UI VEIN_JOIN
compose() { docker compose "$@"; }
nas() { docker compose -p $name-nas -f "$work/nas.yaml" "$@"; }
no_card() { docker run --rm --network host --cap-add NET_ADMIN --entrypoint ip $name link del tapvein0 >/dev/null 2>&1; }
clean() {
  if [ -e "$work/nas.yaml" ]; then nas down -t 5 >/dev/null 2>&1; fi
  # The interface outlasts its container. It is ours only if there was none before.
  if [ -e "$work/ours" ]; then no_card; fi
  # First, since these are on the network of the others.
  docker rm -fv $name-member $name-squatter $name-far $name-alone $name-self $name-denied $name-lost $name-bad $name-plain $name-dead $name-listed $name-share >/dev/null 2>&1
  compose down -v -t 2 --remove-orphans >/dev/null 2>&1
  docker volume rm $name-alone $name-far $name-self $name-listed $name-nas >/dev/null 2>&1; docker network rm $name-far >/dev/null 2>&1; docker image rm -f $name >/dev/null 2>&1
  rm -rf "$work"
}
clean; mkdir -p "$work"
trap clean EXIT; trap 'exit 1' INT TERM
# Without the common hearts, so that nothing here depends on them, or bothers them.
AORTA= "$here/build.sh" $name >"$work/build" 2>&1 || { tail -n 20 "$work/build"; exit 1; }

passed=0 failed=0
check() { # DESCRIPTION SCRIPT
  local said from=$SECONDS
  if said=$(eval "$2" 2>&1); then passed=$((passed + 1)); echo "ok    $1 ($((SECONDS - from)) s)"
  else failed=$((failed + 1)); echo "FAIL  $1"; tail -n 8 <<<"$said" | sed 's/^/      /'; fi
}
wait_for() { # SECONDS SCRIPT
  for ((i = 0; i < $1 * 5; i++)); do eval "$2" >/dev/null 2>&1 && return; sleep 0.2; done
  echo "gave up waiting for: $2"; tail -c 400 "$work/said" 2>/dev/null; return 1
}
# A browser at the console on port $at. It keeps the answer in $work/said.
at=$VEIN_CONSOLE_PORT
get() { curl -s -m 20 -b "$work/jar" -c "$work/jar" -o "$work/said" -w '%{http_code}' "$@"; }
ask() { local m=$1 p=$2; shift 2; [ "$(get -X "$m" -H "Origin: http://localhost:$at" "$@" "http://localhost:$at$p")" = 200 ] || { cat "$work/said"; return 1; }; } # METHOD PATH [curl arguments]
login() { ask POST /console/login -d "{\"user\":\"admin\",\"password\":\"$1\"}"; }
says() { grep -qF -- "$1" "$work/said" || { cat "$work/said"; return 1; }; }
password() { "$@" 2>&1 | sed -n 's/^.*password: //p' | tr -d '\r'; } # COMMAND THAT PRINTS THE LOG
in_node() { compose exec -T node "$@"; }
in_console() { compose exec -T console "$@"; }
member() { docker exec $name-member "$@"; }

echo "== the node and its console"
check "the image has its license, and names it" '[ "$(docker image inspect -f "{{index .Config.Labels \"org.opencontainers.image.licenses\"}}" $name)" = MIT ] && docker run --rm --entrypoint grep $name -q "^MIT License" /usr/share/doc/vein/LICENSE'
check "starts" 'compose up -d && wait_for 10 "ask GET /console/"'
secret=$(password compose logs --no-color console)
check "the log has one password" '[ "$(wc -w <<<"$secret")" -eq 1 ]'
check "a stranger gets nothing" '[ "$(get "http://localhost:$at/api/status")" = 401 ]'
check "the password from the log logs in, and the node answers" 'login "$secret" && says "\"node\":true"'
check "also at 127.0.0.1 and at the names from VEIN_CONSOLE_HOSTS" 'for h in "127.0.0.1:$at" vein.example.com nas:8443; do [ "$(get -H "Host: $h" "http://127.0.0.1:$at/console/")" = 200 ] || exit 1; done'
check "at no other" '[ "$(get -H "Host: evil.example" "http://127.0.0.1:$at/console/")" = 403 ]'
check "it has the token for the controller only" 'ask GET /api/status && says "\"access\":\"controller\"" && [ "$(get "http://localhost:$at/api/network")" = 403 ]'
check "the node is not open to this machine" '[ "$(curl -s -m 5 -o /dev/null -w "%{http_code}" "http://127.0.0.1:$VEIN_PORT/status")" != 200 ]'

echo "== what the console may do"
check "it runs as a user without rights" '[ "$(in_console id -u)" = 9798 ] && [ "$(in_console grep -cE "^Cap(Inh|Prm|Eff|Bnd|Amb):.0000000000000000$" /proc/1/status)" = 5 ] && in_console grep -q "^NoNewPrivs:.1$" /proc/1/status'
check "it cannot write outside of its directory" '! in_console sh -c "touch /etc/x || touch /tmp/x || touch /run/vein/x" && in_console touch /var/lib/vein-console/x && in_console rm /var/lib/vein-console/x'
check "it has no state of the node" '! in_console ls /var/lib/vein && [ -z "$(compose run --rm -T --no-deps --user 0 --entrypoint ls console -A /var/lib/vein)" ]'
check "nor another token than the small one" '[ "$(in_console ls -A /run/vein)" = token ] && [ "$(in_console cat /run/vein/token)" = "$(in_node cat /var/lib/vein/controllertoken.secret)" ]'
check "it does not see the processes of the node" '[ "$(in_console sh -c "cat /proc/[0-9]*/comm" | grep -c "^vein$")" = 1 ]'

echo "== a network"
check "without a heart there is no invite, and the page can make a network all the same" 'ask POST /api/controller/network -d "{\"name\":\"home\",\"subnet\":\"10.77.0.0/24\"}" && says "\"name\":\"home\"" && says "\"invite\":\"\""'
net=$(sed -n 's/.*"nwid":"\([^"]*\)".*/\1/p' "$work/said")
check "an address that is none stops the node, and says why" '! compose run --rm -T --no-deps -e VEIN_HEART="not an address" node 2>"$work/said" && says "VEIN_HEART takes the public address"'
check "nor does one that only this machine reaches" 'for h in localhost 127.0.0.1:9797 "[::1]"; do ! compose run --rm -T --no-deps -e VEIN_HEART="$h" node 2>"$work/said" && says "where no other machine finds this one" || exit 1; done'
check "VEIN_HEART makes it one" 'VEIN_HEART=192.0.2.9 compose up -d && wait_for 15 "ask GET /api/controller/network && says @192.0.2.9:9797/"'
artery=$(in_node vein arteries --json | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
export VEIN_HEART=node
check "a wrong address can be put right, and it is the same artery" 'compose up -d && wait_for 15 "ask GET /api/controller/network && grep -q vein1/ $work/said && ! says 192.0.2.9" && [ "$(in_node vein arteries --json | grep -o "\"id\"" | wc -l)" -eq 1 ] && in_node vein arteries | grep -q "$artery"'
invite=$(sed -n 's/.*"invite":"\([^"]*\)".*/\1/p' "$work/said") id=$(in_node vein id | sed -n 's/^address *//p')
check "the key of the artery is in the volume, for root only" '[ "$(in_node stat -c "%a %u" /var/lib/vein/artery.json)" = "600 0" ] && in_node vein arteries | grep -q $id && [ "$(in_node stat -c %a /var/lib/vein/artery-next.json)" = 600 ] && ! in_node test -e /var/lib/vein/artery-next.json.new'
check "another container joins with the invite and nothing else" 'docker run -d --name $name-member --network ${name}_default --cap-add NET_ADMIN --device /dev/net/tun --sysctl net.ipv6.conf.default.accept_ra=0 $name &&
  wait_for 10 "member vein status" && member vein join "$invite" && wait_for 15 "member vein status | grep -q ONLINE"'
check "the node joins its own network" 'in_node vein join "$net"'
members=/api/controller/network/$net/member
other=$(member vein id | sed -n 's/^address *//p')
check "the console sees both ask" 'wait_for 15 "ask GET $members && says $other && says $id"'
check "and lets them in" 'for a in $id $other; do ask POST $members/$a -d "{\"authorized\":true}" || exit 1; done'
ip_of() { ask GET "$members/$1" && sed -n 's/.*"ipAssignments":\["\([0-9.]*\)".*/\1/p' "$work/said"; }
near=$(ip_of "$id") far=$(ip_of "$other")
pings='wait_for 20 "member ping -c1 -W1 $near" && wait_for 20 "in_node ping -c1 -W1 $far"'
check "they ping each other" "[ -n '$near' ] && [ '$near' != '$far' ] && $pings"

echo "== a machine that joins by itself"
# Docker looks every second here and believes the first answer, or this would take minutes.
joins() { # NAME INVITES [arguments of docker run]
  local n=$1 invites=$2; shift 2
  docker run -d --name "$name-$n" --network ${name}_default --cap-add NET_ADMIN --device /dev/net/tun --sysctl net.ipv6.conf.default.accept_ra=0 \
    --health-interval 1s --health-start-period 1ms --health-retries 1 -e VEIN_JOIN="$invites" "$@" $name
}
inside() { local n=$1; shift; docker exec "$name-$n" "$@"; }
address_in() { inside "$1" vein id | sed -n 's/^address *//p'; }
health() { docker inspect -f '{{.State.Health.Status}}{{"\n"}}{{range .State.Health.Log}}{{.Output}}{{end}}' "$1"; }
# The state, and what the last look said.
health_is() { local h; h=$(health "$name-$1"); echo "$h"; [ "$(head -n 1 <<<"$h")" = "$2" ] && tail -n 1 <<<"$h" | grep -qF -- "$3"; } # NAME STATE TEXT
logged() { local n; n=$(docker logs "$name-$1" 2>&1 | grep -cF -- "$2"); [ "$n" = "$3" ] || { docker logs "$name-$1" 2>&1; echo "$n times: $2"; return 1; }; } # NAME TEXT TIMES
check "Docker looks every 10 seconds, and finds node and console healthy" '[ "$(docker image inspect -f "{{.Config.Healthcheck.Interval}}" $name)" = 10s ] &&
  for c in node console; do wait_for 25 "health $(compose ps -q $c) | grep -qx healthy" || { health "$(compose ps -q $c)"; exit 1; }; done'
check "they start with an invite and nothing else" 'joins self "$invite" -v $name-self:/var/lib/vein && joins denied "$invite" && joins bad "${invite%/}" && joins lost "${invite%@*}@192.0.2.9:9797/" && joins plain ""'
check "waiting: the log says so once, with the address to approve, and it is not healthy" 'wait_for 15 "inside self vein status" && self=$(address_in self) &&
  wait_for 15 "health_is self unhealthy \"network $net: waiting for approval. Whoever runs it has to approve $self\"" && sleep 3 &&
  logged self "network $net: looking for its controller" 1 && logged self "network $net: waiting for approval. Whoever runs it has to approve $self" 1 && logged self "is up on" 0'
self=$(address_in self) denied=$(address_in denied)
check "denied: the same" 'wait_for 15 "ask GET $members && says $denied" && ask POST $members/$denied -d "{\"denied\":true}" && wait_for 20 "health_is denied unhealthy \"network $net: denied\" && logged denied \"network $net: denied. Whoever runs it has denied $denied\" 1"'
check "up: the log says so once, it is healthy, and it answers" 'ask POST $members/$self -d "{\"authorized\":true}" && wait_for 20 "health_is self healthy ok && logged self \"($net) is up on vein0 as\" 1" && wait_for 20 "in_node ping -c1 -W1 $(ip_of $self)"'
check "a broken invite is named in the log, and it is not healthy" 'wait_for 5 "health_is bad unhealthy \"VEIN_JOIN: a part of this invite is missing\"" && logged bad "VEIN_JOIN: a part of this invite is missing: copy all of it" 1'
check "without invites, and before anybody gives it a heart, it is healthy" 'wait_for 5 "health_is plain healthy ok"'
check "a restart keeps the identity, and joins nothing again" 'docker restart -t 5 $name-self && wait_for 20 "health_is self healthy ok" && [ "$(address_in self)" = "$self" ] && logged self "joined network $net" 1 && wait_for 20 "in_node ping -c1 -W1 $(ip_of $self)"'
second=$(in_node vein net new second 10.78.0.0/24) invite2=$(in_node vein net invite second)
check "another invite joins that network too, at once if it was approved before, and stays on the first" 'docker rm -f $name-self && [ "$(docker run --rm -v $name-self:/var/lib/vein $name id | sed -n "s/^address *//p")" = "$self" ] && in_node vein net expect second $self &&
  joins self "$invite2" -v $name-self:/var/lib/vein && wait_for 20 "health_is self healthy ok" && logged self "network $second: waiting" 0 && [ "$(inside self vein networks | grep -c " ok$")" = 2 ]'
check "no heart: the log says so once, and it is not healthy" 'wait_for 30 "health_is lost unhealthy \"no heart answers\" && logged lost \"no heart answers\" 1" && logged lost "network $net: looking for its controller" 1'
check "the container is the node: a dead one ends it" '[ "$(inside self cat /proc/1/comm)" = vein ] && joins dead "" --init && wait_for 10 "health_is dead healthy ok" &&
  inside dead sh -c "for p in /proc/[0-9]*; do [ \"\$(cat \$p/comm)\" != vein ] || kill -9 \${p#/proc/}; done"; wait_for 5 "[ \"\$(docker inspect -f \"{{.State.Status}} {{.State.ExitCode}}\" $name-dead)\" = \"exited 137\" ]" || { docker inspect -f "{{.State.Status}} {{.State.ExitCode}}" $name-dead; false; }'
docker rm -fv $name-denied $name-lost $name-bad $name-plain $name-dead >/dev/null 2>&1

echo "== a machine that gives the container its own network"
# The YAML that people paste into TrueNAS. Only what is different here changes: the image, a volume in place of the dataset, a port that is free, and the name of our heart.
# That one is behind a bridge of Docker, which the YAML rules out.
heart_at=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$(compose ps -q net)") nas_invite=$(in_node vein net invite home once nas 2>/dev/null | grep -o 'vein1-secret/[^ ]*' | tr -d '\r')
awk '/^```yaml$/ { on = 1; next } /^```$/ { on = 0 } on' "$here/../../web/site/src/content/docs/docs/machine/truenas.md" |
  sed -e "s|ghcr.io/nsttt/vein|$name|" -e "s|/mnt/tank/vein|$name-nas|" -e "s|vein1-secret/\.\.\.|$nas_invite|" -e "s|\"interfacePrefix\":|\"port\": $(free_port), &|" \
    -e 's|, "br-"||' -e "s|network_mode: host|&\n    extra_hosts: [\"node:$heart_at\"]|" >"$work/nas.yaml"
printf 'volumes: { %s-nas: { external: true } }\n' $name >>"$work/nas.yaml"; docker volume create $name-nas >/dev/null
# What the host itself has.
on_host() { docker run --rm --network host --entrypoint sh $name -c "$1"; }
in_nas() { nas exec -T vein "$@"; }
nas_up() { nas up -d "$@" && wait_for 25 "in_nas vein health" || { nas logs --no-color; in_nas vein health; return 1; }; }
nothing_left() { local left; left=$(on_host "ip -o addr; ip -o link; ip route show table all; ip -6 route show table all; ip rule; ip -6 rule" | grep -E "tapvein|10\.77\.0\."); [ -z "$left" ] || { echo "$left"; return 1; }; }
# The interface stays, for what others have built on it, but nothing goes into it.
card() { on_host "cat /sys/class/net/tapvein0/ifindex"; }
only_card() { card >/dev/null && [ -z "$(on_host "ip -o addr show dev tapvein0 scope global; ip route show table all; ip -6 route show table all" | grep -E "10\.77\.0\.|inet|proto 118")" ]; }
check "nothing of ours is on it before" 'nothing_left && : >"$work/ours"'
check "it joins with the YAML of the guide, and nothing else" '[ -n "$nas_invite" ] && nas_up'
nas_ip=$(on_host "ip -o -4 addr show dev tapvein0" | sed -n 's/.* inet \([0-9.]*\).*/\1/p') nas_id=$(in_nas vein id)
check "interface, address and route are on the host, and no member can pose as a router" '[ -n "$nas_ip" ] && on_host "ip route" | grep -q "^10.77.0.0/24 dev tapvein0" && [ "$(on_host "cat /proc/sys/net/ipv6/conf/tapvein0/accept_ra")" = 0 ]'
share=$(free_port)
check "a member reaches what the host serves" 'docker run -d --name $name-share --network host --entrypoint perl $name -MIO::Socket::INET -e "\$s = IO::Socket::INET->new(Listen => 5, LocalPort => $share, ReuseAddr => 1) or die; while (\$c = \$s->accept) { print \$c qq(a share\n); close \$c }" &&
  wait_for 20 "member ping -c1 -W1 $nas_ip" && wait_for 10 "member timeout 3 bash -c \"head -n 1 </dev/tcp/$nas_ip/$share\" | grep -qx \"a share\""'
docker rm -f $name-share >/dev/null 2>&1
check "a new container is the same machine, with the same address" 'nas_up --force-recreate -t 5 && [ "$(in_nas vein id)" = "$nas_id" ] && on_host "ip -o -4 addr show dev tapvein0" | grep -qF " $nas_ip/24 " && wait_for 20 "member ping -c1 -W1 $nas_ip"'
first=$(card)
check "when it stops its interface stays, without addresses and routes" 'nas stop -t 10 && wait_for 5 only_card'
check "after a kill the next start goes on with the same interface" 'nas start && wait_for 25 "in_nas vein health" && nas kill && nas start && wait_for 25 "in_nas vein health" && [ -n "$first" ] && [ "$(card)" = "$first" ] &&
  [ "$(on_host "ip -o -4 addr show dev tapvein0" | grep -c " $nas_ip/24 ")" = 1 ] && wait_for 20 "member ping -c1 -W1 $nas_ip"'
# On an interface that is there the setting is off already.
nas stop -t 10 >/dev/null 2>&1; no_card
# A host that has the setting off for each new interface needs no mount.
[ "$(on_host "cat /proc/sys/net/ipv6/conf/default/accept_ra")" = 0 ] || check "without the settings of the host the interface stays down, and it says why" 'grep -v vein-ipv6 "$work/nas.yaml" >"$work/less.yaml" && docker compose -p $name-nas -f "$work/less.yaml" up -d -t 5 &&
  wait_for 25 "nas logs --no-color | grep -q \"cannot turn off accept_ra on tapvein0.*/run/vein-ipv6\"" && ! on_host "ip -o link show tapvein0 up" | grep tapvein0 && ! in_nas vein health'
check "nothing is left once it has left the network" 'nas_up -t 5 && in_nas vein leave $net && wait_for 5 nothing_left'
nas down -t 5 >/dev/null 2>&1; docker volume rm $name-nas >/dev/null 2>&1
# It takes a node half a minute to be sure that its heart is gone. The next section is as long.
docker network disconnect ${name}_default $name-self

echo "== restarts"
check "the node alone may restart" "compose restart -t 5 node && wait_for 10 'ask GET /api/status'"
check "it may also fail, and comes back" "in_node sh -c 'kill 1'; sleep 1; wait_for 15 'ask GET /api/status' && $pings"
check "everything restarts" 'compose restart -t 5 && wait_for 15 "login \"$secret\""'
# As somebody does it who has loaded the next image: the containers are new ones, and only the volumes stay.
printf 'FROM %s\nLABEL next=1\n' $name | docker build -q -t $name - >/dev/null
was=$(compose ps -q node) node_id=$(in_node vein id)
check "an update replaces the containers, and node, network, setting and password stay" 'in_node vein set $net allowGlobal=1 && compose up -d -t 5 && [ "$(compose ps -q node)" != "$was" ] && wait_for 20 "login \"$secret\" && ask GET /api/status" &&
  [ "$(in_node vein id)" = "$node_id" ] && [ "$(in_node vein get $net allowGlobal | tr -d "\r")" = 1 ]'
check "the network is still there, and its members" 'ask GET /api/controller/network && says "$net" && ask GET $members && says "$other" && '"$pings"
check "a machine that lost its heart meanwhile says so once, and is not healthy, though its networks are still there" 'wait_for 60 "health_is self unhealthy \"no heart answers\" && logged self \"no heart answers\" 1" && [ "$(inside self vein networks | grep -c " ok$")" = 2 ]'
check "until the heart answers again" 'docker network connect ${name}_default $name-self && wait_for 40 "health_is self healthy ok && logged self \"a heart answers\" 1"'
check "a network that somebody left stays left after a restart, and that is not healthy" 'inside self vein leave $second && docker restart -t 5 $name-self && wait_for 20 "health_is self unhealthy \"this machine is not on network $second\"" && logged self "network $second was left here, so VEIN_JOIN does not join it again" 1 && ! inside self vein networks | grep $second'
docker rm -fv $name-self >/dev/null 2>&1
check "containers can be made anew" 'compose down -t 5 && VEIN_CONSOLE_HOSTS=other.example compose up -d && wait_for 15 "login \"$secret\"" && ask GET /api/controller/network && says "$net" && wait_for 15 "ask GET $members/$other"'
check "without another password, and with the names from the first time" '[ -z "$(password compose logs --no-color console)" ] && [ "$(get -H "Host: vein.example.com" "http://127.0.0.1:$at/console/")" = 200 ]'

check "the artery is made once" '[ "$(in_node sh -c "ls /var/lib/vein/arteries.d/*.artery" | wc -l)" -eq 1 ] && ! compose logs --no-color node | grep -q "is a heart now" && in_node rm /var/lib/vein/artery.json /var/lib/vein/artery-next.json && compose restart -t 5 node && wait_for 10 "ask GET /api/controller/network && says $invite" && ! in_node test -e /var/lib/vein/artery.json'
check "without its key a new address is not taken, and it says so" 'VEIN_HEART=192.0.2.9 compose up -d && wait_for 15 "login \"$secret\" && ask GET /api/controller/network && says $invite" && compose logs --no-color node | grep -q "Put artery.json back"; r=$?; compose up -d; wait_for 15 "ask GET /api/status"; [ $r = 0 ]'

echo "== the page over the Vein network"
from_member() { docker exec $name-member bash -c "exec 3<>/dev/tcp/$near/9798; printf 'GET /console/ HTTP/1.1\\r\\nHost: $near:9798\\r\\n\\r\\n' >&3; head -n 1 <&3"; }
check "not before console.conf names the address" 'wait_for 15 "from_member | grep -q 403"'
check "then a member can open it" 'in_console cat /var/lib/vein-console/console.conf | sed "s/\"hosts\": \[/&\"$near\", /" >"$work/conf" && grep -q "$near" "$work/conf" &&
  compose run --rm -T --no-deps --entrypoint sh console -c "cat >/var/lib/vein-console/console.conf" <"$work/conf" && compose restart -t 5 console && wait_for 15 "from_member | grep -q 200"'

echo "== a page of your own"
mkdir -p "$work/ui"; cp "$here"/../../web/example/* "$work/ui/"; chmod -R go+rX "$work" "$work/ui"
check "VEIN_UI is all it takes, and the settings stay" 'VEIN_UI=$work/ui compose up -d && wait_for 15 "login \"$secret\"" && [ "$(get "http://localhost:$at/")" = 200 ] && says app.js && [ "$(get "http://localhost:$at/app.js")" = 200 ] && ask GET /api/controller/network && says "$net"'
check "ours is still at /console/, and nobody writes into yours" 'ask GET /console/ && says "data-mode=\"console\"" && ! in_console touch /ui/x'
check "a directory without a page is said, and changes nothing" 'mkdir -p $work/empty && touch $work/empty/x && VEIN_UI=$work/empty compose up -d && wait_for 15 "login \"$secret\"" && [ "$(get "http://localhost:$at/")" = 302 ] && compose logs --no-color console | grep -q "no index.html"'
# On a Mac Docker opens every directory of the user, and may not make one that is missing among them.
closed=$work/closed missing=$work/typo; [ "$(uname -s)" != Darwin ] || { closed=; missing=/tmp/$name-typo; }
check "so is one that is closed, and one that is not there" 'mkdir -p $work/closed && cp $work/ui/index.html $work/closed/ && chmod 700 $work/closed && for d in $closed $missing; do VEIN_UI=$d compose up -d && wait_for 15 "compose logs --no-color console | grep -q \"no index.html in $d\"" || exit 1; done'
check "without it, ours is at the start again" 'compose up -d && wait_for 15 "login \"$secret\"" && [ "$(get "http://localhost:$at/")" = 302 ]'

echo "== a console alone, and a node elsewhere"
docker network create $name-far >/dev/null
# Its state is on a volume: a directory of whoever runs this belongs to another user in there, and a node refuses that.
far_node() { docker run -d --name $name-far --network $name-far -v "$name-far:/var/lib/vein" --entrypoint sh $name -c '
  echo "{\"apiListen\": \"$(hostname -i | cut -d" " -f1):9799\", \"allowManagementFrom\": [\"$(hostname -i | cut -d" " -f1)/16\"]}" >/var/lib/vein/vein.conf && exec vein up'; }
mkdir -m 700 "$work/token"
check "a node starts" 'far_node && wait_for 10 "docker logs $name-far 2>&1 | grep -q \"other machines can use the API\""'
docker exec $name-far cat /var/lib/vein/controllertoken.secret >"$work/token/token"; chmod 755 "$work/token"; chmod 444 "$work/token/token"
at=$(free_port); rm -f "$work/jar"
alone="docker run --name $name-alone --network $name-far --user vein-console --read-only --cap-drop ALL -p 127.0.0.1:$at:9798 -v $name-alone:/var/lib/vein-console -v $work/token:/run/vein:ro
  -e CREDENTIALS_DIRECTORY=/run/vein -e VEIN_NODE=$name-far:9799 -e VEIN_CONSOLE_LISTEN=0.0.0.0:9798"
check "a console finds it by its name" '$alone -d $name console && wait_for 10 "ask GET /console/" && login "$(password docker logs $name-alone)" && says "\"node\":true" && ask GET /api/status && says "\"access\":\"controller\""'
# Somebody else gets the address that the node had, and the node another one.
old=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' $name-far)
check "also at another address" 'docker rm -f $name-far && docker run -d --name $name-squatter --network $name-far --entrypoint sleep $name infinity && far_node && sleep 1 &&
  [ "$old" != "$(docker inspect -f "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}" $name-far)" ] && wait_for 20 "ask GET /api/status"'
check "a node that is gone is missed, and the console goes on" 'docker rm -f $name-far && { got=$(get "http://localhost:$at/api/status"); [ "$got" = 503 ] || { echo "$got"; cat "$work/said"; docker logs $name-alone; false; }; } && ask GET /console/session && says "\"node\":false"'
docker rm -fv $name-alone >/dev/null 2>&1; docker volume rm $name-alone >/dev/null 2>&1
check "nonsense in the environment is refused, and leaves no console.conf" '! docker run --rm --user vein-console -v $name-alone:/var/lib/vein-console -e "VEIN_CONSOLE_HOSTS=https://x.example" $name console 2>"$work/said" && says "leave out http://" &&
  [ -z "$(docker run --rm -v $name-alone:/c --entrypoint find $name /c -name console.conf)" ]'
check "without VEIN_CONSOLE_LISTEN it is for its own machine only" 'docker run -d --name $name-alone --user vein-console -v $name-alone:/var/lib/vein-console $name console && wait_for 5 "docker logs $name-alone 2>&1 | grep -qF \"listening on http://127.0.0.1:9798\""'
check "root does not run it" '! docker run --rm $name console 2>"$work/said" && says "as the user vein-console"'

echo "== an image with a list of common hearts"
# Nobody answers at such an address.
docker run --rm --entrypoint sh $name -c 'cd /root && vein --dir /root/node artery init --aorta 203.0.113.5:9797 >&2 && vein artery sign aorta.json >&2 && cat aorta' >"$work/aorta" 2>"$work/said"; chmod 644 "$work/aorta"
check "a node that is new starts with it" '[ -s $work/aorta ] && docker run -d --name $name-listed -v $work/aorta:/usr/share/vein/aorta:ro $name && wait_for 10 "docker exec $name-listed vein status" && docker exec $name-listed cmp /usr/share/vein/aorta /var/lib/vein/aorta && docker exec $name-listed vein status --json | grep -q "\"aorta\":\"[^\"]"'
check "a restart does not bring it back to who has taken it away" 'docker exec $name-listed rm /var/lib/vein/aorta && docker restart -t 5 $name-listed && wait_for 10 "docker exec $name-listed vein status" && ! docker exec $name-listed test -e /var/lib/vein/aorta'
check "nor does a new key" 'docker exec $name-listed rm /var/lib/vein/identity && docker restart -t 5 $name-listed && wait_for 10 "docker exec $name-listed vein status" && ! docker exec $name-listed test -e /var/lib/vein/aorta'
docker rm -fv $name-listed >/dev/null 2>&1
check "who asks for the address before the first start gets the list all the same" 'docker run --rm -v $name-listed:/var/lib/vein $name id && docker run -d --name $name-listed -v $name-listed:/var/lib/vein -v $work/aorta:/usr/share/vein/aorta:ro $name && wait_for 10 "docker exec $name-listed vein status" && docker exec $name-listed cmp /usr/share/vein/aorta /var/lib/vein/aorta'
docker rm -fv $name-listed >/dev/null 2>&1; echo damaged >"$work/damaged"
check "a damaged list is said, and stops nobody" 'docker run -d --name $name-listed -v $work/damaged:/usr/share/vein/aorta:ro $name && wait_for 10 "docker exec $name-listed vein status" && docker logs $name-listed 2>&1 | grep -q "not a signed aorta" && ! docker exec $name-listed test -e /var/lib/vein/aorta'

echo "$passed passed, $failed failed"
[ $failed = 0 ]
