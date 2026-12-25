#!/bin/bash
# Our ML-KEM by itself: against OpenSSL, and under valgrind, which follows the secrets through the compiled program and reports each
# branch and each address that depends on one. What it finds is about this processor and this compiler, so both CI and a Mac run it.
LAB=${LAB:-mlkem}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
: "${CHECK:=/root/vein-mlkem}"
here=$(dirname "$0")
check "it agrees with OpenSSL on random keys and messages, also on ciphertexts that were changed" python3 "$here/../vectors/mlkem_openssl.py" "$CHECK" 200

marked() { valgrind -q --error-exitcode=9 --error-limit=no --num-callers=6 "$CHECK" "$1" >"$STATE/$1" 2>&1; } # STEP
sees() { ! marked leak && grep -q "Conditional jump or move depends on uninitialised" "$STATE/leak" && grep -q "Use of uninitialised value" "$STATE/leak" || { cat "$STATE/leak"; false; }; }
check "valgrind sees a program whose branch and whose address depend on a secret" sees
check "encapsulation has no branch and no address that depends on a secret" eval 'marked wrap || { cat "$STATE/wrap"; false; }'
check "nor has decapsulation, whether the ciphertext is good or not" eval 'marked open || { cat "$STATE/open"; false; }'
# The matrix is drawn from rho, which is public but follows from the seed. Everything else that is reported is a mistake.
only_the_matrix() {
  marked pair
  python3 - "$STATE/pair" <<'P'
import re, sys
text = open(sys.argv[1]).read()
reports = [r for r in re.split(r"(?m)^==\d+== *$", text) if "ninitialised" in r]
bad = [r for r in reports if not re.search(r"(at|by) 0x[0-9A-F]+: .*draw_entry", r)]
print("\n".join(bad))
sys.exit(1 if bad or not reports else 0)
P
}
check "nor has making a key, but for the matrix, which is public" only_the_matrix
# A division takes longer for some numbers than for others, and valgrind does not see that.
divisions() { objdump -d --no-show-raw-insn "$CHECK" | awk '/^[0-9a-f]+ <.*>:$/ { in_it = /mlkem/ && !/mlkem_check/; if (in_it) seen++ } in_it && $2 ~ /^([us]div|i?div[bwlq]?)$/ { print; bad = 1 } END { exit bad || seen < 3 }'; }
check "and there is no division in it" divisions
complete
