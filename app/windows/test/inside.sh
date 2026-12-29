#!/bin/bash
# Runs one part of test.sh inside the container.
set -u
part=$1 at=/root/run; mkdir "$at"; cp /bin-app/* "$at/"; cd "$at"
Xvfb :9 -screen 0 1100x760x24 >/dev/null 2>&1 &
for i in $(seq 50); do [ -e /tmp/.X11-unix/X9 ] && break; sleep 0.1; done
wine_at() { echo "Z:${1//\//\\}"; }
[ "$part" != checks ] || { wine checks.exe; exit; }
export VEIN=$(wine_at "$at/vein.exe") VEIN_DIR=$(wine_at "$at")
colour() { wine reg add 'HKCU\Control Panel\Colors' /v "$1" /d "$2" /f >/dev/null; }

# Two real nodes: "ctl" has the network, and "node" is the one of this machine. A directory that nobody may open, with the app directory
# of "node" beside it, stands in for being a user without rights.
lin() { local d=$1; shift; timeout 20 ./linux-vein --dir "$at/$d" "$@"; }
until_ok() { for i in $(seq 100); do "$@" && return; sleep 0.2; done; return 1; }
seen() { lin node networks | grep -q "$1"; }
is_on() { [ "$(lin node get "$net" "$1")" = 1 ]; }
nodes() {
  ./linux-vein --dir "$at/ctl" up --port 0 --serve-heart 2>ctl.log & ./linux-vein --dir "$at/node" up --port 0 2>node.log & node=$!
  until_ok test -s ctl/port && until_ok test -s node/port || return 1
  local id heart; id=$(lin ctl id | sed -n 's/^address *//p'); heart=127.0.0.1:$(cat ctl/port)
  net=$(lin ctl net new home 10.77.0.0/24)
  lin ctl artery init "$heart" >/dev/null && lin ctl artery sign artery.json >/dev/null && mv "$id.artery" ctl/arteries.d/ && lin ctl graft "$id" >/dev/null
  lin ctl net list --json | grep -o 'vein1/[^"]*' >invite
  mkdir -m 0 user; ln -s node-app user-app
}
ask() {
  case $1 in
    permit) lin node app allow root ;;
    waits) until_ok seen waiting ;;
    approve) lin ctl net approve home "$(lin node id | sed -n 's/^address *//p')" && until_ok seen 10.77.0. ;;
    rests) until_ok seen "turned off" ;;
    back) until_ok seen 10.77.0. ;;
    names) until_ok is_on allowDNS ;;
    all) until_ok is_on allowDefault ;;
    gone) until_ok eval '! seen home' ;;
    stop) kill "$node" ;;
  esac
}
case $part in
real) nodes || { cat ctl.log node.log; exit 1; }; export VEIN=$(wine_at "$at/real-vein.exe") VEIN_DIR=$(wine_at "$at/user") ;;
dark) for c in 'ButtonFace 32 32 32' 'ButtonText 240 240 240' 'Window 24 24 24' 'WindowText 240 240 240' 'Menu 43 43 43' 'MenuText 240 240 240' 'MenuBar 43 43 43' 'GrayText 170 170 170' 'ButtonHilight 60 60 60' 'ButtonLight 60 60 60' 'ButtonShadow 90 90 90' 'ButtonDkShadow 100 100 100'; do colour "${c%% *}" "${c#* }"; done ;;
large) wine reg add 'HKCU\Control Panel\Desktop' /v LogPixels /t REG_DWORD /d 192 /f >/dev/null ;;
esac
wine explorer /desktop=shell,1100x760 "$(wine_at "$at/drive.exe")" "$part" "$(wine_at "$at")" >/dev/null 2>&1 &
for i in $(seq 1200); do
  if [ -s shot ]; then
    n=$(cat shot)
    case $n in '!'*) ask "${n#!}" >said 2>&1 || cp said bad; [ ! -e bad ] || [ -s bad ] || echo "it did not happen" >bad ;; *) import -window root "/shots/$part-$n.png" ;; esac
    rm -f shot
  fi
  [ ! -s code ] || break
  sleep 0.1
done
[ "$part" != real ] || [ "$(cat code)" = 0 ] || { lin node networks; tail -5 node.log; }
cat out; [ -s code ] || echo "it did not end"
exit "$(cat code 2>/dev/null || echo 1)"
