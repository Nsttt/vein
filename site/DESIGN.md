---
name: Vein site
description: A corrosion cast in the dark. One red vascular tree on near-black, stamps of ink, and regions drenched in red.
colors:
  blood: "#c41b34"
  blood-deep: "#a0142a"
  lit: "#f4495f"
  stamp: "#e5304a"
  gloss: "#ffb9c0"
  on-blood: "#ffffff"
  on-blood-soft: "#ffe1e4"
  clot: "#3b0e18"
  code-value: "#ff97a3"
  code-comment: "#a99c9f"
  specimen: "#0b0a0a"
  sheet: "#181415"
  shade: "#2b2324"
  line: "#362c2e"
  pale: "#54474a"
  ink: "#f4f0f0"
  soft: "#b8acae"
typography:
  display:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "min(clamp(3.25rem, 8.05vw, 7.25rem), 15.5svh)"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 1.2rem + 4.2vw, 4.75rem)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.038em"
  headline-rail:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "clamp(2.125rem, 1.6rem + 1.5vw, 3rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.038em"
  headline-docs:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 1.6rem + 3.2vw, 4.25rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.04em"
  title:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  lead:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "clamp(1.1875rem, 1.05rem + 0.5vw, 1.4375rem)"
    fontWeight: 400
    lineHeight: 1.45
  body:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  button:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 800
    letterSpacing: "-0.01em"
  button-quiet:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    letterSpacing: "-0.01em"
  label:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
  code:
    fontFamily: "Atkinson Hyperlegible Mono Variable, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.96875rem"
    fontWeight: 500
    lineHeight: 1.65
rounded:
  stamp: "2px"
  inline-code: "0.3rem"
  round: "0.75rem"
  exhibit: "1.5rem"
  pill: "99px"
spacing:
  gutter: "clamp(1.125rem, 4vw, 3.5rem)"
  gap: "clamp(4.5rem, 9vw, 8rem)"
  part-column: "clamp(2.5rem, 6vw, 6rem)"
  exhibit-gap: "clamp(2.5rem, 5vw, 4.5rem)"
  rail-gap: "1.125rem"
components:
  pill:
    backgroundColor: "{colors.blood}"
    textColor: "{colors.on-blood}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0.625rem 1.75rem"
    height: "3.25rem"
  pill-hover:
    backgroundColor: "{colors.blood-deep}"
    textColor: "{colors.on-blood}"
  pill-quiet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.button-quiet}"
    rounded: "{rounded.pill}"
    padding: "0.375rem 1.25rem"
    height: "2.75rem"
  pill-quiet-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.specimen}"
  pill-quiet-on-red:
    backgroundColor: "{colors.specimen}"
    textColor: "{colors.on-blood}"
    rounded: "{rounded.pill}"
  pill-quiet-on-red-hover:
    backgroundColor: "{colors.on-blood}"
    textColor: "{colors.specimen}"
  stamp:
    backgroundColor: "{colors.stamp}"
    textColor: "{colors.specimen}"
    rounded: "{rounded.stamp}"
    padding: "0 0.22em"
  region-drenched:
    backgroundColor: "{colors.blood}"
    textColor: "{colors.on-blood}"
  exhibit:
    backgroundColor: "{colors.specimen}"
    rounded: "{rounded.exhibit}"
    padding: "clamp(1.5rem, 3vw, 2.25rem)"
  command:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.code}"
    rounded: "{rounded.round}"
    padding: "0.9375rem 1.125rem"
  copy:
    backgroundColor: "{colors.shade}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 0.875rem"
    height: "2.375rem"
  copy-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.specimen}"
  copy-done:
    backgroundColor: "{colors.blood}"
    textColor: "{colors.on-blood}"
  nav-link:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    padding: "0.625rem 0"
  docs-page-link:
    textColor: "{colors.soft}"
    padding: "0.3125rem 0 0.3125rem 2.25rem"
  docs-page-link-current:
    textColor: "{colors.lit}"
---

# Design System: Vein site

## Overview

**Creative North Star: "The Cast"**

A corrosion cast is what stays when the body is taken away and only the vessels are left. The site is one, seen in the dark. A
glossy red tree grows out of the ground of the page and around its words. It carries packets that the real engine sends.

