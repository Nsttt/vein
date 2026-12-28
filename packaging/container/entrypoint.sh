#!/bin/sh
# What the container runs: `node`, `console`, or any other vein command. Docker runs `health` in it every few seconds.
set -eu
state=/var/lib/vein console=/var/lib/vein-console shared=/run/vein ui=/ui

# What the first console.conf says. Each of these is empty, or one name or address, and VEIN_CONSOLE_HOSTS is a list
# with commas or spaces. Later starts leave the file alone, so change it there.
first_conf() {
  listen=${VEIN_CONSOLE_LISTEN:-127.0.0.1:9798} node=${VEIN_NODE:-} hosts=$(echo "${VEIN_CONSOLE_HOSTS:-}" | tr ',\n' '  ')
  case "$listen$node$hosts" in
  *[!A-Za-z0-9.:_\ \[\]-]*)
    echo "vein: VEIN_CONSOLE_LISTEN, VEIN_NODE and VEIN_CONSOLE_HOSTS take names, addresses and ports: leave out http:// and paths" >&2
    return 1
    ;;
  esac
  list=
  # Brackets and stars mean nothing here.
  set -f
  for h in $hosts; do list="$list${list:+, }\"$h\""; done
  set +f
  printf '{\n  "listen": ["%s"]' "$listen"
  # Docker decides who gets to a port in here, and compose.yaml says: this machine.
  case "$listen" in 127.*) ;; *) printf ',\n  "plainHttp": true' ;; esac
  [ -z "$node" ] || printf ',\n  "node": "%s"' "$node"
  [ -z "$list" ] || printf ',\n  "hosts": [%s]' "$list"
  printf '\n}\n'
}

# Makes this node the first heart of a new artery, reached from outside at $1. Then invites work. The address may change later, as long
# as artery.json is there, and artery-next.json, which has the key for it.
be_heart() {
  at=$1 used=$(cat $state/heart-address 2>/dev/null || true) here=
  # Without a port it is the usual one. An IPv6 address needs its brackets.
  case "$at" in *]:* | [!\[]*:*) ;; *) at=$at:9797 ;; esac
  case "$at" in
  127.* | localhost:* | 0.0.0.0:* | "[::1]:"* | "[::]:"*)
    echo "vein: VEIN_HEART says $at, where no other machine finds this one. It takes the address that others reach, such as 203.0.113.7:9797" >&2
    exit 1
    ;;
  esac
  for a in $state/arteries.d/*.artery; do if [ -e "$a" ]; then here=yes; fi; done
  if [ -n "$here" ]; then
    [ "$used" != "$at" ] || return 0
    if [ -z "$used" ]; then echo "vein: this node is on an artery that VEIN_HEART did not make, so VEIN_HEART changes nothing" >&2; return 0; fi
    if [ ! -e $state/artery.json ]; then
      echo "vein: VEIN_HEART says $at, but the artery says $used, and only its key can change that. Put artery.json back and start again: https://vein.nstlopez.com/docs/network/console/ says how" >&2
      return 0
    fi
    # The key in artery.json has signed what is in use, and the other one has to sign what comes after it.
    if grep -q '"signed": *true' $state/artery.json && [ ! -e $state/artery-next.json ] && [ ! -e $state/artery-next.json.new ]; then
      echo "vein: VEIN_HEART says $at, but the artery says $used, and only the key in artery-next.json can change that. Put that file back too and start again: https://vein.nstlopez.com/docs/network/console/ says how" >&2
      return 0
    fi
  fi
  work=$(mktemp -d)
  # Its key is there before anybody hears of the artery. If that is from an earlier try or address, only the address changes.
  (umask 077 && cd "$work" && if [ -e $state/artery.json ]; then
      old=$(printf %s "$used" | sed 's/[].[*^$/\\]/\\&/g') && sed "s/\"$old\"/\"$at\"/" $state/artery.json >artery.json && grep -qF "\"$at\"" artery.json &&
        for f in artery-next.json artery-next.json.new; do if [ -e $state/$f ]; then cp $state/$f $f || exit 1; fi; done
    else vein artery init "$at" >/dev/null; fi &&
    vein artery sign artery.json >/dev/null && mkdir -p $state/arteries.d && printf %s "$at" >$state/heart-address.new && cp artery.json $state/artery.json.new &&
    { [ ! -e artery-next.json ] || cp artery-next.json $state/artery-next.json.new; } && mv $state/artery.json.new $state/artery.json &&
    { [ ! -e $state/artery-next.json.new ] || mv $state/artery-next.json.new $state/artery-next.json; } && mv $state/heart-address.new $state/heart-address &&
    cp ./*.artery $state/arteries.d/new && mv $state/arteries.d/new "$state/arteries.d/$(echo *.artery)") ||
    { rm -rf "$work"; echo "vein: that did not work. VEIN_HEART takes the public address of this machine and its port, such as 203.0.113.7:9797" >&2; exit 1; }
  rm -rf "$work"
  echo "vein: this node is a heart now, at $at. A machine that knows another address of it may need a new invite" >&2
  echo "vein: only artery.json and artery-next.json in the volume of the node can change the artery. Copy each to a safe place, not the same one, and remove both here, as https://vein.nstlopez.com/docs/network/console/ says" >&2
}

case "${1:-node}" in
node)
  # In dash a shift without anything to shift ends the script.
  [ $# = 0 ] || shift
  # Before the first start. One that has run, or has a list already, keeps what it has.
  if [ -e /usr/share/vein/aorta ]; then vein --dir $state start-with /usr/share/vein/aorta >/dev/null || true; fi
  [ -z "${VEIN_HEART:-}" ] || be_heart "$VEIN_HEART"
  # The console is another user and may not read the state of the node. It gets this one token, which only controls networks.
  if [ -d $shared ]; then
    umask 077
    if [ ! -s $state/controllertoken.secret ]; then
      od -An -v -tx1 -N24 /dev/urandom | tr -d ' \n' >$state/controllertoken.secret.new
      mv $state/controllertoken.secret.new $state/controllertoken.secret
    fi
    install -m 400 -o 9798 -g 9798 $state/controllertoken.secret $shared/token
  fi
  exec vein up "$@"
  ;;
console)
  shift
  [ "$(id -u)" != 0 ] || { echo "vein: run the console as the user vein-console, as compose.yaml does" >&2; exit 1; }
  umask 077
  if [ ! -e $console/console.conf ]; then
    first_conf >$console/console.conf.new
    mv $console/console.conf.new $console/console.conf
  fi
  if [ ! -e $console/users.json ]; then
    echo "vein: this is the first start. Log in as admin:"
    vein console user add admin </dev/null
  fi
  # A page of your own, mounted here, takes the place of ours at /.
  if [ -r $ui/index.html ]; then exec vein console --ui $ui "$@"; fi
  if [ -n "${VEIN_UI:-}" ]; then echo "vein: there is no index.html in $VEIN_UI, which VEIN_UI names, or the user 9798 may not read it: showing our page" >&2; fi
  exec vein console "$@"
  ;;
health)
  # The console is never root, and has no networks. It ends when it cannot go on, and says itself when its node is gone.
  [ "$(id -u)" = 0 ] || { echo "only the console runs here"; exit 0; }
  exec vein health
  ;;
*) exec vein "$@" ;;
esac
