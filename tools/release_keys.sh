#!/bin/bash
# Puts docs/release-signers into node/system/release_keys.blood, so that each Vein knows who signs its successor. With --check it only says whether that is
# up to date. Without docs/release-signers there are no keys, and `vein newer` says so.
cd "$(dirname "$0")/.." || exit 1
make() {
  printf '%s\n' '/// The keys that sign releases, as tools/release_keys.sh put them here from docs/release-signers. Change that and run it again.' 'namespace veind'
  printf '\npriv const RELEASE_SIGNERS: str = r###"'; [ ! -e docs/release-signers ] || cat docs/release-signers; printf '"###\n'
}
if [ "${1:-}" = --check ]; then make | cmp -s - node/system/release_keys.blood || { echo "run tools/release_keys.sh: node/system/release_keys.blood does not have the keys of docs/release-signers"; exit 1; }
else make >node/system/release_keys.blood; fi
