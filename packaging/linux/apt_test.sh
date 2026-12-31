#!/bin/bash
# An apt repository from beginning to end: tools/apt.sh makes one out of a release, a machine takes Vein from it over HTTP, and gets the next
# version with `apt upgrade`. Identity, networks and settings stay. Then repositories that apt has to refuse.
#   packaging/linux/apt_test.sh        needs docker, gpg and out/linux. BASE is as for test.sh
# All keys are made for it and thrown away. The next version is the same program in a package with a higher number.
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
# Several of these may run at a time, on different systems.
box=vein-apt-$$
image=$(docker build -q --build-arg BASE="${BASE:-debian:trixie-slim}" - <<'END'
ARG BASE
FROM $BASE
RUN apt-get update && apt-get install -y --no-install-recommends systemd systemd-sysv systemd-resolved dbus iproute2 procps curl && rm -rf /var/lib/apt/lists/* /usr/sbin/policy-rc.d
STOPSIGNAL SIGRTMIN+3
CMD ["/bin/sh", "-c", "mount --make-rshared / && exec /sbin/init"]
END
) || exit 1
# A short path, since gpg makes sockets in there.
work=$(mktemp -d /tmp/vapt.XXXX); export GNUPGHOME=$work/g
clean() { docker rm -f $box $box-web >/dev/null 2>&1; docker network rm $box >/dev/null 2>&1; gpgconf --kill gpg-agent 2>/dev/null; rm -rf "$work"; }
trap clean EXIT
passed=0 failed=0
report() { # STATUS DESCRIPTION SAID
  if [ "$1" = 0 ]; then passed=$((passed + 1)); echo "ok    $2"
  else failed=$((failed + 1)); echo "FAIL  $2"; tail -n 8 <<<"$3" | sed 's/^/      /'; fi
}
in_box() { docker exec $box bash -c "$1"; }
check() { local said; said=$(in_box "$2" 2>&1); report $? "$1" "$said"; } # DESCRIPTION SCRIPT
here_check() { local what=$1 said; shift; said=$("$@" 2>&1); report $? "$what" "$said"; } # DESCRIPTION COMMAND...
refuses() { local what=$1 why=$2 said; shift 2; said=$("$@" 2>&1); [ $? != 0 ] && grep -q "$why" <<<"$said"; report $? "$what" "$said"; } # DESCRIPTION WORDS COMMAND...

mkdir -m 700 "$GNUPGHOME"
for k in one two other; do
  gpg --batch --quiet --passphrase '' --quick-generate-key "$k@vein.invalid" ed25519 sign never 2>/dev/null || exit 1
done
gpg --armor --export one@vein.invalid two@vein.invalid >"$work/keys.asc"
export APT_KEYS=$work/keys.asc
# In the place of GitHub: it knows every file but those in $work/strange, by their sums.
mkdir "$work/bin"; : >"$work/strange"
cat >"$work/bin/gh" <<END
#!/bin/bash
[ "\$1 \$2" = "attestation verify" ] && [[ " \$* " == *" --source-ref refs/tags/v"* ]] || exit 2
! grep -qF "\$(shasum -a 256 "\$3" | cut -d' ' -f1)" "$work/strange" || { echo "no attestations found"; exit 1; }
END
chmod 755 "$work/bin/gh"; export PATH=$work/bin:$PATH
version=$(ls "$here"/out/linux/vein-app_*_all.deb | sed 's/.*_\(.*\)_all.deb/\1/'); next=$version.1
mkdir "$work/old" "$work/new" "$work/web"
cp "$here"/out/linux/*.deb "$work/old/" || exit 1
docker run --rm -i -v "$work:/w" $image bash -c '
  set -e; for f in /w/old/*.deb; do n=$(basename $f); dpkg-deb -R $f /tmp/x; sed -i "s/^Version: .*/Version: '"$next"'/; s/vein (= .*), python3 (/vein (= '"$next"'), python3 (/" /tmp/x/DEBIAN/control
    dpkg-deb --root-owner-group -Zxz -b /tmp/x /w/new/${n/_'"$version"'_/_'"$next"'_}; rm -r /tmp/x; done' >/dev/null || exit 1
release() { "$here/tools/release_list.sh" "$2" "$work/$1"; }
here_check "a release gets its list" release old "$version"
release new "$next" >/dev/null 2>&1 || exit 1
now=$(date +%s)
apt_repo() { SOURCE_DATE_EPOCH=${AT:-$now} "$here/tools/apt.sh" "$work/$1" "$work/web/$2" "$3@vein.invalid"; } # RELEASE NAME KEY
AT=$((now - 3600)) here_check "a repository is made of it" apt_repo old a one
here_check "and one of the next version, signed with the second key" apt_repo new b two
refuses "what is there already stays" "is there already" apt_repo new b two
refuses "a key that people do not have" "is none of the keys" apt_repo new x other
[ ! -e "$work/web/x" ]; report $? "leaves nothing behind" "$(ls "$work/web")"
cp -R "$work/new" "$work/bent"; echo x >>"$(ls "$work"/bent/vein_*_arm64.deb "$work"/bent/vein_*_amd64.deb 2>/dev/null | head -1)"
refuses "a package that is not the one on the list" "is not the file of the release" apt_repo bent x one
cp -R "$work/bent" "$work/both"; rm "$work/both/vein-release.txt"; "$here/tools/release_list.sh" "$next" "$work/both" >/dev/null; for f in "$work"/both/*.deb; do cmp -s "$f" "$work/new/$(basename "$f")" || shasum -a 256 "$f" >>"$work/strange"; done
refuses "a package that was changed together with the list" "is not what the workflow release has built" apt_repo both x one
sed -i.x 1d "$work/bent/vein-release.txt"; refuses "a list in another format" "is no list" apt_repo bent x one
gpg --armor --export one@vein.invalid >"$work/single.asc"; APT_KEYS=$work/single.asc refuses "one key alone" "needs two keys" apt_repo new x one
# Those that apt has to refuse: signed by somebody else, with another package, and one that has run out.
APT_KEYS=$work/other.asc; gpg --armor --export other@vein.invalid one@vein.invalid >"$APT_KEYS"; apt_repo new stranger other >/dev/null 2>&1; export APT_KEYS=$work/keys.asc
cp -R "$work/web/b" "$work/web/bent"; for f in "$work"/web/bent/pool/*/vein_*.deb; do printf x | dd of="$f" bs=1 seek=2000 conv=notrunc 2>/dev/null; done
AT=$((now - 91 * 86400)) apt_repo new late one >/dev/null

docker network create $box >/dev/null || exit 1
docker run -d --network $box --name $box-web -v "$work/web:/srv:ro" busybox:1.37 httpd -f -h /srv >/dev/null || exit 1
docker run -d --network $box --privileged --cgroupns=private --tmpfs /run --tmpfs /tmp --name $box $image >/dev/null || exit 1
web=http://$(docker inspect -f "{{(index .NetworkSettings.Networks \"$box\").IPAddress}}" $box-web)
for ((i = 0; i < 150; i++)); do in_box 'systemctl is-system-running | grep -qE "running|degraded"' 2>/dev/null && break; sleep 0.2; done
# As docs/RELEASING.md has it. Only this repository, so that nothing here waits for Debian.
use() { in_box "mkdir -p /etc/apt/keyrings && curl -sSf $web/a/vein.pgp -o /etc/apt/keyrings/vein.pgp && printf '%s\n' 'Types: deb' 'URIs: $web/$1' 'Suites: stable' 'Components: main' 'Signed-By: /etc/apt/keyrings/vein.pgp' >/etc/apt/sources.list.d/vein.sources"; }
update='apt-get update -o Dir::Etc::sourcelist=/dev/null -o APT::Update::Error-Mode=any'
running='for ((i = 0; i < 100; i++)); do vein status >/dev/null 2>&1 && break; sleep 0.1; done; [ "$(systemctl is-active vein)" = active ] && vein status'
offers() { echo "apt-cache policy vein | tee /dev/stderr | grep -q 'Candidate: $1\$'"; } # VERSION
use a
check "the machine takes the repository" "$update && $(offers "$version")"
check "installs Vein from it" "DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends vein && $running && dpkg -s vein | grep -qx 'Version: $version'"
check "the app is there for desktops" "apt-cache show vein-app | grep -qx 'Depends: vein (= $version), .*'"
check "a network, a setting and a name" "net=\$(vein net new home 10.9.0.0/24 open) && vein join \$net && vein set \$net allowDNS=1 && echo '{\"machineName\": \"box\", \"port\": 9811}' >/var/lib/vein/vein.conf && systemctl restart vein && $running && echo \$net >/root/net && vein id >/root/id"
kept='for ((i = 0; i < 100; i++)); do ip -4 addr show dev vein0 2>/dev/null | grep -q 10.9.0.1/24 && break; sleep 0.1; done; vein id | diff - /root/id && ip -4 addr show dev vein0 | grep 10.9.0.1/24 && [ "$(vein get $(cat /root/net) allowDNS)" = 1 ] && vein status --json | grep -q "\"port\":9811" && vein net members home | grep "box (Linux"'
check "is as it should be before the update" "$kept"
for bad in "stranger NO_PUBKEY|not signed|public key" "late expired|not valid"; do
  use "${bad%% *}"; check "a repository that is ${bad%% *} is refused" "! $update >/root/said 2>&1 && cat /root/said && grep -qiE '${bad#* }' /root/said && $(offers "$version")"
done
use bent; check "a package that somebody changed is refused" "$update && ! apt-get install -y vein >/root/said 2>&1 && cat /root/said && grep -qiE 'hash sum mismatch|unexpected size' /root/said && dpkg -s vein | grep -qx 'Version: $version'"
use b
check "the next version is there" "$update && $(offers "$next")"
check "apt upgrade takes it" "systemctl show vein -p MainPID --value >/root/pid && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y && dpkg -s vein | grep -qx 'Version: $next' && $running && [ \$(systemctl show vein -p MainPID --value) != \$(cat /root/pid) ]"
check "identity, network and settings are the same" "$kept"
# At the same address, as somebody on the way would do it.
mv "$work/web/b" "$work/web/gone"; cp -R "$work/web/a" "$work/web/b"
check "an older repository in place of it does not take it back" "$update; $(offers "$next") && ! apt-get upgrade -y | grep -q DOWNGRADED && dpkg -s vein | grep -qx 'Version: $next'"
echo "$passed passed, $failed failed"
[ $failed = 0 ]
