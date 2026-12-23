# Working on Vein

- Commit often, one finished change at a time, and push each commit to `origin`.
- Run `tools/test.sh` before pushing a change to the code.
- Blood 0.0.19 is not installed system-wide. If `blood` is not found, it may be next to this repo:
  `export PATH="$PWD/../toolchain/macos:$PATH"`.
- Keep addresses, host names and other details of real machines out of the repo.
- `README.md` says how to build and test. `docs/SPEC.md` has the protocol.
