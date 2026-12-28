#!/bin/bash
# docs.sh DIR: puts the documents of the packages into DIR, all side by side. Links between them lead there, and all others to the repository.
set -euo pipefail
cd "$(dirname "$0")/../.."
shipped=(README.md THIRD-PARTY.md docs/{API,APP,ARTERIES,BRIDGE,COMMANDS,CONSOLE,CONTROLLER,EXIT,FIRST_NETWORK,GAMES,GUIDE,HEARTS,INSTALL,LAPTOP_TO_SERVER,LIMITS}.md
  docs/{MEMBERS,NAMES,OWN_PAGE,PERMISSIONS,ROUTES,RULES,RUN_A_HEART,SERVICE,SETTINGS,SPEC,TROUBLESHOOTING,WAKE}.md)
install -m 644 "${shipped[@]}" "$1/"
for f in "${shipped[@]}"; do
  SHIPPED="${shipped[*]}" FROM=$(dirname "$f") perl -i -pe '
    BEGIN { %here = map { $_ => 1 } split / /, $ENV{SHIPPED} }
    s{\]\((?!https?:|#)([^)\s#]+)(#[^)\s]*)?\)}{
      my ($to, $at) = ($ENV{FROM} eq "." ? $1 : "$ENV{FROM}/$1", $2 // "");
      1 while $to =~ s{[^/]+/\.\./}{};
      "](" . ($here{$to} ? $to =~ s{.*/}{}r : "https://github.com/Nsttt/vein/blob/main/$to") . "$at)"
    }ge' "$1/$(basename "$f")"
done
