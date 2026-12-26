#!/bin/bash
# Builds the Linux program from this checkout into /root/vein-bin, outside the mounted tree: lab/build.sh [LAB]...
# With the names of labs it builds only those of the other programs whose path is in their scripts, and without names all of them.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
labs=("$@")
needs() { # PROGRAM
  [ ${#labs[@]} -gt 0 ] || return 0
  local l
  for l in "${labs[@]}"; do [ "$l" != all ] && ! grep -qsF "/root/$1" "$here"/lab/{cases,speed,.}/"$l".* || return 0; done
  return 1
}
mkdir -p /root/vein-src
tar -C "$here" --exclude=.git --exclude=.blood --exclude=.repos --exclude=out -cf - . | tar -C /root/vein-src -xf -
cd /root/vein-src
blood pkg fetch
blood build veind.main -o /root/vein-bin
! needs vein-crowd || blood build crowd_check.main -o /root/vein-crowd
! needs vein-many || blood build many_check.main -o /root/vein-many
! needs vein-mlkem || blood build mlkem_check.main --symbols -o /root/vein-mlkem
! needs vein-slhdsa || blood build slhdsa_check.main -o /root/vein-slhdsa
# The same program with keys that anybody can guess, for quantum.sh.
needs vein-weak || exit 0
rm -rf /root/vein-weak-src && mkdir /root/vein-weak-src && tar -C /root/vein-src --exclude=.blood -cf - . | tar -C /root/vein-weak-src -xf -
python3 lab/weaken.py /root/vein-weak-src && (cd /root/vein-weak-src && blood pkg fetch && blood build veind.main -o /root/vein-weak)
