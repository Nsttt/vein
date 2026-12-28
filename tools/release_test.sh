#!/bin/bash
# Plays release.sh through in a small repository, with stand-ins for GitHub and the build: what it signs, what it refuses, and what
# happens when it breaks off. Then it checks a release as docs/RELEASING.md tells people to. It takes a few seconds, and needs git and
# ssh-keygen. Its keys are made for it and thrown away.
cd "$(dirname "$0")/.." || exit 1
unset SIGN_APP SIGN_PKG NOTARY SIGN_APK_KEY VEIN DIR SIGNERS
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; R=$D/r; bad=0; L=vein-release.txt
mkdir -p $R/tools $R/docs $R/packaging/macos $R/app/android $D/bin $D/draft
cp tools/release.sh $R/tools/; mkdir $R/tools/ci; cp tools/ci/signed-linux.sh $R/tools/ci/
# The one command for macOS and Linux, as people read it.
sed -n '/^ssh-keygen -Y verify.* && /p' docs/RELEASING.md >$D/how; [ "$(wc -l <$D/how)" -eq 1 ] || { echo "FAIL  docs/RELEASING.md has no command to check a release"; exit 1; }
# And the same for release.yml, which refuses a tag before anything is built.
sed -n '/^          \[ .*docs\/release-signers/p' .github/workflows/release.yml >$D/ready; sed -n '/^          version=/p; /^          grep .*node\/main.blood/p' .github/workflows/release.yml >$D/version; cp -r node $D/node; [ -s $D/ready ] || { echo "FAIL  release.yml does not look at docs/release-signers"; exit 1; }
cd $R; git init -q .
for k in k k2 other; do ssh-keygen -q -t ed25519 -N '' -C x -f $D/$k; done
line() { echo "releases@vein namespaces=\"vein-release\" $(cut -d' ' -f1,2 $D/$1.pub)"; }
{ line k; line k2; } >docs/release-signers
printf '#!/bin/bash\n[ -z "${VEIN:-}" ] || exit 9\n[ -z "${BREAK:-}" ] || exit 7\nmkdir -p out; echo signed >out/vein-0.1.0.pkg\n' >packaging/macos/build.sh; chmod 755 packaging/macos/build.sh
# Only the build of the app may see its key.
sed -i.x '2i\
[ -z "${SIGN_APK_KEY:-}" ] || exit 8
' packaging/macos/build.sh; rm packaging/macos/build.sh.x
printf '#!/bin/bash\n[ "${SIGN_APK_KEY:-}" = secret ] && [ -z "${BREAK:-}" ] || exit 7\nmkdir -p "$(dirname "$1")"; echo app >"$1"\n' >app/android/build.sh; chmod 755 app/android/build.sh; git add -A; git -c user.name=x -c user.email=x@x -c commit.gpgsign=false commit -qm x; git tag v0.0.9; git tag v0.1.0
echo ci >$D/draft/vein-0.1.0.pkg; echo deb >$D/draft/vein_0.1.0_amd64.deb; (cd $D/draft; shasum -a 256 * | sed 's/^/build \/ Linux packages\tstep\t2026Z built /') >$D/log
printf 'build / %s\n' "Linux packages" "Windows package" macOS "Windows install" "macOS tests 1/2" >$D/jobs
# GitHub, as far as release.sh asks it.
cat >$D/bin/gh <<E2
#!/bin/bash
case "\$1 \$2" in
"release view") echo \${DRAFT:-true} ;; "run list") echo 7 ;;
# As it is when a part of the run has run again: the log of all of it is refused, and that of one job is not. The number of a job is its line in jobs.
"run view") case "\$3 \$5" in
  "7 jobs") awk -F '\t' '{ printf "%s{\"databaseId\":%d,\"name\":\"%s\"}", (NR > 1 ? "," : "{\"jobs\":["), NR, \$1 } END { print "]}" }' $D/jobs | jq -r "\$7" ;;
  "--job --log") [ "\$4" != "\${NOLOG:-}" ] || exit 1; awk -F '\t' -v job="\$(sed -n "\$4p" $D/jobs)" '\$1 == job' $D/log ;;
  *) echo "too many API requests needed to fetch logs" >&2; exit 1 ;; esac ;;
