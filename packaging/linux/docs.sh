#!/bin/bash
# docs.sh DIR [PAGE...]: puts the documents of the packages into DIR, for a machine without internet: README.md, and the pages of the site, all side by side.
# With names of pages, such as app, only those. Links between them lead there, and all others to the site or the repository.
set -euo pipefail
cd "$(dirname "$0")/../.."
to=$1; shift
pages=web/site/src/content/docs/docs
if [ $# = 0 ]; then
  install -m 644 README.md THIRD-PARTY.md "$to/"
  set -- $(cd $pages && ls *.md | sed 's/\.md$//')
  perl -i -pe 's{\]\((?!https?:|#)([^)\s]+)\)}{$1 eq "THIRD-PARTY.md" ? "]($1)" : "](https://github.com/Nsttt/vein/blob/main/$1)"}ge' "$to/README.md" "$to/THIRD-PARTY.md"
fi
for page; do
  install -m 644 "$pages/$page.md" "$to/"
  # The title is a heading here, and :::caution[Warning] a word in bold.
  HERE="$*" perl -0777 -i -pe '
    BEGIN { %here = map { $_ => 1 } split / /, $ENV{HERE}; %word = (note => "Note", tip => "Tip", caution => "Warning", danger => "Be careful") }
    s{\A---\ntitle: "?(.*?)"?\n.*?\n---\n}{# $1\n}s;
    s{^:::(\w+)(?:\[(.+?)\])?$}{"**" . ($2 // $word{$1}) . "**\n"}gme; s{^:::\n}{}gm;
    s{\]\(/docs/(?:([a-z-]+)/)?(#[^)\s]*)?\)}{my ($p, $at) = ($1 // "index", $2 // ""); $here{$p} ? "]($p.md$at)" : "](https://vein.nstlopez.com/docs/" . ($p eq "index" ? "" : "$p/") . "$at)"}ge;
    s{\]\(/(?!docs/)([^)\s]*)\)}{](https://vein.nstlopez.com/$1)}g;
    s{\]\((?:\.\./)+assets/([^)\s]+)\)}{](https://github.com/Nsttt/vein/raw/main/web/site/src/assets/$1)}g' "$to/$page.md"
done
