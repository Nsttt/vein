# Software from others

## Blood's package tls 0.1.0

- What: TLS for the console, when it does HTTPS of its own. It is part of the program on every system.
- From: <https://github.com/anomalyco/blood>, tag `v0.0.19`, directory `pkg/tls`. `package.lock` has the commit and the hash.
- License: MIT. So is that of Blood's standard library, which is in the program too:

```
MIT License

Copyright (c) 2026 Anomaly

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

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
