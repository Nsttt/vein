#!/bin/bash
# release.sh TAG KEY: signs the draft of a release. docs/RELEASING.md says what comes before and after.
#   KEY   the private key of the releases, whose public half is in docs/release-signers. Beside it is KEY.slh, the quantum-safe one, once that
#         file has the public half of one. This takes OpenSSL 3.5 or later: OPENSSL says which, if it is not the first one.
# release.sh renew TAG KEY: signs the list of the newest release again, with the date of today. Its files stay.
# With SIGN_APP, SIGN_PKG and NOTARY, as packaging/macos/build.sh takes them, it also makes the package for the Mac again, signed.
# With SIGN_APK_KEY, the key of app/android/signer.pem, it also makes the app for Android. No release has one without that.
# With DIR=DIRECTORY it signs the files that are there, and loads and sends nothing.
set -euo pipefail
# Nothing that runs here has to know it but the build of the app.
apk_key=${SIGN_APK_KEY:-}; unset SIGN_APK_KEY
renew=; [ "${1:-}" != renew ] || { renew=yes; shift; }
tag=${1:?usage: release.sh [renew] TAG KEY} key=${2:?usage: release.sh [renew] TAG KEY}
case $key in /*) ;; *) key=$PWD/$key ;; esac
cd "$(dirname "$0")/.."
signers=${SIGNERS:-docs/release-signers} who=releases@vein space=vein-release list=vein-release.txt
[[ $tag =~ ^v[0-9]+(\.[0-9]+)*$ ]] || { echo "\"$tag\" is not a tag like v1.2.3" >&2; exit 2; }
[ -f "$signers" ] || { echo "there is no $signers: docs/RELEASING.md says how to make it" >&2; exit 1; }
# When one is lost, everybody has to know the next one already.
[ "$(sed -nE 's/^releases@vein namespaces="vein-release" (ssh-ed25519 [A-Za-z0-9+/=]+)$/\1/p' "$signers" | sort -u | wc -l)" -ge 2 ] ||
  { echo "$signers needs two keys: docs/RELEASING.md says why" >&2; exit 1; }
sums() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }
# Whether DIR has the files that LIST names with their sums, and no others. A signature from an earlier try does not count.
same_files() { # DIR LIST
  local have
  have=$(cd "$1" && shopt -s dotglob nullglob && files=() && for f in *; do case $f in ("$list" | "$list.sig") ;; (*) files+=("$f") ;; esac; done &&
    sums -- "${files[@]}") || { echo "not every file of the draft could be read" >&2; return 1; }
  have=$(sort -u <<<"$have")
  [ -n "$2" ] && [ "$have" = "$2" ] || { echo "the draft is not what was built:" >&2; diff <(echo "$2") <(echo "$have") >&2; return 1; }
}
# What a file is for, as the list says it. Names have the version, so one from another release has none.
system_of() { # NAME
  local v=${tag#v}
  case $1 in
  "vein_${v}_amd64.deb" | "vein_${v}_arm64.deb") v=${1##*_}; echo "debian-${v%.deb}" ;;
  "vein-app_${v}_all.deb") echo debian-app ;;
  "vein-$v-linux-amd64.tar.gz" | "vein-$v-linux-arm64.tar.gz") v=${1##*-}; echo "linux-${v%.tar.gz}" ;;
  "vein-$v.pkg") echo macos-arm64 ;;
  "vein-$v-windows-x86_64.zip") echo windows-amd64 ;;
  "vein-$v.msi") echo windows-msi ;;
  "vein-$v.apk") echo android-arm64 ;;
  *) echo "$1 is no package of $tag" >&2; return 1 ;;
  esac
}
openssl=${OPENSSL:-openssl}
lasting=$(sed -nE 's|^# vein-release slh-dsa-sha2-128s ([A-Za-z0-9+/]{43}=)$|\1|p' "$signers")
[ "$(grep -c '^# vein-release' "$signers" || true)" = "$(grep -c . <<<"$lasting" || true)" ] || { echo "$signers has a quantum-safe key with a mistake in it" >&2; exit 1; }
# Whether somebody in the signers has signed the list in DIR, with a key of each kind if there are two.
is_signed() { # DIR
  local k t ok=1
  ssh-keygen -Y verify -f "$signers" -I $who -n $space -s "$1/$list.sig" <"$1/$list" || return 1
  [ -n "$lasting" ] || return 0
  t=$(mktemp -d)
  sed -n '/^-----BEGIN SLH-DSA SIGNATURE-----$/,/^-----END SLH-DSA SIGNATURE-----$/p' "$1/$list.sig" | sed '1d;$d' | "$openssl" base64 -d >"$t/signature"
  for k in $lasting; do
    # What stands before the 32 bytes of such a key in DER.
    { printf '\x30\x30\x30\x0b\x06\x09\x60\x86\x48\x01\x65\x03\x04\x03\x14\x03\x21\x00'; "$openssl" base64 -d <<<"$k"; } >"$t/key"
    if "$openssl" pkeyutl -verify -pubin -keyform DER -inkey "$t/key" -in "$1/$list" -sigfile "$t/signature" -pkeyopt context-string:$space >/dev/null 2>&1; then ok=0; fi
  done
  rm -rf "$t"
  [ $ok = 0 ] && echo "Good quantum-safe signature" || { echo "no good quantum-safe signature" >&2; return 1; }
}
# Signs the list in DIR and reads it as those who load it will. This also notices a key that is not one of those people know.
sign_list() { # DIR
  rm -f "$1/$list.sig"
  ssh-keygen -q -Y sign -f "$key" -n $space "$1/$list"
  if [ -n "$lasting" ]; then
    [ -f "$key.slh" ] || { echo "there is no $key.slh, and $signers has a quantum-safe key" >&2; return 1; }
    "$openssl" pkeyutl -sign -inkey "$key.slh" -in "$1/$list" -out "$1/$list.slh" -pkeyopt context-string:$space || { rm -f "$1/$list.slh"; echo "OpenSSL 3.5 or later has to sign: OPENSSL=PATH" >&2; return 1; }
    { echo "-----BEGIN SLH-DSA SIGNATURE-----"; "$openssl" base64 -in "$1/$list.slh"; echo "-----END SLH-DSA SIGNATURE-----"; } >>"$1/$list.sig"
    rm -f "$1/$list.slh"
  fi
  is_signed "$1" || { echo "$key is none of the keys in $signers" >&2; return 1; }
  cat "$1/$list"
}
# The list with the newest date is the newest release to everybody. What is newest says your own copy: on GitHub somebody could have taken
# the newest one away.
if [ -z "${DIR:-}" ]; then
  newest=$(git tag -l 'v[0-9]*' --sort=-v:refname | sed -n 1p)
  [ "$newest" = "$tag" ] || { echo "the newest tag here is ${newest:-none}, and not $tag" >&2; exit 1; }
fi
now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
if [ -n "$renew" ]; then
  [ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = false ] || { echo "$tag is not published: sign it without renew" >&2; exit 1; }
  dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
  gh release download "$tag" -D "$dir" -p "$list" -p "$list.sig"
  # Whoever may write to the repository could have changed it. Only the line with the date is new.
  is_signed "$dir" >/dev/null ||
    { echo "nobody we know has signed the list of $tag: nothing is renewed" >&2; exit 1; }
  [ "$(sed -n 2p "$dir/$list")" = "version ${tag#v}" ] || { echo "the list is not that of $tag" >&2; exit 1; }
  [[ "signed $now" > "$(sed -n 4p "$dir/$list")" ]] || { echo "the list is from later than now: look at the clock of this machine" >&2; exit 1; }
  sed "4s/.*/signed $now/" "$dir/$list" >"$dir/new"; mv "$dir/new" "$dir/$list"
  sign_list "$dir"
  # Between the two the list does not fit its signature, and this directory has the only one that does.
  trap - EXIT; echo "if this breaks off: gh release upload $tag --clobber $dir/$list $dir/$list.sig"
  for f in "$list" "$list.sig"; do gh release upload "$tag" --clobber "$dir/$f"; done
  rm -rf "$dir"; echo "the list of $tag is signed again"
  exit
