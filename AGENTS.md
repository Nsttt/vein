# Working on Vein

- Commit often, one finished change at a time, and push each commit to `origin`.
- Run `tools/test.sh` before pushing a change to the code.
- Review each finished change by itself, not several together: every round reads all of it again.
- Run reviews, labs and other long waits in the background and wait for their notification, not with `sleep`. A review is void when
  its checkout changes meanwhile, so do the next change in another worktree.
- Stay on the newest Blood. Before a change to the code, run `tools/blood_update.sh --check`. If there is a newer one and no pull request
  for it yet, move to it first, as a change of its own. `docs/BLOOD.md` says how, and lists what is new in Blood that we could use:
  look there before writing something that Blood may have by now.
- If `blood` is not found: `export PATH="$HOME/.blood/bin:$PATH"`. It fetches the version that `workspace.blood` pins.
- Keep addresses, host names and other details of real machines out of the repo.
- `README.md` says how to build and test. `docs/SPEC.md` has the protocol.
