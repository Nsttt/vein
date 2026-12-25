#!/bin/bash
# Builds the Linux program from this checkout into /root/vein-bin, outside the mounted tree.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p /root/vein-src
tar -C "$here" --exclude=.git --exclude=.blood --exclude=.repos --exclude=out -cf - . | tar -C /root/vein-src -xf -
cd /root/vein-src
blood pkg fetch
blood build veind.main -o /root/vein-bin
blood build crowd_check.main -o /root/vein-crowd
blood build many_check.main -o /root/vein-many
blood build mlkem_check.main --symbols -o /root/vein-mlkem
# The same program with keys that anybody can guess, for quantum.sh.
rm -rf /root/vein-weak-src && mkdir /root/vein-weak-src && tar -C /root/vein-src --exclude=.blood -cf - . | tar -C /root/vein-weak-src -xf -
python3 lab/weaken.py /root/vein-weak-src && (cd /root/vein-weak-src && blood pkg fetch && blood build veind.main -o /root/vein-weak)