The look is blood and veins. It is a sibling of blood-lang.org, the site of the language that Vein is written in. From there come
the near-black ground, the stamps of ink, the halftone, and a heading in a rail beside something that works. Its monospace prose,
its capitals and its small grey text stay behind. The owner found those hard to read.

This file covers `site/` only: the home page, `/get/`, `/security/`, the docs and the page for a wrong address. The console in
`node/page/` has a look of its own, a white lab report. The `DESIGN.md` at the root of the repo describes that one.

**Key Characteristics:**

- Near-black and blood red. A region is black, or it is drenched in red from edge to edge.
- One look, and it is dark. There is no light scheme.
- Very large, heavy headlines in sentence case, and plain text that is easy to read.
- Key words in red stamps with uneven edges and dark letters.
- A tree of vessels that shows what really happens, and drains to bone when it stops.
- Pill buttons, and hairlines instead of cards.

## Colors

One hue, in a few strengths, on a black that is slightly warm. The greys lean to red too, so nothing looks blue beside the blood.

### Primary

- **Blood** (`blood`): red to fill with. Drenched regions, the main button, selected text, the scrollbar and the resin of the
  tree. White text goes on it.
- **Deep Blood** (`blood-deep`): the main button under the pointer.
- **Lit Red** (`lit`): red to read and draw with, on black. Underlines of links, numbers of steps, the Vein side of a comparison,
  the open page in the docs, and links under the pointer.
- **Stamp Red** (`stamp`): the ground of a stamp under dark letters. Also the logo on black, the line under the open tab, and the
  full vessel in the docs.
- **Gloss** (`gloss`): the light on the resin, a pulse in a vessel, and the logo under the pointer.
- **Clot** (`clot`): the dark red strip above a page of the docs, for news about the version.

### Neutral

- **Specimen Black** (`specimen`): the ground of every page, letters on a stamp, and a black exhibit on red.
- **Sheet** (`sheet`): commands, code blocks, quiet buttons, and the inside of the drawn machines.
- **Shade** (`shade`): one step up from Sheet. The copy button and code inside a sentence.
- **Hairline** (`line`): 1px lines between rows.
- **Pale Vessel** (`pale`): the empty vessels in the list of docs pages.
- **Ink** (`ink`): headlines, text, the outlines of the drawn machines, and the focus ring.
- **Soft Ink** (`soft`): text in a rail, notes, column heads, and pages of the docs that are not open.
- **White** (`on-blood`) and **Soft White** (`on-blood-soft`): text on red, and quieter text on red.

### Code

Code in the docs has three voices: Ink for what is plain, a light red (`code-value`) for strings and values, and a warm grey
(`code-comment`) for comments. Punctuation is Soft Ink.

### Named Rules

**The Three Reds Rule.** Fill with `blood`, read and draw with `lit`, stamp with `stamp`. Blood has a contrast of 3.4 to 1 on the
black ground, which is too little for text. Lit has 5.6 to 1.

**The Drenched Rule.** A region is black or fully red. There is no tint, no gradient and no red panel in between.

**The Bone Rule.** Grey vessels mean that no blood runs there. A vessel is grey only when it is stopped, cut off or not taken.

## Typography

**Display and Body Font:** Schibsted Grotesk, variable (with system-ui, sans-serif)
**Label/Mono Font:** Atkinson Hyperlegible Mono, variable (with ui-monospace, Menlo, Consolas, monospace)

**Character:** Schibsted Grotesk is a news face. At 800 and very large it is blunt and warm, and at 400 it reads without effort.
Atkinson Hyperlegible Mono keeps letters and digits apart that look alike. Both come with the site.

### Hierarchy

- **Display** (800, up to 7.25rem, 0.92): the first line of the home page. It also gives way to the height of the window. The
  other pages have their own sizes in the same voice. "Get Vein" goes up to 9.5rem. A headline with a stamp in it has more
  room between its lines (1.08 to 1.16), so that the stamp does not cover the next line.
