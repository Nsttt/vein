#!/bin/sh
# What the container runs: `node`, `console`, or any other vein command.
set -eu
state=/var/lib/vein console=/var/lib/vein-console shared=/run/vein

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
  umask 077
  if [ ! -e $console/console.conf ]; then
    first_conf >$console/console.conf.new
    mv $console/console.conf.new $console/console.conf
  fi
  if [ ! -e $console/users.json ]; then
    echo "vein: this is the first start. Log in as admin:"
    vein console user add admin </dev/null
  fi
  exec vein console "$@"
  ;;
*) exec vein "$@" ;;
esac