"release download") shopt -s dotglob; if [ "\${6:-}" = -p ]; then to=\$5; shift 5; while [ "\${1:-}" = -p ]; do for f in $D/draft/\$2; do [ ! -e "\$f" ] || cp -- "\$f" "\$to/"; done; shift 2; done; else cp -- $D/draft/* "\$5/"; fi ;;
"release upload") shift 4; for f; do case "\$f" in *\${FAILON:-none}) exit 1 ;; esac; cp "\$f" $D/draft/; done ;;
esac
E2
printf '#!/bin/bash\nexit 0\n' >$D/bin/blood
# A clock that a test can set.
printf '#!/bin/bash\n[ -n "${AT:-}" ] && echo "$AT" || exec /bin/date "$@"\n' >$D/bin/date
chmod 755 $D/bin/*; export PATH=$D/bin:$PATH
fail() { echo "FAIL  $*"; bad=1; }
# What it has to end with, and what it is about.
KEY=../k WORDS=v0.1.0
r() { local want=$1; shift; /bin/bash tools/release.sh $WORDS $KEY >$D/out 2>&1; local c=$?; [ $c = $want ] && echo "ok    $*" || { fail "$*: $c"; cat $D/out; }; }
says() { grep -q -- "$1" $D/out || { fail "it does not say: $1"; cat $D/out; }; }
r 0 plain
[ "$(sed 's/^signed .*/signed/; s/^released .*/released/; s/ [0-9a-f]\{64\} / SUM /' $D/draft/$L)" = "$(printf '%s\n' "vein-release 1" "version 0.1.0" released signed "debian-amd64 SUM  vein_0.1.0_amd64.deb" "macos-arm64 SUM  vein-0.1.0.pkg")" ] &&
  echo "ok    the list has version, dates, systems and sums" || { fail "another list"; cat $D/draft/$L; }
KEY=../k2 r 0 the second key signs as well
KEY=../other r 1 a key that nobody knows; says "is none of the keys"
line k >docs/release-signers; r 1 only one key; says "needs two keys"
{ line k; line k; } >docs/release-signers; r 1 the same key twice; { line k; line k2; } >docs/release-signers
git tag v0.2.0; r 1 a newer tag; says "newest tag here is v0.2.0"; git tag -d v0.2.0 >/dev/null; git tag v0.0.10; r 0 an older tag with a longer number
echo x >$D/draft/more; printf "build / Windows install\tstep\t2026Z built %s\n" "$(cd $D/draft; shasum -a 256 more)" >>$D/log; r 1 a sum from another job
cp $D/log $D/log.0; printf "build / macOS\tstep\t2026Z built %s\n" "$(cd $D/draft; shasum -a 256 more)" >>$D/log; r 1 a file for no system; says "more is no package"; mv $D/log.0 $D/log; rm $D/draft/more
NOLOG=2 r 1 a log that does not come; sed -i.x 3d $D/jobs; r 1 a run without one of the jobs; says "does not have the three jobs"; mv $D/jobs.x $D/jobs
echo evil >$D/draft/vein_0.1.0_amd64.deb; r 1 changed file; echo deb >$D/draft/vein_0.1.0_amd64.deb
echo x >"$D/draft/-x"; r 1 a name with a hyphen; rm "$D/draft/-x"; echo x >$D/draft/.x; r 1 a hidden file; rm $D/draft/.x
export SIGN_PKG=x; r 2 one of three; export SIGN_APP=x NOTARY=x
BREAK=1 r 1 mac build fails; VEIN=/bin/ls r 0 VEIN is set; [ "$(cat $D/draft/vein-0.1.0.pkg)" = signed ] || fail "the draft has the package without a signature"; echo half >$D/draft/vein-0.1.0.pkg; r 0 again after a broken upload; rm $D/draft/vein-0.1.0.pkg; FAILON=$L r 1 upload breaks off; AT=2026-02-03T04:05:06Z r 0 again; unset SIGN_PKG SIGN_APP NOTARY
# The app for Android is made and signed here, and nobody else can put one there.
rm -rf $D/kept; cp -r $D/draft $D/kept; echo ci >$D/draft/vein-0.1.0.pkg
SIGN_APK_KEY=secret r 0 with the key of the app; grep -q "^android-arm64 [0-9a-f]\{64\}  vein-0.1.0.apk$" $D/draft/$L && [ "$(cat $D/draft/vein-0.1.0.apk)" = app ] || fail "the list has no app"
grep -q secret $D/out && fail "it prints the key of the app"
r 1 an app that is there without the key; says "not what was built"
BREAK=1 SIGN_APK_KEY=secret r 1 the build of the app fails; says "nothing is signed"
echo evil >$D/draft/vein-0.1.0.apk; SIGN_APK_KEY=secret r 0 another app in the draft; [ "$(cat $D/draft/vein-0.1.0.apk)" = app ] || fail "the draft has the app of somebody else"
SIGN_PKG=x SIGN_APP=x NOTARY=x SIGN_APK_KEY=secret r 0 both are made here; [ "$(cat $D/draft/vein-0.1.0.pkg)" = signed ] || fail "the package for the Mac is not signed"
rm -rf $D/draft; mv $D/kept $D/draft

