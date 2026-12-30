#!/bin/sh
# Installs the newest Vein, or updates the one that is here, on Linux, UniFi gateways and macOS:
#   curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh
#   curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh -s -- app      on a Linux desktop, with the app in the tray
# It takes the package from the releases on GitHub, and installs only what one of the keys below has signed.
# https://vein.nstlopez.com/docs/start/install/ says how to do the same by hand.
set -eu
releases=https://github.com/Nsttt/vein/releases
list=vein-release.txt
# web/site/scripts/sources.mjs puts the version here that the site offers. An older one is not the newest, whoever says so.
least=RELEASE_VERSION
say() { echo "vein: $*"; }
die() { echo "vein: $*" >&2; exit 1; }
# web/site/scripts/sources.mjs puts the lines of docs/release-signers in here.
signers() {
  cat <<'END'
RELEASE_SIGNERS
END
}

# The name of this system in the signed list.
find_system() {
  case $(uname -s) in
  Linux)
    # dpkg knows it better: a 64-bit kernel may have a 32-bit system on it.
    machine=$(dpkg --print-architecture 2>/dev/null || uname -m)
    case $machine in
    x86_64 | amd64) arch=amd64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) die "there is no package for this processor: $machine" ;;
    esac
    if command -v midclt >/dev/null; then die "a TrueNAS takes Vein as an app: https://vein.nstlopez.com/docs/machine/truenas/"; fi
    system=linux-$arch
    # UniFi OS is a Debian too, but a firmware update would throw a package of it away.
    if command -v ubnt-device-info >/dev/null && [ -d /data ]; then
      [ -z "$app" ] || die "the app is for a desktop, and this is a UniFi gateway"
      return
    fi
    if command -v apt-get >/dev/null; then
      case " $(. /etc/os-release 2>/dev/null; echo "${ID:-} ${ID_LIKE:-}") " in *" debian "* | *" ubuntu "*) system=debian-$arch ;; esac
    fi
    ;;
  Darwin)
    # uname says x86_64 to a program that runs under Rosetta.
    [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] || die "Vein needs a Mac with Apple silicon"
    [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 15 ] || die "Vein needs macOS 15 or later"
    system=macos-arm64
    ;;
  *) die "there is no package for $(uname -s): https://vein.nstlopez.com/get/ has the systems" ;;
  esac
}

# At most $3 bytes, since nobody has checked yet what comes: it must not fill the disk. The curl of Debian 12 looks only at the size that a server
# announces, so head counts what comes. When that has enough, curl cannot go on and says so.
load() {
  rm -f "$work/failed"
  { curl -fsSL --retry 3 "$releases/$1/$2" || : >"$work/failed"; } | head -c "$3" >"$work/$2"
  [ ! -e "$work/failed" ]
}

# Loads the list of the newest release, and believes it only with our signature and a date that is not too old.
load_list() {
  { load latest/download $list 100000 && load latest/download $list.sig 100000; } ||
    die "the signed list of the newest release was not loaded. Is there a way to github.com from here?"
  signers >"$work/signers"
  said=$(ssh-keygen -Y verify -f "$work/signers" -I releases@vein -n vein-release -s "$work/$list.sig" <"$work/$list" 2>&1) ||
    die "nobody we know has signed the list of the newest release, so nothing was installed: $said"
  [ "$(sed -n 1p "$work/$list")" = "vein-release 1" ] || die "the list of the newest release has another format: load this script again"
  version=$(sed -n 's/^version //p' "$work/$list")
  [ "$(printf '%s\n' "$least" "$version" | sort -V | head -n 1)" = "$least" ] || die "the list names Vein $version as the newest, and $least is out already, so nothing was installed. Look at $releases"
  signed=$(sed -n 's/^signed //p' "$work/$list" | tr -dc 0-9)
  # The list is signed anew at least every two months. An older one may hide a newer release. macOS wants -r, all others -d.
  then=$(($(date +%s) - 90 * 86400))
  oldest=$(date -u -d "@$then" +%Y%m%d%H%M%S 2>/dev/null || date -u -r "$then" +%Y%m%d%H%M%S)
  [ "${signed:-0}" -ge "$oldest" ] || die "the list of the newest release was signed more than 90 days ago, so nothing was installed. Look at $releases"
}

# Loads the package for the system $1, and puts its name into $file.
load_package() {
  row=$(awk -v s="$1" '$1 == s { print $2 " " $3 }' "$work/$list")
  sum=${row%% *} file=${row#* }
  case $file in "" | *[!A-Za-z0-9._-]*) die "Vein $version has no package for $1" ;; esac
  say "loading $file"
  load "download/v$version" "$file" 100000000 || die "$file was not loaded"
  have=$(if command -v sha256sum >/dev/null; then sha256sum "$work/$file"; else shasum -a 256 "$work/$file"; fi)
  [ "${have%% *}" = "$sum" ] || die "$file is not the file that was signed, so nothing was installed"
}

main() {
  app=
  case "${1:-}" in "") ;; app) app=yes ;; *) die "\"$1\" is none of the choices: there is only \"app\"" ;; esac
  [ "$(id -u)" = 0 ] || die "run this as root: curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh"
  find_system
  command -v curl >/dev/null || die "curl is missing"
  command -v ssh-keygen >/dev/null || die "ssh-keygen is missing, which checks the signature. It comes with OpenSSH: install openssh-client, or openssh-clients"
  umask 022
  # Nobody else may change what is in there. On Linux not in /tmp, where some machines let no program run.
  if [ -d /var/lib ]; then work=$(mktemp -d /var/lib/vein-install.XXXXXX); else work=$(mktemp -d /tmp/vein-install.XXXXXX); fi
  trap 'rm -rf "$work"' EXIT
  trap 'exit 1' HUP INT TERM
  # apt reads the package as a user of its own.
  chmod 755 "$work"
  load_list
  load_package "$system"
  # What installs must not read the rest of this script, which may come through a pipe.
  case $system in
  debian-*)
    set -- "$work/$file"
    if [ -n "$app" ]; then load_package debian-app; set -- "$@" "$work/$file"; fi
    export DEBIAN_FRONTEND=noninteractive
    # A new machine has no lists of packages yet, and Vein may need one from there.
    apt-get install -y "$@" </dev/null || { apt-get update </dev/null && apt-get install -y "$@" </dev/null; } || die "apt did not install it"
    ;;
  linux-*)
    mkdir "$work/new"
    tar -xzf "$work/$file" -C "$work/new" --strip-components 1
    sh "$work/new/install.sh" </dev/null
    if [ -n "$app" ]; then sh "$work/new/install.sh" app </dev/null; fi
    ;;
  macos-*) installer -pkg "$work/$file" -target / </dev/null ;;
  esac
  say "Vein $version is installed. To join a network: sudo vein join INVITE"
}

# The last line, so that half a script does nothing.
main "$@"