- **Headline** (800, up to 4.75rem, 0.98): the title of a part that stands free.
- **Headline in a rail** (800, up to 3rem, 1): the title of a part that has something beside it.
- **Headline in the docs** (800, up to 4.25rem, 1): the title of a page. Below it are 2rem, 1.5rem and 1.1875rem.
- **Title** (800, 1.5rem, 1.2): a step, a system, or a part of an exhibit.
- **Lead** (400, up to 1.4375rem, 1.45): the first sentence or two, at most 36em wide.
- **Body** (400, 1.0625rem, 1.6): everything else. In the docs the lines are 1.65 apart, and a page is at most 46rem wide.
- **Label** (600, 1.0625rem): links in the head, in the foot and in rows of links.
- **Code** (500, 0.96875rem, 1.65): commands. Code in a sentence is a little smaller than the text around it.

### Named Rules

**The Machine Letters Rule.** The code face is for commands, addresses, file names and the bytes of a packet. A sentence is never
set in it. The packet on the home page may be large, up to 1.75rem, because it is the exhibit.

**The Fifteen Pixel Rule.** No text is smaller than 15 pixels (0.9375rem). Soft Ink has a contrast of 8 to 1 or more on black and
on Sheet.

**The Sentence Case Rule.** Headlines, buttons, tabs and column heads start with one capital and go on in small letters.

## Layout

The page has no frame around its middle. Text and exhibits go from gutter to gutter, and the gutter is 1.125rem to 3.5rem by the
width of the window. Parts have 4.5rem to 8rem of room above and below.

**A part** is a rail and an exhibit. The rail is at most 20rem wide. It has the headline and a short text, and it stays in place
while the exhibit scrolls. Beside it stands something that works: a packet, a command to copy, a comparison with tabs. At 62rem and
below, the rail goes above the exhibit and no longer stays in place.

Some parts break this on purpose. The one with the large stamp has its headline at the left and its text at the lower right. The
screenshot of the console runs off the right edge of the window. On a phone it gets its margin back.

**The first view** is as high as the window, between 46rem and 64rem. Words are at the top left, the tree grows from the bottom
right of the middle, and the machines stand at the edges. Below 62rem the words come first and the tree has 40rem below them.

**The docs** have the list of pages at the left (18rem and the gutter), the text in the middle, and the parts of the page at the
right. They have no lines between these columns. The head is the same as on the other pages, with the search in it.

The head is 5.5rem high, and 4.5rem on a phone.

## Elevation & Depth

Surfaces are flat. Depth comes from the tones Specimen, Sheet and Shade, and from red against black.

Only the tree has a body. It is lit from the top left, has a line of gloss along each vessel, and drops a faint red shade on the
ground, 5px to the right and 7px down. Nothing else in the page copies this light.

### Shadow Vocabulary

- **Quiet outline** (`box-shadow: inset 0 0 0 2px var(--ink)`): the edge of a quiet button.
- **Warm lift** (`box-shadow: 0 .75rem 1.5rem -.5rem rgb(196 27 52 / .55)`): below the main button under the pointer. It goes away
  when the button is pressed.

### Named Rules

**The Flat Rule.** Nothing has a shadow at rest. The main button is the only thing that gets one, under the pointer.

## Shapes

There are two families. What people press is a pill (99px). What holds something for a machine has a round corner of 0.75rem. The
black exhibit on red is rounder (1.5rem), and code in a sentence less so (0.3rem).

What was put on by hand has an uneven edge. That is a stamp, the line under the open tab, and the top of a red region. The edges
come from SVG filters with noise, so they are drawn and not pictures. A second stamp in the same line uses other noise.

Vessels branch and bend, with round ends. The logo is made of the same strokes. The drawn machines are simple outlines in Ink with
round joints, filled with Sheet.

Rows are kept apart by a hairline (1px). Links between docs pages have a heavier line of Ink above them (2px).

## Components

### The tree

The mark of the system. It is drawn with WebGL, in `site/src/scripts/grow.ts` and `site/src/scripts/resin.ts`.

- **Growth:** a trunk comes first, then an artery to each machine, then capillaries in three generations. A vessel is as thick as
  its branches need. No vessel enters a place where words stand, with 16px to spare.
- **Print:** the resin has a halftone screen of 3.5px, turned by 45 degrees. It stands still on the page. Vessels that are too
  thin for it are plain.
