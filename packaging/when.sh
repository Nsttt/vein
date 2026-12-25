#!/bin/bash
# when.sh: the time that everything in a package has, in Unix seconds. It is that of the commit, so that whoever builds the package again gets the same
# bytes. SOURCE_DATE_EPOCH says another one, as other tools take it. Without git it is now.
# when.sh DIR: gives it to all files in DIR.
set -euo pipefail
at=${SOURCE_DATE_EPOCH:-$(git -C "$(dirname "$0")" log -1 --format=%ct 2>/dev/null || date +%s)}
[ $# = 1 ] || { echo "$at"; exit; }
stamp=$(if [ "$(uname -s)" = Darwin ]; then date -u -r "$at" +%Y%m%d%H%M.%S; else date -u -d "@$at" +%Y%m%d%H%M.%S; fi)
find "$1" -depth -exec env TZ=UTC touch -h -t "$stamp" {} +
