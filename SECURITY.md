# Security

Vein is an experiment. Nobody outside has audited it, nor the cryptography of the language it is written in. Do not trust it with
anything that matters. [docs/THREATS.md](docs/THREATS.md) says what it is meant to withstand, and what not.

## Report a hole

Please do it in private: on GitHub open **Security**, then **Report a vulnerability**. Only the maintainers see that. Do not open an issue
or a pull request for it.

Say which version and system, what somebody can do with it, and how to see it happen. A failing test is welcome, and
so is a guess. If you want your name in the notes of the release that mends it, say so.

You should hear back within a week. There is no bounty. When it is mended, a release says what was wrong and who found it.

## Which versions get mended

The newest release only. `vein newer` says whether there is a newer one than yours, and `sudo vein newer on` has the app in the tray ask once a day.
It is off until then, and nothing installs itself. Or watch the releases of the repository.
