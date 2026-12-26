#!/bin/bash
# Builds the container image from the programs in out/linux: packaging/container/build.sh [TAG...]
# It is for the processor of this machine. PLATFORMS=linux/amd64,linux/arm64 makes one for both: with OUT=FILE.tar as an OCI archive, and
# with PUSH=yes in the registry that the tags name.
# AORTA names another list of common hearts than packaging/aorta, and empty it means none.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
[ $# -gt 0 ] || set -- vein
tags=(); for t in "$@"; do tags+=(-t "$t"); done
if [ -n "${PLATFORMS:-}" ]; then
  if [ "${PUSH:-}" = yes ]; then to=(--push); else to=(--output "type=oci,dest=${OUT:?name the archive to write in OUT, or say PUSH=yes}"); fi
fi
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
if [ -n "${PLATFORMS:-}" ]; then archs=$(sed 's/,/ /g; s|linux/||g' <<<"$PLATFORMS"); else archs=$(docker version -f '{{.Server.Arch}}'); fi
for arch in $archs; do
  pack=$(ls "$root"/out/linux/vein-*-linux-$arch.tar.gz 2>/dev/null | tail -1)
  [ -n "$pack" ] || { echo "out/linux has no vein for $arch: run packaging/linux/build.sh $arch first" >&2; exit 1; }
  # GNU tar wants to be told that this is a pattern.
  tar -C "$work" --strip-components=1 -xzf "$pack" --wildcards '*/vein' 2>/dev/null || tar -C "$work" --strip-components=1 -xzf "$pack" '*/vein'
  mv "$work/vein" "$work/vein-$arch"; chmod 755 "$work/vein-$arch"
  grep -q VEIN_JOIN "$work/vein-$arch" || { echo "$pack is from before VEIN_JOIN: run packaging/linux/build.sh $arch" >&2; exit 1; }
done
# The common hearts, for a node that has never run.
[ -z "${AORTA:-}" ] || [ -e "$AORTA" ] || { echo "AORTA names $AORTA, and there is no such file" >&2; exit 1; }
mkdir "$work/share"; common=${AORTA-$root/packaging/aorta}; if [ -e "$common" ]; then install -m 644 "$common" "$work/share/aorta"; fi
install -m 644 "$here/Dockerfile" "$root/LICENSE" "$root/THIRD-PARTY.md" "$work/"; install -m 755 "$here/entrypoint.sh" "$work/entrypoint.sh"
if [ -n "${PLATFORMS:-}" ]; then docker buildx build --platform "$PLATFORMS" "${tags[@]}" "${to[@]}" "$work"
else docker build "${tags[@]}" "$work"; fi
