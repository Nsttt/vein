#!/bin/bash
# Plays release.sh through in a small repository, with stand-ins for GitHub and the build: what it signs, what it refuses, and what
# happens when it breaks off. It takes a few seconds, and needs git and ssh-keygen.
cd "$(dirname "$0")/.." || exit 1
unset SIGN_APP SIGN_PKG NOTARY VEIN DIR SIGNERS
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; R=$D/r; bad=0; mkdir -p $R/tools $R/docs $R/packaging/macos $D/bin $D/draft; cp tools/release.sh $R/tools/; cd $R; git init -q .; ssh-keygen -q -t ed25519 -N '' -C x -f $D/k; echo "releases@vein namespaces=\"vein-release\" $(cut -d' ' -f1,2 $D/k.pub)" >docs/release-signers
printf '#!/bin/bash\n[ -z "${VEIN:-}" ] || exit 9\n[ -z "${BREAK:-}" ] || exit 7\nmkdir -p out; echo signed >out/vein-0.1.0.pkg\n' >packaging/macos/build.sh; chmod 755 packaging/macos/build.sh; git add -A; git -c user.name=x -c user.email=x@x -c commit.gpgsign=false commit -qm x; git tag v0.1.0
echo ci >$D/draft/vein-0.1.0.pkg; echo deb >$D/draft/vein_0.1.0_amd64.deb; (cd $D/draft; shasum -a 256 * | sed 's/^/build \/ Linux packages\tstep\t2026Z built /') >$D/log
# GitHub, as far as release.sh asks it.
cat >$D/bin/gh <<E2
#!/bin/bash
case "\$1 \$2" in
"release view") echo true ;; "run list") echo 7 ;; "run view") cat $D/log ;;
"release download") shopt -s dotglob; cp -- $D/draft/* "\$5/" ;; "release upload") case "\${!#}" in *\${FAILON:-none}) exit 1 ;; esac; cp "\${!#}" $D/draft/ ;;
esac
E2
printf '#!/bin/bash\nexit 0\n' >$D/bin/blood; chmod 755 $D/bin/*; export PATH=$D/bin:$PATH
# What it has to end with, and what it is about.
r() { local want=$1; shift; /bin/bash tools/release.sh v0.1.0 ../k >$D/out 2>&1; local c=$?; [ $c = $want ] && echo "ok    $*" || { echo "FAIL  $*: $c"; cat $D/out; bad=1; }; }
r 0 plain; echo x >$D/draft/more; printf "build / Windows install\tstep\t2026Z built %s\n" "$(cd $D/draft; shasum -a 256 more)" >>$D/log; r 1 a sum from another job; rm $D/draft/more
 echo evil >$D/draft/vein_0.1.0_amd64.deb; r 1 changed file; echo deb >$D/draft/vein_0.1.0_amd64.deb
echo x >"$D/draft/-x"; r 1 a name with a hyphen; rm "$D/draft/-x"; echo x >$D/draft/.x; r 1 a hidden file; rm $D/draft/.x
export SIGN_PKG=x; r 2 one of three; export SIGN_APP=x NOTARY=x
BREAK=1 r 1 mac build fails; VEIN=/bin/ls r 0 VEIN is set; [ "$(cat $D/draft/vein-0.1.0.pkg)" = signed ] || { echo "FAIL  the draft has the package without a signature"; bad=1; }; echo half >$D/draft/vein-0.1.0.pkg; r 0 again after a broken upload; rm $D/draft/vein-0.1.0.pkg; FAILON=SHA256SUMS r 1 upload breaks off; r 0 again; (cd $D/draft && shasum -a 256 -c SHA256SUMS >/dev/null) || bad=1
exit $bad
