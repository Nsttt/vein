#!/bin/bash
# release.sh TAG KEY: signs the draft of a release. docs/RELEASING.md says what comes before and after.
#   KEY   the private key of the releases, whose public half is in docs/release-signers
# With SIGN_APP, SIGN_PKG and NOTARY, as packaging/macos/build.sh takes them, it also makes the package for the Mac again, signed.
# With DIR=DIRECTORY it signs the files that are there, and loads and sends nothing.
set -euo pipefail
tag=${1:?usage: release.sh TAG KEY} key=${2:?usage: release.sh TAG KEY}
case $key in /*) ;; *) key=$PWD/$key ;; esac
cd "$(dirname "$0")/.."
signers=${SIGNERS:-docs/release-signers} who=releases@vein space=vein-release
[[ $tag =~ ^v[0-9]+(\.[0-9]+)*$ ]] || { echo "\"$tag\" is not a tag like v1.2.3" >&2; exit 2; }
[ -f "$signers" ] || { echo "there is no $signers: docs/RELEASING.md says how to make it" >&2; exit 1; }
sums() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }
# Whether DIR has the files that LIST names with their sums, and no others. A signature from an earlier try does not count.
same_files() { # DIR LIST
  local have
  have=$(cd "$1" && shopt -s dotglob nullglob && files=() && for f in *; do case $f in (SHA256SUMS | SHA256SUMS.sig) ;; (*) files+=("$f") ;; esac; done &&
    sums -- "${files[@]}") || { echo "not every file of the draft could be read" >&2; return 1; }
  have=$(sort -u <<<"$have")
  [ -n "$2" ] && [ "$have" = "$2" ] || { echo "the draft is not what was built:" >&2; diff <(echo "$2") <(echo "$have") >&2; return 1; }
}
given=$(printf '%s\n' "${SIGN_APP:-}" "${SIGN_PKG:-}" "${NOTARY:-}" | grep -c . || true)
[ "$given" = 0 ] || [ "$given" = 3 ] || { echo "SIGN_APP, SIGN_PKG and NOTARY go together" >&2; exit 2; }
if [ -n "${DIR:-}" ]; then dir=$DIR; else
  [ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = true ] || { echo "$tag is no draft: what people have loaded does not change any more" >&2; exit 1; }
  dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
  # Anybody who may write to the repository can put another file into the draft. So it has to be what the workflow made from the commit
  # that has this tag here, in your own copy.
  commit=$(git rev-parse --verify "$tag^{commit}")
  run=$(gh run list --workflow release.yml --event push --branch "$tag" --commit "$commit" --status success --limit 1 --json databaseId --jq '.[0].databaseId // empty')
  [ -n "$run" ] || { echo "no run of the workflow release has succeeded for $tag at $commit, which is what the tag is here" >&2; exit 1; }
  # Only from the jobs that make them. Others run what came through the cache, and that could print anything.
  built=$(gh run view "$run" --log | awk -F '\t' '$1 == "build / Linux packages" || $1 == "build / macOS" || $1 == "build / Windows package"' |
    sed -nE 's/.*[ \t]built ([0-9a-f]{64}  [^ ]+)$/\1/p' | sort -u)
  [ -z "$(cut -c67- <<<"$built" | sort | uniq -d)" ] || { echo "the log has two sums for one file" >&2; exit 1; }
  gh release download "$tag" -D "$dir"
  new=()
  if [ -n "${SIGN_PKG:-}" ]; then
    # The package for the Mac is made here, from the commit and nothing else that may lie around. What the draft has in its place does not
    # matter: it may be from a try that broke off.
    mac=vein-${tag#v}.pkg
    rm -f "$dir/$mac"
    same_files "$dir" "$(grep -v "  $mac\$" <<<"$built")" || exit 1
    source=$(mktemp -d); trap 'rm -rf "$dir" "$source"' EXIT
    git archive "$commit" | tar -xf - -C "$source"
    if ! (cd "$source" && unset VEIN TESTING && blood pkg fetch && packaging/macos/build.sh); then echo "the package for the Mac was not made: nothing is signed" >&2; exit 1; fi
    cp "$source/out/$mac" "$dir/"
    new+=("$mac")
  else same_files "$dir" "$built" || exit 1; fi
fi
rm -f "$dir/SHA256SUMS" "$dir/SHA256SUMS.sig"
list=$(cd "$dir" && shopt -s dotglob && sums -- *) || { echo "not every file could be read" >&2; exit 1; }
printf '%s\n' "$list" >"$dir/SHA256SUMS"
ssh-keygen -q -Y sign -f "$key" -n $space "$dir/SHA256SUMS"
# As those who load it will. This also notices a key that is not the one people know.
ssh-keygen -Y verify -f "$signers" -I $who -n $space -s "$dir/SHA256SUMS.sig" <"$dir/SHA256SUMS"
cat "$dir/SHA256SUMS"
[ -z "${DIR:-}" ] || exit 0
[ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = true ] || { echo "somebody has published $tag meanwhile" >&2; exit 1; }
# Only what is new. If this breaks off, run it again.
for f in ${new[@]+"${new[@]}"} SHA256SUMS SHA256SUMS.sig; do gh release upload "$tag" --clobber "$dir/$f"; done
echo "the draft of $tag is signed: try it, and publish it"
