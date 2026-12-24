#!/bin/bash
# blood_update.sh [VERSION]: moves Vein to the newest Blood, or to VERSION: the pin, the lock and the checksums that CI wants.
# blood_update.sh --check: changes nothing, and says whether there is a newer one. Exits 1 if so, and 2 if it cannot tell.
# docs/BLOOD.md has the rest of the work.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
releases=https://github.com/anomalyco/blood/releases
die() { echo "blood_update.sh: $*" >&2; exit 2; }
number='^[0-9]+\.[0-9]+\.[0-9]+$'
ours=$(sed -n 's/.*toolchain: "\([^"]*\)".*/\1/p' workspace.blood)
[[ $ours =~ $number ]] || die "workspace.blood pins no version"
check=; [ "${1:-}" != --check ] || { check=1; shift; }
# The page of the newest release is a redirect to its tag, and needs no account.
new=${1:-$(curl -sSf --retry 3 -o /dev/null -w '%{redirect_url}' "$releases/latest" | sed 's|.*/tag/v||')}
[[ $new =~ $number ]] || die "'$new' is not a version of Blood"
if [ "$(printf '%s\n' "$ours" "$new" | sort -V | tail -1)" = "$ours" ]; then echo "Blood $ours is the newest"; exit 0; fi
echo "Blood $ours -> $new: $releases/tag/v$new"
[ -z "$check" ] || exit 1

sums=$(curl -sSfL --retry 3 "$releases/download/v$new/SHA256SUMS.txt") || die "Blood $new has no checksums"
edits=
for host in linux-x86_64 linux-arm64 macos-arm64; do
  sum=$(awk -v f="blood-$new-$host.tar.gz" '$2 == f { print $1 }' <<<"$sums")
  [[ $sum =~ ^[0-9a-f]{64}$ ]] || die "Blood $new has no checksum for $host"
  edits+="s/^[0-9.]+-$host\\) sum=[0-9a-f]+/$new-$host) sum=$sum/; "
done
blood toolchain use "$new" && blood pkg update || die "blood did not take $new: look at git diff"
perl -pi -e "$edits" tools/ci/get-blood.sh
perl -pi -e "s/tag \`v[0-9.]+\`, directory \`pkg/tag \`v$new\`, directory \`pkg/" THIRD-PARTY.md
for f in package.lock tools/ci/get-blood.sh THIRD-PARTY.md; do grep -qF "$new" "$f" || die "$f does not have $new"; done
echo "Now read the notes of each release since $ours, and go on as docs/BLOOD.md says"
