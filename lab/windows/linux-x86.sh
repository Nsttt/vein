#!/bin/bash
# linux-x86.sh OUT: builds the x86-64 Linux program from this checkout, in the lab container.
# BLOOD_LINUX is an unpacked Linux release of Blood for this machine's processor.
set -e
here=$(cd "$(dirname "$0")/../.." && pwd)
: "${BLOOD_LINUX:?set it to the unpacked Linux release of Blood}"
docker build -q -t vein-lab "$here/lab" >/dev/null
docker build -q -t vein-lab-x86 - >/dev/null <<'END'
FROM vein-lab
RUN apt-get update && apt-get install -y --no-install-recommends libc6-dev-amd64-cross libgcc-14-dev-amd64-cross && rm -rf /var/lib/apt/lists/*
END
tar -C "$here" --no-xattrs --exclude=.git --exclude=.blood --exclude=.repos --exclude=out -cf - . |
  docker run --rm -i -v "$BLOOD_LINUX:/opt/blood:ro" vein-lab-x86 bash -c '
    mkdir -p /root/vein && tar -C /root/vein -xf - && export PATH=/opt/blood:$PATH && cd /root/vein && blood pkg fetch >&2 &&
    blood build veind.main --target x86_64-unknown-linux-gnu -o /root/out >&2 && cat /root/out' >"$1"
chmod 755 "$1"
