#!/bin/sh
# What the container runs: `node`, `console`, or any other vein command.
set -eu
state=/var/lib/vein console=/var/lib/vein-console shared=/run/vein

case "${1:-node}" in
node)
  shift || true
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
  # Inside a container only this address can be reached from outside. Docker decides who gets to it.
  if [ ! -e $console/console.conf ]; then
    printf '{\n  "listen": ["0.0.0.0:9798"],\n  "plainHttp": true%s\n}\n' \
      "${VEIN_NODE:+,
  \"node\": \"$VEIN_NODE\"}" >$console/console.conf
  fi
  if [ -z "$(vein console user list)" ]; then
    echo "vein: this is the first start. Sign in with the user admin:"
    vein console user add admin </dev/null
  fi
  exec vein console "$@"
  ;;
*) exec vein "$@" ;;
esac
