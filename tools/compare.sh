#!/bin/bash
# Is NEW slower than OLD? Both are revisions of git: tools/compare.sh [OLD [NEW]]
# Without them it compares the last tag with what is checked out and committed. It needs Docker and a few minutes, on a machine that has little
# else to do. BLOOD_LINUX is as for lab/docker.sh. It ends with 3 if something got worse, and with 1 or 2 if it could not measure.
#
# tools/mixed.sh uses this to build two versions, and has them share a network instead of measuring: RUN=cases/mixed.
# lab/speed/compare.sh says how it measures, and lab/speed/compare.py how it tells a difference from chance. ROUNDS=18 sees smaller ones and takes longer.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${BLOOD_LINUX:?set it to the unpacked Linux release of Blood}"
old=${1:-$(git describe --tags --abbrev=0 2>/dev/null)} || { echo "there is no tag yet: name the revision to compare with" >&2; exit 2; }
new=${2:-HEAD}
pack=$(mktemp -d); trap 'rm -rf "$pack"' EXIT
for v in old new; do
  git rev-parse --verify --quiet "${!v}^{commit}" >/dev/null || { echo "git knows no ${!v}" >&2; exit 2; }
  mkdir "$pack/$v"; git archive "${!v}" | tar -C "$pack/$v" -xf -
  echo "$v: $(git log -1 --format='%h %cs %s' "${!v}")"
done
# How it is measured comes from this checkout, for both.
cp -R lab "$pack/lab"
docker build -q -t vein-lab lab >/dev/null
# Both are built in one place, one after the other, so that the same code gives the same program.
code=0
# COPYFILE_DISABLE, or a Mac's tar packs a ._NAME beside each file with an attribute, also with --no-xattrs.
COPYFILE_DISABLE=1 tar -C "$pack" --no-xattrs -cf - . | docker run --rm -i --init --privileged -e ROUNDS -e RAW -e RUN="${RUN:-speed/compare}" -v "$BLOOD_LINUX:/opt/blood:ro" vein-lab bash -c '
  set -e; export PATH=/opt/blood:$PATH; mkdir -p /root/compare; cd /root/compare; tar -xf -
  # Before the builds, which would count too.
  read -r load rest </proc/loadavg; echo "$(uname -m), $(nproc) processors, load $load"
  [ "${load%.*}" -lt $((($(nproc) + 3) / 4)) ] || echo "This machine is busy, so only large differences will show."
  for v in old new; do
    mv $v /root/src
    # The lock of an older version may name an older Blood. A version that says in workspace.blood which one it wants gets that. It has to be
    # named here too, since Blood follows no checkout to an older one by itself, and then it is only fetched if that is said as well.
    pin=$(sed -n "s/.*toolchain: \"\([^\"]*\)\".*/\1/p" /root/src/workspace.blood)
    (cd /root/src && { [ -z "$pin" ] || export BLOOD_TOOLCHAIN=$pin BLOOD_TOOLCHAIN_AUTO=1; } && { blood pkg fetch || blood pkg update; } &&
      blood build veind.main -o /root/vein-$v) >build.log 2>&1 || { tail -20 build.log; echo "$v does not build"; exit 2; }
    mv /root/src $v
  done
  ! cmp -s /root/vein-old /root/vein-new || echo "The two programs are the same, byte for byte."
  OLD_VEIN=/root/vein-old NEW_VEIN=/root/vein-new exec lab/$RUN.sh' || code=$?
exit $code
