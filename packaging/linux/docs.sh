#!/bin/bash
# docs.sh DIR [PAGE...]: puts the documents of the packages into DIR, for a machine without internet: README.md, and the pages of the site, all side by side.
# With names of pages, such as app, only those. Links between them lead there, and all others to the site or the repository.
# /docs/start/install/ is install.md here, and the index.md of a folder has the name of the folder.
set -euo pipefail
cd "$(dirname "$0")/../.."
to=$1; shift
pages=web/site/src/content/docs/docs
name() { case $1 in "$pages/index.md") echo index ;; */index.md) basename "${1%/index.md}" ;; *) basename "$1" .md ;; esac; }
files=$(find $pages -name '*.md' | sort)
if [ $# = 0 ]; then
  install -m 644 README.md THIRD-PARTY.md "$to/"
  perl -i -pe 's{\]\((?!https?:|#)([^)\s]+)\)}{$1 eq "THIRD-PARTY.md" ? "]($1)" : "](https://github.com/Nsttt/vein/blob/main/$1)"}ge' "$to/README.md" "$to/THIRD-PARTY.md"
  # shellcheck disable=SC2046 # One word is one name.
  set -- $(for f in $files; do name "$f"; done)
fi
for page; do
  from=$(for f in $files; do if [ "$(name "$f")" = "$page" ]; then echo "$f"; fi; done)
  [ -f "$from" ] || { echo "docs.sh: there has to be one page called $page: $from" >&2; exit 1; }
  install -m 644 "$from" "$to/$page.md"
  # The title is a heading here, and :::caution[Warning] a word in bold.
  HERE="$*" perl -0777 -i -pe '
    BEGIN { %here = map { $_ => 1 } split / /, $ENV{HERE}; %word = (note => "Note", tip => "Tip", caution => "Warning", danger => "Be careful") }
    s{\A---\ntitle: "?(.*?)"?\n.*?\n---\n}{# $1\n}s;
    s{^:::(\w+)(?:\[(.+?)\])?$}{"**" . ($2 // $word{$1}) . "**\n"}gme; s{^:::\n}{}gm;
    s{\]\(/docs/((?:[a-z-]+/)*)(#[^)\s]*)?\)}{my ($path, $at) = ($1, $2 // ""); my $p = $path =~ m{([a-z-]+)/$} ? $1 : "index"; $here{$p} ? "]($p.md$at)" : "](https://vein.nstlopez.com/docs/$path$at)"}ge;
    s{\]\(/(?!docs/)([^)\s]*)\)}{](https://vein.nstlopez.com/$1)}g;
    s{\]\((?:\.\./)+assets/([^)\s]+)\)}{](https://github.com/Nsttt/vein/raw/main/web/site/src/assets/$1)}g' "$to/$page.md"
done
