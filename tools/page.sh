#!/bin/bash
# Puts the files of the control page into node/page_files.blood. With --check it only says whether that is up to date.
cd "$(dirname "$0")/.." || exit 1
make() {
  printf '%s\n' '/// The files of node/page/, as tools/page.sh put them here. Change those and run it again.' 'namespace veind'
  for f in HTML:index.html CSS:page.css JS:page.js ICON:icon.svg MARK:mark.svg; do
    printf '\npriv const PAGE_%s: str = r###"' "${f%%:*}"; cat "node/page/${f##*:}"; printf '"###\n'
  done
  for f in MONO:mono BOLD:mono-bold NARROW:narrow; do
    printf '\npriv const PAGE_%s: str = "%s"\n' "${f%%:*}" "$(base64 <"node/page/${f##*:}.woff2" | tr -d '\n')"
  done
}
grep -l '"###' node/page/* && { echo '"### would end the text early'; exit 1; }
if [ "$1" = --check ]; then make | cmp -s - node/page_files.blood || { echo "run tools/page.sh: node/page_files.blood is not what node/page has"; exit 1; }
else make >node/page_files.blood; fi
