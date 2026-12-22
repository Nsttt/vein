#!/bin/bash
# Runs labs in a Linux container, for a Mac or anywhere with Docker: lab/docker.sh [SCRIPT]...
# Without names it runs lab/all.sh. BLOOD_LINUX is a directory with the Linux `blood` for this processor and its
# std-store, unpacked from the release archive. The container is privileged, because labs make network namespaces.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
: "${BLOOD_LINUX:?set it to the unpacked Linux release of Blood}"
docker build -q -t plexus-lab "$here/lab" >/dev/null
tar -C "$here" --no-xattrs --exclude=.git --exclude=.blood --exclude=out -cf - . |
  docker run --rm -i --init --privileged -v "$BLOOD_LINUX:/opt/blood:ro" plexus-lab bash -c '
    mkdir -p /root/plexus && tar -C /root/plexus -xf - && export PATH=/opt/blood:$PATH && cd /root/plexus && lab/build.sh &&
    { [ $# -gt 0 ] || set -- all; for l in "$@"; do echo "== $l"; lab/$l.sh; done; }' _ "$@"
