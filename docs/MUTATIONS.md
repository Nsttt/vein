# Can the tests fail?

A test that always passes proves nothing. So `tools/mutate.py` breaks the code in one small way at a time, and looks whether a test notices. Each way to break it is a
**mutant**, written by hand in `tools/mutants.py`: a name, a file, what goes wrong, and which text to put in place of which. It is *caught* when a test fails, and that is
what we want. When it *survives*, nobody would notice if somebody made that mistake tomorrow.

    tools/mutate.py --only E01,S03           # some of them
    tools/mutate.py --changed origin/main    # those near to what you have changed
    tools/mutate.py --check                  # only whether each still finds its place in the code
    tools/mutate.py                          # all of them, which takes an hour or more

It works on copies in a temporary directory, so you can go on in your checkout. It wants the whole machine, so take turns as `AGENTS.md` says.

## What gets a mutant

Something that [THREATS.md](THREATS.md) promises: that somebody cannot get in, read, decide or send what they should not, or stop or fill up a machine of others. There a
gap in the tests is dangerous, and nobody sees it by using Vein. If you cannot name the row of THREATS.md, it gets none. A path that is slow, a message that comes late or a timer that is
forgotten has its own tests, and people notice.

To add one:

1. Write the test first, and see it fail on `main`.
2. Add a `mutant(…)` beside those of the same kind, with the next free number. Take out the check that the fix has added, and nothing else. Its text has to occur exactly once in the file.
3. Run it with `--only`, which names the test that caught it. It has to be yours.

If no test can see a mutant, because a second check does the same, leave it out. Look whether both checks are needed.

## When they run

- **`tools/test.sh` looks whether each still finds its place.** When you change a line that a mutant is about, change the mutant too. If the line is gone for good, so is the mutant.
- **CI tries those near to a change**, at most eight for each pull request: first the ones that are new or changed themselves, then those within 40 lines of a change, then the others of a file whose
  tests have changed or are gone. If there are more, it names those that it did not try. When none is near, the job is left out. Tests that are for no single file, such as `core/sim/attack_tests.blood`, call for none.
- **All of them** run only when somebody starts them.

The tests nearest to the changed file run first, and all others only for a mutant that these miss. So one that survives has survived all tests of its directory. A mutant can also make a test
hang, and a busy machine can look just like that. So one that only ran out of time gets another run, alone, and that one counts.

## What they have found

The first run, in December 2026, had 79 mutants, and 41 of them survived. The parts with tests of their own were fine, but the engine was only tested through the simulator with honest nodes, and
missed 32 of 35. That is why `core/engine_tests.blood` plays a hostile or unlucky peer. The new tests then found four faults in the engine, such as two peers that greeted each
other without end, and a pair that never renewed its keys.

By January 2027 there were 964, and nobody had run them all since. Four of those that guard a promise survived then. Three no longer broke anything, since the code had got a second check. The
fourth showed a real gap: the test for the order of the certificates in a config had gone with an older format. That is why CI runs them now.

Moving them along with the code was more work than most were worth. So those that guard no promise went, and so did the table with the result of each. Git has them:
`git log -- tools/mutants.py`.
