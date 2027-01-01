# Software from others

Vein itself is under the MIT license, see [LICENSE](LICENSE). The parts below are not ours and keep their own.

## Blood's package tls 0.1.0

- What: TLS for the console, when it does HTTPS of its own. It is part of the program on every system.
- From: <https://github.com/anomalyco/blood>, tag `v0.0.30`, directory `pkg/tls`. `package.lock` has the commit and the hash.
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

## Packages in the page of the console

- What: React and what belongs to it (`react`, `react-dom`, `scheduler`, `use-sync-external-store`), TanStack Start, Router and Store
  (`@tanstack/*`), and Seroval (`seroval`, `seroval-plugins`). `web/console/pnpm-lock.yaml` has the versions and hashes.
- From: <https://github.com/facebook/react>, <https://github.com/TanStack/router>, <https://github.com/TanStack/store> and
  <https://github.com/lxsmnsyc/seroval>.
- License: MIT, with the same words as [above](#bloods-package-tls-010). Copyright (c) Meta Platforms, Inc. and affiliates. Copyright (c)
  2021-present Tanner Linsley. Copyright (c) 2025 Alexis Munsayac.
- How they are used: `tools/page.sh` builds them into the script of the page, which is part of the program. Nothing is loaded from elsewhere.

## Marks of AI agents on the home page of the site

- What: the marks of OpenAI, Claude, Pi, OpenCode and Antigravity, in `web/site/src/assets/agents/`. They say which agents the prompts are for. None of their owners has to do with Vein,
  and the marks stay theirs.
- From: <https://pi.dev/logo.svg> and <https://opencode.ai/favicon.svg> without the room around them. The others are from <https://github.com/lobehub/lobe-icons>,
  package `@lobehub/icons-static-svg` 1.107.0, without their titles and sizes.
- License of those: MIT, with the same words as [above](#bloods-package-tls-010). Copyright (c) 2023 LobeHub.

## Fonts of the page

- What: Libre Franklin in `web/console/page/text.woff2` and Atkinson Hyperlegible Mono in `web/console/page/code.woff2`, cut down to Latin letters
  and signs, and to the weights 400 to 700. The word Vein in `web/console/page/mark.svg` is drawn after Libre Franklin.
- From: <https://github.com/googlefonts/Libre-Franklin> and <https://github.com/googlefonts/atkinson-hyperlegible-next-mono>.
- License: SIL Open Font License 1.1, <https://openfontlicense.org/>. Copyright 2020 The Libre Franklin Project Authors. Copyright
  2020-2024 The Atkinson Hyperlegible Mono Project Authors.
- How they are used: they are part of the program, which sends them to the browser. Nothing is loaded from elsewhere.

## Fonts of the demo

- What: OpenMono (regular and condensed) in `web/demo/*.woff2`, cut down to Latin letters and signs.
- From: <https://github.com/anomalyco/openmono>.
- License: SIL Open Font License 1.1, <https://openfontlicense.org/>. Copyright 2015-2026, Renzhi Li (aka. Belleve Invis), Copyright
  2025, Ahmed Hatem, Copyright 2026, Anomaly.
- How they are used: `web/demo/build.sh` puts them into `web/demo/index.html`.

## The license of the fonts

It covers the fonts of the page and those of the demo, with the copyright notices above.

```
-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
