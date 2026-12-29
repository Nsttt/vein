#!/bin/bash
# Checks the installer package without installing it: app/macos/test/package.sh PKG
# The scripts in it run on a directory that stands in for the disk, with stand-ins for the tools of the system. What only a real
# installation shows, such as an app that opens in the session of somebody, is not checked. It takes about ten seconds.
set -u
pkg=${1:?usage: app/macos/test/package.sh PKG}
work=$(cd "$(mktemp -d)" && pwd -P)
trap 'rm -rf "$work"' EXIT
bad=0
ok() { if eval "$2"; then echo "ok  $1"; else echo "BAD $1"; bad=1; fi; }

pkgutil --expand-full "$pkg" "$work/pkg" || exit 1
app=$work/pkg/vein.app.pkg node=$work/pkg/vein.pkg
ok "everything belongs to root, and nobody else can write to it" \
  '! for p in "$app" "$node"; do lsbom -p MUG "$p/Bom"; done | grep -vE "^[-d]rw[-x]r-[-x]r-[-x] 	root	wheel"'
ok "it says nothing about the Applications folder" '! lsbom -s "$node/Bom" | grep -q Applications && grep -q "install-location=\"/Applications/Vein.app\"" "$app/PackageInfo"'
ok "it installs the app where it should be, and over any version" '! grep -hE "<bundle |<(relocate|bundle-version)>" "$app/PackageInfo" "$node/PackageInfo"'
ok "the app comes before the script that opens it" '[ "$(grep -o "<pkg-ref id=\"[a-z.]*\"/>" "$work/pkg/Distribution" | tr -d "\n")" = "<pkg-ref id=\"vein.app.pkg\"/><pkg-ref id=\"vein.pkg\"/>" ]'
cp -R "$app/Payload" "$work/Vein.app"
ok "the signature holds" 'codesign --verify --strict "$work/Vein.app"'
agent=$node/Payload/Library/LaunchAgents/vein.app.plist info=$work/Vein.app/Contents/Info.plist
ok "the license is in it" 'grep -q "^MIT License" "$node/Payload/Library/Vein/doc/LICENSE"'
ok "the lists are well formed" 'plutil -lint -s "$agent" "$info"'
ok "the agent starts the program of the app" '[ "$(plutil -extract ProgramArguments.0 raw "$agent")" = "/Applications/Vein.app/Contents/MacOS/$(plutil -extract CFBundleExecutable raw "$info")" ] && [ -x "$work/Vein.app/Contents/MacOS/Vein" ]'
ok "the app has no Dock icon, and the version of the node" '[ "$(plutil -extract LSUIElement raw "$info")" = true ] && [ "$(plutil -extract CFBundleShortVersionString raw "$info")" = "$(sed -n "s/.*<pkg-ref id=\"vein.pkg\" version=\"\([^\"]*\)\".*/\1/p" "$work/pkg/Distribution" | head -1)" ]'
ok "the app runs on macOS 15 and Apple silicon" 'vtool -show-build "$work/Vein.app/Contents/MacOS/Vein" | grep -q "minos 15.0" && [ "$(lipo -archs "$work/Vein.app/Contents/MacOS/Vein")" = arm64 ]'
ok "nothing of the tests is in it" '! strings "$work/Vein.app/Contents/MacOS/Vein" | grep -qE "VEIN_PATIENCE|vein.app.test|open submenu"'

# ---- The scripts ----
disk=$work/disk tools=$work/tools said=$work/said
mkdir "$tools"
for t in launchctl sudo open pkill pkgutil ps stat id; do
  cat >"$tools/$t" <<'STUB'
#!/bin/bash
echo "$(basename "$0") $*" >>"$SAID"
case $(basename "$0") in
  sudo) shift 2; exec "$@" ;;
  launchctl) [ "$1" != asuser ] || { shift 2; exec "$@"; } ;;
  open) [ -z "${NO_OPEN:-}" ] ;;
  ps) cat "$RUNNING" ;;
  stat) case $2 in %Su) echo "$PERSON" ;; *) [ "$PERSON" = root ] && echo 0 || echo 501 ;; esac ;;
  id) case ${2:-} in "") echo 0 ;; *) echo 501 ;; esac ;;
esac
STUB
  chmod +x "$tools/$t"
done
# Puts a script of the package onto the stand-in for the disk. One that would still touch the real one does not run at all.
adapt() {
  sed -E -e "s|^export PATH=.*|export PATH='$tools:/usr/bin:/bin:/usr/sbin:/sbin'|" -e "s#/(usr/local|Library|Applications)/#$disk/\1/#g" "$1" >"$2"
  if sed "s#$disk/##g" "$2" | grep -qE "/(usr/local|Library|Applications)/" || ! grep -qF "PATH='$tools" "$2"; then echo "BAD $1 names the real disk"; exit 1; fi
  chmod +x "$2"
}
fresh() { # Makes the disk as it is when the files of the package are there.
  rm -rf "$disk"; mkdir -p "$disk/Library/Vein/doc" "$disk/Library/LaunchAgents" "$disk/Applications" "$disk/usr/local/bin" "$disk/Library/Application Support/Vein"
  cp -R "$work/Vein.app" "$disk/Applications/"; cp "$agent" "$disk/Library/LaunchAgents/"
  # shellcheck disable=SC2016
  printf '#!/bin/bash\necho "vein $*" >>"$SAID"\ncase "$1 $2" in "$FAIL") echo "vein: no" >&2; exit 1;; "app allow") mkdir -p "%s";; esac\n' "$disk/Library/Application Support/Vein App" >"$disk/Library/Vein/vein"
  chmod +x "$disk/Library/Vein/vein"; adapt "$node/Payload/Library/Vein/vein-uninstall" "$disk/Library/Vein/vein-uninstall"
  : >"$said"; : >"$work/running"; person=kim fail=none
}
run() { SAID=$said RUNNING=$work/running PERSON=$person FAIL=$fail NO_OPEN=${no_open:-} "$@" >"$work/out" 2>&1; code=$?; }
adapt "$node/Scripts/postinstall" "$work/postinstall"
heard() { grep -qxF -- "$1" "$said"; }
runs=$disk/Applications/Vein.app/Contents/MacOS/Vein

