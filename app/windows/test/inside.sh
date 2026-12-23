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
case $part in
dark) for c in 'ButtonFace 32 32 32' 'ButtonText 240 240 240' 'Window 24 24 24' 'WindowText 240 240 240' 'Menu 43 43 43' 'MenuText 240 240 240' 'MenuBar 43 43 43' 'GrayText 170 170 170' 'ButtonHilight 60 60 60' 'ButtonLight 60 60 60' 'ButtonShadow 90 90 90' 'ButtonDkShadow 100 100 100'; do colour "${c%% *}" "${c#* }"; done ;;
large) wine reg add 'HKCU\Control Panel\Desktop' /v LogPixels /t REG_DWORD /d 192 /f >/dev/null ;;
esac
wine explorer /desktop=shell,1100x760 "$(wine_at "$at/drive.exe")" "$part" "$(wine_at "$at")" >/dev/null 2>&1 &
for i in $(seq 1200); do
  if [ -s shot ]; then n=$(cat shot); import -window root "/shots/$part-$n.png"; rm -f shot; fi
  [ ! -s code ] || break
  sleep 0.1
done
cat out; [ -s code ] || echo "it did not end"
exit "$(cat code 2>/dev/null || echo 1)"
