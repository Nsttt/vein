#!/bin/bash
# Runs labs in a Linux container, for a Mac or anywhere with Docker: lab/docker.sh [SCRIPT]...
# Without names it runs lab/all.sh. It fails if any of them does. BLOOD_LINUX is a directory with the Linux `blood` for this
# processor and its std-store: tools/ci/get-blood.sh fills one. The container is privileged, because labs make network namespaces.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
: "${BLOOD_LINUX:?set it to the unpacked Linux release of Blood}"
docker build -q -t vein-lab "$here/lab" >/dev/null
tar -C "$here" --no-xattrs --exclude=.git --exclude=.blood --exclude=out -cf - . |
  docker run --rm -i --init --privileged -v "$BLOOD_LINUX:/opt/blood:ro" vein-lab bash -c '
    mkdir -p /root/vein && tar -C /root/vein -xf - && export PATH=/opt/blood:$PATH && cd /root/vein && lab/build.sh &&
    { [ $# -gt 0 ] || set -- all; bad=0; for l in "$@"; do echo "== $l"; lab/$l.sh || bad=1; done; exit $bad; }' _ "$@"