# As somebody who has loaded it.
people() { # WANT FILE WORDS...
  local want=$1 how; how=$(sed "s/FILE/$2/g" $D/how); shift 2
  (cd $D/draft && cp $R/docs/release-signers . && bash -c "$how") >$D/out 2>&1; local c=$?; rm -f $D/draft/release-signers
  { [ $c = 0 ] && echo yes || echo no; } | grep -qx "$want" && echo "ok    $*" || { fail "$*: $c"; cat $D/out; }
}
people yes vein-0.1.0.pkg "the command in the docs takes a good release"; says 'Good "vein-release"'; says "vein-0.1.0.pkg: OK"; says "version 0.1.0"; says "signed 2026-02-03T04:05:06Z"
people yes vein_0.1.0_amd64.deb "and the other file"
people no vein_0.0.9_amd64.deb "not one that is not in the list"
cp -r $D/draft $D/good; echo evil >$D/draft/vein-0.1.0.pkg; people no vein-0.1.0.pkg "nor a changed one"
sed -i.x 's/^version .*/version 0.3.0/' $D/draft/$L; people no vein_0.1.0_amd64.deb "nor a changed list"; rm -rf $D/draft; cp -r $D/good $D/draft

# The date of the list alone.
export DRAFT=false; WORDS="renew v0.1.0"
AT=2026-05-03T04:05:06Z r 0 renewed; diff <(grep -v ^signed $D/good/$L) <(grep -v ^signed $D/draft/$L) >$D/out && grep -qx "signed 2026-05-03T04:05:06Z" $D/draft/$L || { fail "more than the date is new"; cat $D/out; }
people yes vein-0.1.0.pkg "a renewed list is as good"
FAILON=$L.sig AT=2026-05-04T04:05:06Z r 1 a renewal breaks off between the list and its signature; cp $D/out $D/said; people no vein-0.1.0.pkg "nobody takes a list without its signature"
bash -c "$(sed -n 's/^if this breaks off: //p' $D/said)"; people yes vein-0.1.0.pkg "the command that it named puts both there"
AT=2026-05-05T04:05:06Z r 0 and it can be renewed again
AT=2026-04-03T04:05:06Z r 1 a clock that is behind; says "later than now"
DRAFT=true r 1 a draft is not renewed
WORDS="renew v0.0.10" r 1 nor an older release; says "newest tag here is v0.1.0"
sed -i.x 's/amd64/arm64/' $D/draft/$L; rm $D/draft/$L.x; r 1 nor a list that somebody has changed; says "nothing is renewed"
WORDS=v0.1.0 r 1 a published release is not signed again

