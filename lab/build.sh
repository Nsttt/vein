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
