# How Vein is tested

Expected values come from outside the code: from RFCs, from separate Python programs in `lab/vectors/`, or from slow and simple models of the same
thing. GitHub runs nearly all of this for every pull request, and `.github/workflows/build.yml` has the list.

A job is left out there when it has passed before with the very files that it reads. `tools/ci/unchanged.py` has a list for each job of what it does not read, and the job
deletes those files first, so a wrong list fails and hides nothing. After a week everything runs again, and for a release always.

## Before a merge

`main` takes only pull requests with two green checks. The settings of the repository ask for them by name, so whoever renames one changes it there too.

- **all checks** is the last job of `.github/workflows/ci.yml`. It passes when everything that the change needs has passed. `tools/ci/needed.py` says what that is: all
  that is built and tested, the site, both, or neither. It reads the lists of files in `main.yml` and `site.yml`. The [mutants](MUTATIONS.md) run when one is near to the change. Whoever changes a workflow or
  something in `tools/ci/` needs everything. But the checks come with the pull request, so one that changes them can also weaken them: read those.
  A pull request for another branch does not get this check. Once it is moved to `main`, close and reopen it, or push, and it runs.
- **description** looks for the parts that `AGENTS.md` asks for, with `tools/ci/description.py`. It runs again when somebody changes the text, and nothing else does.

A pull request need not have the newest `main` in it. What was merged at the same time is tested together on `main`, by `main.yml`.

## The protocol

- **Unit tests.** `tools/test.sh` runs them, for the protocol and the program. On your own machine it leaves out those of `core/` when they passed there in the last week
  with exactly the same files, and says so. `tools/test.sh --all` runs them all the same, as CI always does. Use it when a test fails now and then.
  Before the tests it runs `blood lint`, where a warning is a failure. Two rules are off in `blood-lint.json`, since they warned of code that is meant so: `silent_catch`, mostly of what refuses
  something without a word, and `conditional_assert`, mostly of tests that call `fail_msg` in an `if`.
- **A made-up internet.** `core/sim/sim.blood` has latency and six kinds of routers. It is deterministic, so a failure can be repeated. Tests join
  nodes across every pair of routers, and throw random and damaged packets at them.
