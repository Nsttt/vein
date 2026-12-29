#!/bin/bash
# Runs labs in a Linux container, for a Mac or anywhere with Docker: lab/docker.sh [SCRIPT]...
# Without names it runs lab/all.sh, and several names run side by side as in there. With SERIAL=1 those that are named run one after
# the other, and all they say is printed. It fails if any of them does. BLOOD_LINUX is a directory with the Linux `blood` for this
# processor and its std-store: tools/ci/get-blood.sh fills one. The container is privileged, because labs make network namespaces.
# What Blood has compiled stays in the volume `vein-lab-blood`, so that the next run compiles only what changed. It is safe to remove.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
: "${BLOOD_LINUX:?set it to the unpacked Linux release of Blood}"
docker build -q -t vein-lab "$here/lab" >/dev/null
# COPYFILE_DISABLE, or a Mac's tar packs a ._NAME beside each file with an attribute, also with --no-xattrs.
COPYFILE_DISABLE=1 tar -C "$here" --no-xattrs --exclude=.git --exclude=.blood --exclude=.repos --exclude=node_modules --exclude=out -cf - . |
  docker run --rm -i --init --privileged -e SERIAL -v "$BLOOD_LINUX:/opt/blood:ro" -v vein-lab-blood:/root/.cache/blood vein-lab bash -c '
    mkdir -p /root/vein && tar -C /root/vein -xf - && export PATH=/opt/blood:$PATH && cd /root/vein && lab/build.sh "$@" &&
    { blood cache prune --max-gb 1 >/dev/null || true; } &&
    if [ $# != 1 ] && [ -z "${SERIAL:-}" ]; then exec lab/all.sh "$@"; fi &&
    { [ $# -gt 0 ] || set -- all; bad=0; for l in "$@"; do echo "== $l"; f=lab/cases/$l.sh; [ -e $f ] || f=lab/speed/$l.sh; [ -e $f ] || f=lab/$l.sh; $f || bad=1; done; exit $bad; }' _ "$@"
