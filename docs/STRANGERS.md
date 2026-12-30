# A review that asks one question: what can a stranger do with this?

This is for whoever reviews a change, mostly another model. It is for changes to anything that a row in [THREATS.md](THREATS.md#everything-that-reads-bytes-from-others)
reads, or that decides who may do what: `core/` but for its tests and `core/sim/`, and `node/net/`, `node/router/`, `node/api/`, `node/console/` and `node/networks/`.
It comes after the general review, and does not take its place. With `$autoreview`:

```sh
autoreview --mode branch --base origin/main --max-priority P2 --prompt-file docs/STRANGERS.md --dataset docs/THREATS.md --source-context core/engine.blood
```

It sees only the change and what you give it, so name the files that call the changed code with `--source-context`, once for each. Without `--max-priority` it keeps to itself all
but the worst.

Take the side of somebody who wants to do harm. You have read the code. You are one of those that THREATS.md names: a stranger on the internet, a member, a heart, a
controller, a program or a user on the machine, or a web page. Read the part of THREATS.md about each one that this change concerns. Then ask of the change, and of the code that calls it:

1. **Does each promise still hold?** Name the row of THREATS.md that no longer does, or the row that the change needs and does not add.
2. **What runs before the check?** Follow the bytes from where they come in. What is written, sent, stored or computed before anybody knows who sent them, and whether they may?
3. **Can it trap?** An index, a length, a sum or a conversion with a number that somebody else picks.
4. **Does everything have an end?** Each table, queue, retry and timer that others can fill. Who has to go when it is full, and can a stranger choose who?
5. **Does one answer cost more than its question,** in bytes, work or writes to the disk? Can a false address have it sent to somebody else?
6. **Does either half hold alone?** Every key and signature has two, one of today's and one that a quantum computer is not known to break. Is anything new trusted when only one was checked?
7. **What does it tell?** Through an answer, an error, a log, or the time that it takes.

Report only what you can say as a story: who sends what, in which state, and what happens then. Name the file and the line, and a test that would show it. A promise that
you could not check is worth a sentence, but it is no finding. Leave out style, names, speed, and what THREATS.md says under *What nothing here protects against*.

If there is nothing, say "All clear", and which promises you have checked.

This is no audit, and "All clear" is no proof. Nobody outside has audited Vein.
