#!/bin/bash
# Builds the image from out/linux and uses it as somebody who has never seen Vein would: a network made in the browser, a
# machine that joins it through the heart in the container, restarts, and a console of its own for a node elsewhere.
#   packaging/container/test.sh        needs docker, curl and out/linux
# It takes a minute. Everything it makes is called vein-container-test, listens on 127.0.0.1 and is gone afterwards.
set -u
here=$(cd "$(dirname "$0")" && pwd)
name=vein-container-test
work=$(mktemp -d)
free_port() { local p; while p=$((20000 + RANDOM % 20000)); (: <"/dev/tcp/127.0.0.1/$p") 2>/dev/null; do :; done; echo "$p"; }
export VEIN_IMAGE=$name VEIN_PORT=$(free_port) VEIN_CONSOLE_PORT=$(free_port) VEIN_CONSOLE_HOSTS='vein.example.com, nas:8443'
export COMPOSE_PROJECT_NAME=$name COMPOSE_FILE=$here/compose.yaml
# Not what somebody has set for their own.
export COMPOSE_DISABLE_ENV_FILE=1; unset VEIN_HEART VEIN_UI
compose() { docker compose "$@"; }
clean() {
  # First, since these are on the network of the others.
  docker rm -fv $name-member $name-squatter $name-far $name-alone >/dev/null 2>&1
  compose down -v -t 2 --remove-orphans >/dev/null 2>&1
  docker volume rm $name-alone $name-far >/dev/null 2>&1; docker network rm $name-far >/dev/null 2>&1; docker image rm -f $name >/dev/null 2>&1
  rm -rf "$work"
}
clean; mkdir -p "$work"
trap clean EXIT; trap 'exit 1' INT TERM
"$here/build.sh" $name >"$work/build" 2>&1 || { tail -n 20 "$work/build"; exit 1; }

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
check "the key of the artery is in the volume, for root only" '[ "$(in_node stat -c "%a %u" /var/lib/vein/artery.json)" = "600 0" ] && in_node vein arteries | grep -q $id'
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

echo "== restarts"
check "the node alone may restart" "compose restart -t 5 node && wait_for 10 'ask GET /api/status'"
check "it may also fail, and comes back" "in_node sh -c 'kill 1'; sleep 1; wait_for 15 'ask GET /api/status' && $pings"
check "everything restarts" 'compose restart -t 5 && wait_for 15 "login \"$secret\""'
check "the network is still there, and its members" 'ask GET /api/controller/network && says "$net" && ask GET $members && says "$other" && '"$pings"
check "containers can be made anew" 'compose down -t 5 && VEIN_CONSOLE_HOSTS=other.example compose up -d && wait_for 15 "login \"$secret\"" && ask GET /api/controller/network && says "$net" && wait_for 15 "ask GET $members/$other"'
check "without another password, and with the names from the first time" '[ -z "$(password compose logs --no-color console)" ] && [ "$(get -H "Host: vein.example.com" "http://127.0.0.1:$at/console/")" = 200 ]'

check "the artery is made once" '[ "$(in_node sh -c "ls /var/lib/vein/arteries.d" | wc -l)" -eq 1 ] && ! compose logs --no-color node | grep -q "is a heart now" && in_node rm /var/lib/vein/artery.json && compose restart -t 5 node && wait_for 10 "ask GET /api/controller/network && says $invite" && ! in_node test -e /var/lib/vein/artery.json'
check "without its key a new address is not taken, and it says so" 'VEIN_HEART=192.0.2.9 compose up -d && wait_for 15 "login \"$secret\" && ask GET /api/controller/network && says $invite" && compose logs --no-color node | grep -q "Put artery.json back"; r=$?; compose up -d; wait_for 15 "ask GET /api/status"; [ $r = 0 ]'

echo "== the page over the Vein network"
from_member() { docker exec $name-member bash -c "exec 3<>/dev/tcp/$near/9798; printf 'GET /console/ HTTP/1.1\\r\\nHost: $near:9798\\r\\n\\r\\n' >&3; head -n 1 <&3"; }
check "not before console.conf names the address" 'wait_for 15 "from_member | grep -q 403"'
check "then a member can open it" 'in_console cat /var/lib/vein-console/console.conf | sed "s/\"hosts\": \[/&\"$near\", /" >"$work/conf" && grep -q "$near" "$work/conf" &&
  compose run --rm -T --no-deps --entrypoint sh console -c "cat >/var/lib/vein-console/console.conf" <"$work/conf" && compose restart -t 5 console && wait_for 15 "from_member | grep -q 200"'

echo "== a page of your own"
mkdir -p "$work/ui"; cp "$here"/../../examples/ui/* "$work/ui/"; chmod -R go+rX "$work" "$work/ui"
check "VEIN_UI is all it takes, and the settings stay" 'VEIN_UI=$work/ui compose up -d && wait_for 15 "login \"$secret\"" && [ "$(get "http://localhost:$at/")" = 200 ] && says app.js && [ "$(get "http://localhost:$at/app.js")" = 200 ] && ask GET /api/controller/network && says "$net"'
check "ours is still at /console/, and nobody writes into yours" 'ask GET /console/ && says "data-mode=\"console\"" && ! in_console touch /ui/x'
check "a directory without a page is said, and changes nothing" 'mkdir -p $work/empty && touch $work/empty/x && VEIN_UI=$work/empty compose up -d && wait_for 15 "login \"$secret\"" && [ "$(get "http://localhost:$at/")" = 302 ] && compose logs --no-color console | grep -q "no index.html"'
# On a Mac Docker opens every directory of the user.
closed=; [ "$(uname -s)" = Darwin ] || closed=$work/closed
check "so is one that is closed, and one that is not there" 'mkdir -p $work/closed && cp $work/ui/index.html $work/closed/ && chmod 700 $work/closed && for d in $closed $work/typo; do VEIN_UI=$d compose up -d && wait_for 15 "compose logs --no-color console | grep -q \"no index.html in $d\"" || exit 1; done'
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

echo "$passed passed, $failed failed"
[ $failed = 0 ]