- **Root:** the trunk comes out of the red region below and has its colour there.
- **Load:** it grows once, in 2.6 seconds, fast at first and slow at the end.
- **A pulse:** a vessel swells and gets lighter where the engine sends a packet.
- **A direct path:** when two machines find one, a vessel of its own grows between them.
- **Stopped:** the tree drains to bone, and direct vessels stay red.
- **Cut:** on the page for a wrong address, it is red below the cut and bone above it.
- **Control:** Pause stops it, and it rests when nobody sees it. A line of text says what happens. For people who asked for less
  motion it is there at once, without pulses. Without WebGL 2 the page is complete without it.

### Stamps

- **Style:** dark letters at 800 on Stamp Red, with uneven edges, on one line.
- **Use:** one word that matters, in a headline or a lead. The home page has two in its first sentence, and one in a headline
  further down.

### Buttons

- **Main:** a pill, white on Blood, 800, at least 3.25rem high. In the head of the page it is 2.75rem high. Under the pointer it
  gets darker and lifts. The colour changes in 0.2s.
- **Quiet:** a pill on Sheet with an outline of 2px in Ink, 700, at least 2.75rem high. Under the pointer it turns round to dark
  letters on Ink. It is for controls, and for downloads.
- **On red:** a quiet button is black without an outline, and turns white under the pointer.
- **Not ready:** 55% strong.
- **Focus:** a ring of 3px in Ink, 3px away. On red it is white. In the search of the docs it is Lit Red.

### Links

Links have the colour of the text and an underline in Lit Red, a tenth of the letter size thick. Under the pointer the words turn
Lit Red too. On red the underline is white, and the words turn Soft White.

### Navigation

- **Head:** the logo at the left, three places and the "Get Vein" pill at the right. The open place has the red underline.
- **Phone:** the logo, Docs and the pill stay. In the docs, a menu takes the place of the links.
- **Foot:** a drenched region with a sentence, links, and the logo in white. It fills the width and is cut off at the bottom.

### The vessel of the docs

The list of pages is a vessel with a branch to each page. Empty ones are thin (2px, Pale Vessel). Blood runs from the top of the
group to the open page, in Stamp Red and 5px thick. The name of that page is Lit Red and 800.

### Commands

- **Style:** a block of Sheet with the command in the code face, without a frame, a title bar or dots.
- **Copy:** a small pill of Shade at the right that says "Copy". Then it is Blood and says "Copied" for 1.8 seconds. On a phone it
  goes below the command. In the docs it is a round button with an icon.
- **Long lines:** a command wraps, so that none of it hides. Drawings and tables made of letters scroll.

### Tabs

Words at 700 and 1.25rem, Soft Ink. The open one is Ink, with an uneven line of Stamp Red below it, 4px high. The arrow keys, Home
and End move between them.

### Tables and lists

Rows have a hairline above them, and no stripes or frame. Column heads are Soft Ink at 600. In a comparison the Vein side is Lit
Red and 700. Steps have large numbers in Lit Red, because their order matters.

### The exhibit on red

The black block with round corners stands in a red region and shows what the receiver gets. What cannot be read stands on the red
itself, without a block.

## Do's and Don'ts

### Do:

- **Do** keep the look of blood and veins. It is a sibling of blood-lang.org, with text that is easier to read.
- **Do** present a product. Say what it does, how it works and how to get it.
- **Do** say only what is true. Mark made-up machines and a simulated internet as such, and show a package as coming soon until its
  file is there.
- **Do** put something that works beside each claim, such as a real packet or a command to copy.
- **Do** use `blood` for fills, `lit` for red text and lines on black, and `stamp` under dark letters.
- **Do** let the tree show what the engine does, and say the same in words beside it.
- **Do** keep the space around words free of vessels.
- **Do** set commands, addresses and bytes in the code face, and all sentences in the text face.

### Don't:

- **Don't** write about experiments, audits or trust in public copy. Don't claim the opposite either.
- **Don't** make up customers, quotes or benchmarks.
- **Don't** take over the monospace prose, the capitals or the small grey text of blood-lang.org.
- **Don't** draw networks as dots and lines, or commands as a terminal window.
- **Don't** set text in `blood` on black. It is too dark to read there.
- **Don't** add a second hue, a light scheme, or a red between black and drenched for a region.
- **Don't** stamp whole sentences, or so many words that none stands out.
- **Don't** use grey vessels as decoration. Grey says that the blood is gone.
- **Don't** put rows or parts into cards. Use a hairline and room.
- **Don't** bring this look into the console, or the look of the console into the site.
