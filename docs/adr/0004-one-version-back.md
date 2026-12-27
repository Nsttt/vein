# From 1.0 on, each version understands the one before it

Before 1.0.0 no version has to get along with an older one. Formats change outright, and no code stays for what is gone. From 1.0.0 on, 1.2 talks to 1.1, and may leave 1.0
behind.

Somebody may have a server that they reach only through Vein. They update their laptop first, and then the server, over Vein. If the two did not understand each other in
between, they would have locked themselves out. One version back is enough for that. So code for an older version stays for one version, and then it goes.

`tools/mixed.sh` runs the last release and the new one on one network. Until 1.0.0 it may say that there was nothing to test. After that it may not.

## Considered options

- **No promise.** The least work, and an update that changes the protocol cuts such a server off.
- **All versions since 1.0.0.** Every feature would need a way around it for whoever does not have it, for ever, and only tests would run most of that.
