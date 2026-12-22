#!/bin/bash
# Builds the Linux program from this checkout into /root/plexus-bin, outside the mounted tree.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p /root/plexus-src
tar -C "$here" --exclude=.git --exclude=.blood --exclude=out -cf - . | tar -C /root/plexus-src -xf -
cd /root/plexus-src
[ -d .blood ] || blood pkg fetch
blood build plexusd.main -o /root/plexus-bin