fresh; run "$work/postinstall"
ok "a new installation starts the node, allows the person at the screen, and opens the app for them" \
  '[ $code = 0 ] && heard "vein service install" && heard "vein app allow kim" && heard "launchctl asuser 501 sudo -u #501 open $disk/Applications/Vein.app" && heard "open $disk/Applications/Vein.app" && ! grep -q "^pkill" "$said"'
ok "without a list of common hearts in the package nobody asks for one" '! grep -q start-with "$said"'
fresh; echo list >"$disk/Library/Vein/aorta"; run "$work/postinstall"
ok "with one, the node gets it before it starts" \
  '[ $code = 0 ] && [ "$(sed -n 1,2p "$said")" = "vein --dir $disk/Library/Application Support/Vein start-with $disk/Library/Vein/aorta"$'"'\n'"'"vein service install" ]'
fresh; echo list >"$disk/Library/Vein/aorta"; fail="--dir $disk/Library/Application Support/Vein"; run "$work/postinstall"
ok "when it does not take the list it is installed all the same" '[ $code = 0 ] && grep -q "vein: no" "$work/out" && heard "vein service install"'
for who in root _mbsetupuser loginwindow; do
  fresh; person=$who; run "$work/postinstall"
  ok "without a person at the screen ($who) nobody is allowed" '[ $code = 0 ] && heard "vein service install" && ! grep -qE "app allow|^open" "$said"'
done
fresh; printf '  501 %s\n  502 %s\n  503 /bin/%s\n    0 /sbin/launchd\n' "$runs" "$runs" zsh >"$work/running"; run "$work/postinstall"
ok "an update starts the app again for each who had it open, and opens no window" \
  '[ $code = 0 ] && grep -q "^pkill" "$said" && [ "$(grep -c "^open " "$said")" = 2 ] && [ "$(grep -c "^open .* --args --at-login$" "$said")" = 2 ] && heard "launchctl asuser 502 sudo -u #502 open $disk/Applications/Vein.app --args --at-login"'
fresh; mkdir -p "$disk/Library/Application Support/Vein App"; run "$work/postinstall"
ok "an update allows nobody anew, since somebody may have been forbidden" '[ $code = 0 ] && heard "vein service install" && ! grep -q "app allow" "$said"'
fresh; fail="app allow" no_open=1; run "$work/postinstall"; no_open=
ok "when the app fails the node is installed all the same, and it says so" '[ $code = 0 ] && grep -q "sudo vein app allow kim" "$work/out" && grep -q "did not open for user 501" "$work/out"'
fresh; fail="service install"; run "$work/postinstall"
ok "when the node fails the installation fails" '[ $code != 0 ] && ! grep -q "^open" "$said"'

gone() { [ ! -e "$disk/Applications/Vein.app" ] && [ ! -e "$disk/Library/LaunchAgents/vein.app.plist" ] && [ ! -e "$disk/Library/Vein" ]; }
fresh; run "$work/postinstall"; echo key >"$disk/Library/Application Support/Vein/identity"; : >"$said"
printf '  501 /System/Library/CoreServices/loginwindow.app/Contents/MacOS/loginwindow\n  502 /System/Library/CoreServices/loginwindow.app/Contents/MacOS/loginwindow\n  502 %s\n' "$runs" >"$work/running"
run "$disk/Library/Vein/vein-uninstall"
ok "removing Vein stops the app for everybody and takes it away" '[ $code = 0 ] && gone && heard "vein --dir $disk/Library/Application Support/Vein take-back" && heard "launchctl bootout gui/501/vein.app" && heard "launchctl bootout gui/502/vein.app" && grep -q "^pkill" "$said" && heard "pkgutil --forget vein.app.pkg"'
ok "it keeps who may use it" '[ -d "$disk/Library/Application Support/Vein App" ] && grep -q "Who may use the app" "$work/out"'
fresh; echo list >"$disk/Library/Vein/aorta"; run "$work/postinstall"; run "$disk/Library/Vein/vein-uninstall" --purge
ok "with --purge nothing is left" '[ $code = 0 ] && gone && [ -z "$(ls "$disk/Library/Application Support")" ]'
fresh; run "$work/postinstall"; rm -rf "$disk/Applications/Vein.app" "$disk/Library/LaunchAgents/vein.app.plist" "$disk/Library/Application Support/Vein App"; run "$disk/Library/Vein/vein-uninstall"
ok "it also removes a Vein that has no app" '[ $code = 0 ] && gone && ! grep -q "No such file" "$work/out"'
fresh; run "$work/postinstall"; fail="service uninstall"; run "$disk/Library/Vein/vein-uninstall"
ok "when the service does not go, all of it stays" '[ $code != 0 ] && [ -e "$disk/Applications/Vein.app" ]'
[ $bad = 0 ] || cat "$said" "$work/out"
exit $bad
