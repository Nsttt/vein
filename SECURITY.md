# Security

[docs/THREATS.md](docs/THREATS.md) says what Vein is meant to withstand, with the test that shows it, and what not. Nobody outside has audited
Vein yet, nor the cryptography of Blood, the language that it is written in. Weigh that before you trust it with something that matters.

## Report a hole

Please do it in private: on GitHub open **Security**, then **Report a vulnerability**. Only the maintainers see that. Do not open an issue
or a pull request for it.

Say which version and system, what somebody can do with it, and how to see it happen. A failing test is welcome, and
so is a guess. If you want your name in the notes of the release that mends it, say so.

You should hear back within a week. There is no bounty. When it is mended, a release says what was wrong and who found it.

## Which versions get mended

The newest release only. `vein newer` says whether there is a newer one than yours, and `sudo vein newer on` has the app in the tray ask once a day.
It is off until then, and nothing installs itself. Or watch the releases of the repository.