# With a quantum-safe key beside the other one. Only the newest OpenSSL can make one.
export DRAFT=true; WORDS=v0.1.0; rm -rf $D/draft; cp -r $D/good $D/draft; echo ci >$D/draft/vein-0.1.0.pkg
ossl=${OPENSSL:-openssl}
if $ossl genpkey -algorithm SLH-DSA-SHA2-128s -out $D/k.slh 2>/dev/null && $ossl genpkey -algorithm SLH-DSA-SHA2-128s -out $D/k2.slh; then
  lasting() { echo "# vein-release slh-dsa-sha2-128s $($ossl pkey -in $D/$1.slh -pubout -outform DER | tail -c 32 | $ossl base64)"; }
  { line k; line k2; lasting k; } >docs/release-signers
  r 0 both kinds of keys; says "Good quantum-safe signature"; grep -q "BEGIN SLH-DSA" $D/draft/$L.sig || fail "the file has one signature"
  people yes vein-0.1.0.pkg "ssh-keygen takes the file with two signatures"
  KEY=../k2 r 1 a quantum-safe key that nobody knows; says "no good quantum-safe signature"
  mv $D/k.slh $D/x.slh; r 1 without the second key; says "there is no .*k.slh"; mv $D/x.slh $D/k.slh
  r 0 again; export DRAFT=false; WORDS="renew v0.1.0"; AT=2036-05-03T04:05:06Z r 0 renewed with both
  sed -i.x '/BEGIN SLH-DSA/,$d' $D/draft/$L.sig; rm $D/draft/$L.sig.x; AT=2036-06-03T04:05:06Z r 1 a list that lost one of them; says "nothing is renewed"
  export DRAFT=true; WORDS=v0.1.0; lasting k | sed 's/128s/128x/' >>docs/release-signers; r 1 a line with a mistake; says "with a mistake"
else echo "NOT TESTED  quantum-safe signatures: this takes OpenSSL 3.5 or later"; fi
{ line k; line k2; } >docs/release-signers; export DRAFT=false; WORDS=v0.1.0; KEY=../k

# What goes into the image of the container.
rm -rf $D/draft; mkdir $D/draft; for a in amd64 arm64; do echo $a >$D/draft/vein-0.1.0-linux-$a.tar.gz; done
DIR=$D/draft tools/release.sh v0.1.0 ../k >$D/out 2>&1 || { fail "no release with programs for Linux"; cat $D/out; }
rm -rf $D/good; cp -r $D/draft $D/good
image() { # WANT WORDS...
  local want=$1; shift; rm -rf out; tools/ci/signed-linux.sh v0.1.0 >$D/out 2>&1; [ $? = $want ] && echo "ok    $*" || { fail "$*"; cat $D/out; }
}
image 0 the image takes the programs that are signed; diff $D/good out/linux | grep -v vein-release && fail "it has other files"
DRAFT=true image 1 and none before the release is published; says "is not published"
echo evil >$D/draft/vein-0.1.0-linux-arm64.tar.gz; image 1 nor a changed one; says "arm64.tar.gz is not the file"; cp $D/good/*arm64* $D/draft/
sed -i.x '/^linux-arm64/d' $D/draft/$L; rm $D/draft/$L.x; image 1 nor with a changed list; says "nobody we know"; cp $D/good/$L $D/draft/
rm $D/draft/$L.sig; image 1 nor without a signature; sed 's/^version .*/version 0.0.9/' $D/good/$L >$D/draft/$L
ssh-keygen -q -Y sign -f ../k -n vein-release $D/draft/$L 2>/dev/null; image 1 nor with the list of another release; says "not that of v0.1.0"
rm $D/draft/$L; image 1 nor with a signature and no list; says "nobody we know"; rm $D/draft/$L.sig; image 0 a release that nobody signed is taken as it is; says "is not signed"; diff $D/good out/linux | grep -v vein-release && fail "it has other files"
rm $D/draft/*arm64*; image 1 but not without one of the programs

# Before anything is built.
ready() { local want=$1; shift; (set -e; . $D/ready) >$D/out 2>&1; [ $? = $want ] && echo "ok    $*" || { fail "$*"; cat $D/out; }; }
ready 0 release.yml takes two keys; line k >docs/release-signers; ready 1 and not one; rm docs/release-signers; ready 1 nor none
version_fits() { (cd $D && set -e; . ./version) >$D/out 2>&1; }
[ "$(grep -c . $D/version)" = 2 ] && version_fits && echo "ok    the program has the version of its package" || { fail "the program has another version than its package"; cat $D/out; }
sed -i.x 's/^pub const VERSION: str = .*/pub const VERSION: str = "0.0.1"/' $D/node/main.blood; version_fits && fail "another version in the program is taken" || echo "ok    release.yml refuses another version in the program"
exit $bad
