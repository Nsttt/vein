#!/bin/bash
# Puts the files of the page into node/console/page_files.blood. With --check it only says whether that is up to date.
cd "$(dirname "$0")/.." || exit 1
make() {
  printf '%s\n' '/// The files of web/console/page/, as tools/page.sh put them here. Change those and run it again.' 'namespace veind'
  for f in HTML:index.html CSS:page.css JS:page.js ICON:icon.svg MARK:mark.svg; do
    printf '\npriv const PAGE_%s: str = r###"' "${f%%:*}"; cat "web/console/page/${f##*:}"; printf '"###\n'
  done
  for f in TEXT:text CODE:code; do
    printf '\npriv const PAGE_%s: str = "%s"\n' "${f%%:*}" "$(base64 <"web/console/page/${f##*:}.woff2" | tr -d '\n')"
  done
}
grep -l '"###' web/console/page/* && { echo '"### would end the text early'; exit 1; }
if [ "$1" = --check ]; then make | cmp -s - node/console/page_files.blood || { echo "run tools/page.sh: node/console/page_files.blood is not what web/console/page has"; exit 1; }
else make >node/console/page_files.blood; fi
