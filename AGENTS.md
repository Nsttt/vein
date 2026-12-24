# Working on Vein

- Commit often, one finished change at a time, and push each commit to `origin`.
- Run `tools/test.sh` before pushing a change to the code.
- Review each finished change by itself, not several together: every round reads all of it again.
- Run reviews, labs and other long waits in the background and wait for their notification, not with `sleep`. A review is void when
  its checkout changes meanwhile, so do the next change in another worktree.
- Blood 0.0.19 is not installed system-wide. If `blood` is not found, it may be next to this repo:
  `export PATH="$PWD/../toolchain/macos:$PATH"`.
- Keep addresses, host names and other details of real machines out of the repo.
- `README.md` says how to build and test. `docs/SPEC.md` has the protocol.