- **The kernel's WireGuard.** `lab/cases/wireguard.sh` lets it talk to our sessions, in both directions.
- **SLH-DSA.** `lab/cases/slhdsa.sh` compares ours with that of OpenSSL, signature for signature.
- **ML-KEM.** `lab/cases/mlkem.sh` compares ours with that of OpenSSL, and follows its secrets through the compiled program with valgrind.
- **Random input.** `tools/fuzz.sh` throws it at everything that reads bytes from others, with new seeds each time. It runs for an hour in all before each
  release. [THREATS.md](THREATS.md#everything-that-reads-bytes-from-others) has the list.
- **Broken on purpose.** `tools/mutate.py` breaks one promise of [THREATS.md](THREATS.md) at a time, and checks that a test notices. CI does that for what is near to a change:
  [MUTATIONS.md](MUTATIONS.md).

## The program in small internets

The labs in `lab/cases/` build small internets from Linux network namespaces and run the real program in them. `lab/all.sh` runs more than forty of them
side by side.

| what | labs |
|---|---|
| Two machines behind two routers, and routers that cannot be opened, with what the controller hears about each pair | `basic.sh`, `symmetric.sh` |
| A whole LAN brought in, with DHCP, and two LANs with frames of full size | `bridge.sh`, `long.sh` |
| What a container and a bridge have on Vein's interface, while the node restarts, crashes and leaves | `stays.sh` |
| Multicast that only some listen to, a game with a LAN list, mDNS, SSDP and a printer | `groups.sh`, `discover.sh` |
| Captured traffic, searched for what should not be there, and what a heart logs and keeps | `secrecy.sh`, `quiet.sh` |
| Traffic that was recorded, read by somebody for whom X25519 hides nothing any more, and a thief with the two keys of a member that a quantum computer gives | `quantum.sh` |
| A dishonest member, a flooded heart, and 2000 joins from one machine | `hostile.sh`, `tolls.sh`, `crowd.sh` |
| Every command and its errors, nodes killed in the middle of changes, a full disk | `cli.sh` |
| A machine and a copy of it, a controller that is stolen, one that breaks and goes on from an encrypted backup, and pre-approved invites | `twins.sh`, `handover.sh`, `spare.sh`, `tickets.sh` |
| A member whose expiry date comes, also while the controller is off | `ends.sh` |
| A network that hides its members: what is on a laptop's disk, who hears of a stolen one, and who can take over | `hidden.sh` |
| UDP blocked and allowed again | `tcp.sh` |
| Routers that map ports, keep them open forever, or lie | `map.sh` |
| IPv4, IPv6 or both, a LAN without IPv4, and one of the two dying | `dual.sh`, `lan6.sh`, `both.sh` |
| A network with the range of a LAN, two homes with the same range, and a move to another range | `range.sh`, `homes.sh`, `subnet.sh` |
| Names without a name server, and network cards of machines that are off | `names.sh`, `wake.sh` |
| Two ways to the internet, one of which dies | `uplinks.sh` |
| A way that takes only short packets and does not say so, behind two routers | `narrow.sh` |
| A heart of one's own, only the common ones, none left, one that moves, and one with several addresses | `own.sh`, `fresh.sh`, `alone.sh`, `moved.sh`, `addresses.sh` |
| 10,000 idle machines, and [what they cost their heart](https://vein.nstlopez.com/docs/hearts/run-a-heart/#what-idle-machines-cost) | `many.sh`, in `lab/speed/` |
| A network of 10,000 machines that are hidden from each other, and [what a change costs there](SPEED.md#thousands-of-members) | `large.sh`, in `lab/speed/` |

To run them, build with `lab/build.sh`, then run a script as root. They need iptables, iperf3, arping and python3 as well. On a Mac,
`lab/docker.sh` does all of that in a container, and takes the names of labs, such as `lab/docker.sh basic`. Runs from several
checkouts take turns, since their labs would slow each other down until some of them fail: the later one says that it waits.

## The page, the apps and the packages

- **The page.** `web/console/test/page_test.mjs` clicks through it in a headless browser, with a real console, the node it controls and another one that
  joins. It needs Node.js 22 and Chromium, and tests the page that is in `node/console/page_files.blood`. After a change to the page, run
  `tools/page.sh` first. That needs pnpm, too.
- **The pages at random.** `web/bombadil/` has [Bombadil](https://antithesishq.github.io/bombadil/) use the console, the page in `web/example/` and the demo as somebody would who tries
  everything: `pnpm install && pnpm explore` there takes a minute, and `SECONDS=600 pnpm explore` looks for longer. The console gets an admin, one on a phone, a network admin and a viewer, each with a mock console of their own that goes away,
  gets slow, ends sessions and has somebody else change things. `console.ts`, `example.ts`, `demo.ts` and `kit.ts` say what has to hold all the time: no errors, labels and
  names for screen readers, nothing wider than the screen, names of machines stay text, what somebody has just typed stays, and every form gets its answer. The mock says when the page asks for
  something that it has to know better than to ask. `.github/workflows/bombadil.yml` runs it once a day, for five minutes each, and no pull request waits for it; what it finds stays there for two weeks, as an artifact of the run. Each run is new, so one that passes proves little, and one that fails has found something: it prints the last steps, and keeps the
  trace in `out/bombadil/` for `bombadil browser inspect`. What it finds becomes a test in `page_console.mjs`.
- **The console.** `tools/console_test.mjs` treats it as browsers and attackers would: logins, other sites, slow and idle connections, paths that
  lead out of a directory. Build `out/vein` first. It needs Node.js 22 and takes half a minute.
- **The apps.** `app/macos/test.sh`, `app/windows/test.sh` and `app/linux/test.sh` use them as a person does. The first one runs on a Mac, the
  second in Wine, and the third on Debian, Ubuntu and Fedora in containers. `tools/user_test.mjs` joins, changes and leaves networks with the token
  of a user, and takes that away again.
- **The app for Android.** `app/android/test/library.sh` loads the library of the app on a computer and plays the app: two whole nodes, with packets that go into
  one and have to come out of the other, two networks at once, names, and a phone that moves. It needs no root, and runs in CI on Linux. `pnpm check` and `pnpm test` in
  `app/phone/` look at the types of the screens, and at how they read what the node says. There the app is built too, but not started: what it does on Android itself is tested by hand, on an emulator with Android 16. `library.py LIBRARY serve VEIN HOST PORT` is
  the other end for that.
- **The app for iOS.** `app/phone/ios/test.sh` uses it in the simulator as a person does, with a heart on the same Mac: it joins, turns the network off and on, and leaves.
  CI does that too, and builds the VPN, which the simulator cannot run. So nothing has tested the VPN.
- **Names on a Mac.** `tools/ci/names-mac.sh` runs in CI. It has macOS itself look up members by name, renames one, puts one out, and looks whether
  other names still go where they went.
- **Broadcasts on a Mac.** `tools/ci/broadcast-mac.sh` runs in CI. A program that asks everybody at the interface of a network reaches the network, and
  one that names no interface does not.
- **The container.** `packaging/container/test.sh` builds the image, logs in, joins a second container to a network, looks at log and health in
  each state, restarts everything, and looks at what the console may do. It also gives one container the network of the host, with the YAML of the
  guide for TrueNAS, and looks at what is on the host then, and afterwards. Nobody has tried that on a TrueNAS yet.
- **The packages.** `packaging/linux/test.sh` installs, upgrades, kills, reboots and purges those for Linux in a container that runs systemd, and
  looks for what is left behind. It also imitates a UniFi gateway and a firmware update there. The rest was tried by hand on a real one, but no real update yet. `packaging/linux/app/test.sh` does so for the app, and `packaging/windows/test.ps1` for Windows, on a machine that
  you can throw away. `packaging/windows/msi_test.ps1` does so for the `.msi`, as Windows runs it, but nobody clicks there.
- **The scripts that install Vein.** `packaging/get/test.sh` pipes `install.sh` from a web server into a shell, on a Debian, on what looks like another Linux and like a UniFi
  gateway, and has it refuse releases that somebody changed. `test-mac.sh` and `test.ps1` beside it do the same in CI, on a Mac and on Windows.
- **The apt repository.** `packaging/linux/apt_test.sh` makes one, installs Vein from it, updates it, and has apt refuse repositories and packages that
  somebody changed.
- **Releases.** `tools/release_list_test.sh` makes the list of one that is made up, and has it refuse one with a package too few or too many. `tools/newer_test.mjs` has a node hear of a
  newer version from a server of its own, which looks at every byte of the question and gives false and endless answers. `tools/repeat.sh` builds
  the packages twice, in two places and at two times, and says whether they are the same.
- **Updates.** `tools/mixed.sh` runs the last release and the new version on one network, and updates one machine after the other. Until there is a
  release it needs two commits: `tools/mixed.sh OLD NEW`. Before 1.0.0 a version may leave the last release behind on purpose, and then it says that it has tested nothing.

## Speed

`tools/compare.sh OLD NEW` measures two versions in turns, directly, through a heart and over TCP, and says which differences are more than
chance. It runs before each release. [SPEED.md](SPEED.md) has how fast Vein is, and where the time goes.

## By hand

Linux, macOS and Windows machines on separate networks were joined from the packages. What went wrong became tests, and a sixth kind of router in
the simulator. On a Windows PC, broadcasts, multicasts, and Windows' own search by mDNS and SSDP found another member.
On a Mac, in a virtual machine, Bonjour found a printer that a Linux member announced, and the Linux member found what the Mac shares. Broadcasts,
multicasts and names worked there as well.

These have been tested with software in their place, and not yet by hand: the app in the tray on a Windows desktop, a printer behind a bridge, a game
between two homes, and waking a machine that sleeps.

Nobody has seen these work: Vein on a real TrueNAS ([#170](https://github.com/Nsttt/vein/issues/170)), where only its settings were tried on other Linux systems, a bridge
on Windows or macOS, and the icon in the tray of Cinnamon, Budgie and COSMIC. The public docs leave out what is not tested, so when one of these works, say it there.

All of these tests are by the authors of Vein, and none of them is an audit. [THREATS.md](THREATS.md) says what Vein is meant to withstand, and
[SECURITY.md](../SECURITY.md) where to report a hole.
