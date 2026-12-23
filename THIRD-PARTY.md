# Software from others

## tap-windows6 9.27.0 (Windows package only)

- What: the TAP network driver of the OpenVPN project. `OemVista.inf`, `tap0901.sys` and `tap0901.cat`, signed by Microsoft.
- From: <https://github.com/OpenVPN/tap-windows6/releases/tag/9.27.0>, file `dist.win10.zip`.
- License: GNU General Public License, version 2. Copyright (C) 2002-2014 OpenVPN Technologies, Inc.
- How it is used: `packaging/windows/build.sh` puts it in the package as it was released, together with its license and its
  source. `install.ps1` adds it to Windows. Vein opens the device it makes and is not linked with it.

## Fonts of the control page

- What: OpenMono (regular, bold and condensed) in `node/page/*.woff2`, cut down to Latin letters and signs. The word VEIN in
  `node/page/mark.svg` is drawn after Anton.
- From: <https://github.com/anomalyco/openmono> and <https://github.com/googlefonts/AntonFont>.
- License: SIL Open Font License 1.1, <https://openfontlicense.org/>. OpenMono: Copyright 2015-2026, Renzhi Li (aka. Belleve
  Invis), Copyright 2025, Ahmed Hatem, Copyright 2026, Anomaly. Anton: Copyright 2020 The Anton Project Authors.
- How they are used: they are part of the program, which sends them to the browser. Nothing is loaded from elsewhere.
