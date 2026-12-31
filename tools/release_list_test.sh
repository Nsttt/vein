#!/bin/bash
# Tries release_list.sh with made-up packages, and the checks that release.yml makes before it builds anything. It takes a second.
cd "$(dirname "$0")/.." || exit 1
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; bad=0
report() { if [ "$1" = 0 ]; then echo "ok    $2"; else bad=1; echo "FAIL  $2"; sed 's/^/      /' "$D/said"; fi; }
fill() { rm -rf "$D/p"; mkdir "$D/p"; for f in vein_1.2.0_amd64.deb vein_1.2.0_arm64.deb vein-app_1.2.0_all.deb vein-1.2.0-linux-amd64.tar.gz vein-1.2.0-linux-arm64.tar.gz vein-1.2.0.pkg vein-1.2.0-windows-x86_64.zip vein-1.2.0.msi vein-1.2.0.apk; do echo "$f" >"$D/p/$f"; done; }
makes() { tools/release_list.sh "$@" >"$D/said" 2>&1; } # VERSION DIR [all]
refuses() { local what=$1 why=$2; shift 2; ! makes "$@" && grep -q "$why" "$D/said" && [ ! -e "$D/p/vein-release.txt" ]; report $? "$what"; } # DESCRIPTION WORDS VERSION DIR [all]
fill; makes 1.2.0 "$D/p" all && [ "$(sed -n 1,3p "$D/p/vein-release.txt")" = "$(printf 'vein-release 2\nversion 1.2.0\nreleased %s' "$(date -u +%Y-%m-%d)")" ] && [ "$(wc -l <"$D/p/vein-release.txt")" -eq 12 ]; report $? "a list has the version, the day and every package"
(cd "$D/p" && sed '1,3d; s/^[^ ]* //' vein-release.txt | if command -v sha256sum >/dev/null; then sha256sum -c -; else shasum -a 256 -c -; fi) >"$D/said" 2>&1; report $? "with the right sums"
makes 1.2.0 "$D/p" all; report $? "it can be made again"
rm "$D/p/vein-release.txt" "$D/p/vein-1.2.0.apk"; refuses "a release without the app for Android" "there is no vein-1.2.0.apk" 1.2.0 "$D/p" all
makes 1.2.0 "$D/p"; report $? "some of them are enough for a test"
fill; echo x >"$D/p/other.txt"; refuses "a file that is no package" "no package of 1.2.0: other.txt" 1.2.0 "$D/p" all
fill; echo x >"$D/p/vein-1.1.0.pkg"; refuses "a package of another version" "no package of 1.2.0: vein-1.1.0.pkg" 1.2.0 "$D/p" all
rm "$D/p"/*; refuses "a directory without packages" "there is no package" 1.2.0 "$D/p"
fill; refuses "a version with a v" "is not a version" v1.2.0 "$D/p"

# What release.yml looks at before it builds anything, as it stands there.
sed -n '/^          version=/p; /^          \[ "\$GITHUB_REF_NAME"/p; /^          grep .*node\/main.blood/p' .github/workflows/release.yml >"$D/ready"
[ "$(wc -l <"$D/ready")" -eq 3 ]; report $? "release.yml looks at the version of the tag, the package and the program"
version=$(sed -n 's/^ *version: "\(.*\)"$/\1/p' node/package.blood)
GITHUB_REF_NAME=v$version bash "$D/ready" >"$D/said" 2>&1; report $? "the program has the version of its package"
! GITHUB_REF_NAME=v0.0.1 bash "$D/ready" >"$D/said" 2>&1; report $? "release.yml refuses another tag"
exit $bad