fi
given=$(printf '%s\n' "${SIGN_APP:-}" "${SIGN_PKG:-}" "${NOTARY:-}" | grep -c . || true)
[ "$given" = 0 ] || [ "$given" = 3 ] || { echo "SIGN_APP, SIGN_PKG and NOTARY go together" >&2; exit 2; }
if [ -n "${DIR:-}" ]; then dir=$DIR; else
  [ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = true ] || { echo "$tag is no draft: what people have loaded does not change any more" >&2; exit 1; }
  dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
  # Anybody who may write to the repository can put another file into the draft. So it has to be what the workflow made from the commit
  # that has this tag here, in your own copy.
  commit=$(git rev-parse --verify "$tag^{commit}")
  run=$(gh run list --workflow release.yml --event workflow_dispatch --branch "$tag" --commit "$commit" --status success --limit 1 --json databaseId --jq '.[0].databaseId // empty')
  [ -n "$run" ] || { echo "no run of the workflow release has succeeded for $tag at $commit, which is what the tag is here" >&2; exit 1; }
  # Only from the jobs that make them. Others run what came through the cache, and that could print anything. And each job by itself: when a part
  # of the run has run again, gh does not load the log of all of it.
  jobs=$(gh run view "$run" --json jobs --jq '.jobs[] | select(.name == "build / Linux packages" or .name == "build / macOS" or .name == "build / Windows package") | .databaseId')
  [ "$(grep -c . <<<"$jobs")" = 3 ] || { echo "the run $run does not have the three jobs that make the packages" >&2; exit 1; }
  built=$(for job in $jobs; do gh run view --job "$job" --log || exit 1; done | sed -nE 's/.*[ \t]built ([0-9a-f]{64}  [^ ]+)$/\1/p' | sort -u)
  [ -z "$(cut -c67- <<<"$built" | sort | uniq -d)" ] || { echo "the log has two sums for one file" >&2; exit 1; }
  gh release download "$tag" -D "$dir"
  new=()
  mac=vein-${tag#v}.pkg app=vein-${tag#v}.apk
  [ -z "${SIGN_PKG:-}" ] || new+=("$mac")
  [ -z "$apk_key" ] || new+=("$app")
  # The package for the Mac and the app for Android are made here, from the commit and nothing else that may lie around. What the draft has in their
  # place does not matter: it may be from a try that broke off.
  for f in ${new[@]+"${new[@]}"}; do rm -f "$dir/$f"; built=$(grep -v "  $f\$" <<<"$built" || true); done
  same_files "$dir" "$built" || exit 1
  if [ ${#new[@]} -gt 0 ]; then
    source=$(mktemp -d); trap 'rm -rf "$dir" "$source"' EXIT
    git archive "$commit" | tar -xf - -C "$source"
    SOURCE_DATE_EPOCH=$(git log -1 --format=%ct "$commit"); export SOURCE_DATE_EPOCH
    (cd "$source" && blood pkg fetch) || exit 1
  fi
  if [ -n "${SIGN_PKG:-}" ]; then
    if ! (cd "$source" && unset VEIN TESTING && packaging/macos/build.sh); then echo "the package for the Mac was not made: nothing is signed" >&2; exit 1; fi
    cp "$source/out/$mac" "$dir/"
  fi
  if [ -n "$apk_key" ]; then
    if ! (cd "$source" && SIGN_APK_KEY=$apk_key app/android/build.sh "$source/out/$app"); then echo "the app for Android was not made: nothing is signed" >&2; exit 1; fi
    cp "$source/out/$app" "$dir/"
  fi
fi
rm -f "$dir/$list" "$dir/$list.sig"
made=$(cd "$dir" && shopt -s dotglob && sums -- *) || { echo "not every file could be read" >&2; exit 1; }
rows=$(while read -r sum name; do system=$(system_of "$name") || exit 1; echo "$system $sum  $name"; done <<<"$made")
printf 'vein-release 1\nversion %s\nreleased %s\nsigned %s\n%s\n' "${tag#v}" "${now%T*}" "$now" "$(sort <<<"$rows")" >"$dir/$list"
sign_list "$dir"
[ -z "${DIR:-}" ] || exit 0
[ "$(gh release view "$tag" --json isDraft --jq .isDraft)" = true ] || { echo "somebody has published $tag meanwhile" >&2; exit 1; }
# Only what is new. If this breaks off, run it again.
for f in ${new[@]+"${new[@]}"} "$list" "$list.sig"; do gh release upload "$tag" --clobber "$dir/$f"; done
echo "the draft of $tag is signed: try it, and publish it"
