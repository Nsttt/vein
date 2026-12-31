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
    fontSize: "min(clamp(2.75rem, 5.95vw, 5.5rem), 11svh)"
    fontWeight: 800
    lineHeight: 1.04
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
  stamp:
    backgroundColor: "{colors.stamp}"
    textColor: "{colors.specimen}"
    rounded: "{rounded.stamp}"
    padding: "0 0.22em"
  region-drenched:
    backgroundColor: "{colors.blood}"
    textColor: "{colors.on-blood}"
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
its capitals and its small grey text stay behind. They are hard to read.

This file covers `web/site/` only: the home page, `/get/`, `/agents/`, the docs and the page for a wrong address. The console in
`web/console/page/` has a look of its own, a white lab report. `web/console/DESIGN.md` describes that one.

**Key Characteristics:**

- Near-black and blood red. A region is black, or it is drenched in red from edge to edge.
- One look, and it is dark. There is no light scheme.
- Large, heavy headlines in sentence case that say what a part is about, and plain text that explains it.
- Something to press or a picture in each part of the home page, and no two parts in a row with the same layout.
- Key words in red stamps with uneven edges and dark letters.
- A tree of vessels that shows what really happens.
- Pill buttons, and hairlines instead of cards.

## Colors

One hue, in a few strengths, on a black that is slightly warm. The greys lean to red too, so nothing looks blue beside the blood.

### Primary

- **Blood** (`blood`): red to fill with. Drenched regions, the main button, selected text, the scrollbar and the resin of the
  tree. White text goes on it.
- **Deep Blood** (`blood-deep`): the main button under the pointer.
- **Lit Red** (`lit`): red to read and draw with, on black. Underlines of links, numbers of steps, the Vein side of a comparison,
  the open page in the docs, and links under the pointer.
- **Stamp Red** (`stamp`): the ground of a stamp under dark letters. Also the logo on black, and the
  full vessel in the docs.
- **Gloss** (`gloss`): the light on the resin, a pulse in a vessel, and the logo under the pointer.
- **Clot** (`clot`): the dark red strip above a page of the docs, for news about the version.

### Neutral

- **Specimen Black** (`specimen`): the ground of every page, and letters on a stamp.
- **Sheet** (`sheet`): commands, code blocks, quiet buttons, and the inside of the drawn machines.
- **Shade** (`shade`): one step up from Sheet. The copy button and code inside a sentence.
- **Hairline** (`line`): 1px lines between rows.
- **Pale Vessel** (`pale`): the empty vessels in the list of docs pages.
- **Ink** (`ink`): headlines, text, the outlines of the drawn machines, and the focus ring.
- **Soft Ink** (`soft`): text in a rail, notes, column heads, and pages of the docs that are not open.
- **White** (`on-blood`) and **Soft White** (`on-blood-soft`): text on red, and links there under the pointer.

### Code

Code in the docs has three voices: Ink for what is plain, a light red (`code-value`) for strings and values, and a warm grey
(`code-comment`) for comments. Punctuation is Soft Ink.

### Named Rules

**The Three Reds Rule.** Fill with `blood`, read and draw with `lit`, stamp with `stamp`. Blood has a contrast of 3.4 to 1 on the
black ground, which is too little for text. Lit has 5.6 to 1.

**The Drenched Rule.** A region is black or fully red. There is no tint, no gradient and no red panel in between.

**The Bone Rule.** Grey vessels mean that no blood runs there. A vessel is grey only when it is cut off or not taken.

## Typography

**Display and Body Font:** Schibsted Grotesk, variable (with system-ui, sans-serif)
**Label/Mono Font:** Atkinson Hyperlegible Mono, variable (with ui-monospace, Menlo, Consolas, monospace)

**Character:** Schibsted Grotesk is a news face. At 800 and very large it is blunt and warm, and at 400 it reads without effort.
Atkinson Hyperlegible Mono keeps letters and digits apart that look alike. Both come with the site.

### Hierarchy

- **Display** (800, up to 5.5rem, 1.04): the first line of the home page. It also gives way to the height of the window. The
  other pages have their own sizes in the same voice. "Get Vein" goes up to 9.5rem. A headline with a stamp in it has more
  room between its lines (1.08 to 1.16), so that the stamp does not cover the next line.
- **Headline** (800, up to 4.75rem, 0.98): the title of a part that stands free.
- **Headline of a part of the home page** (800, up to 3.25rem, 1.02): with one or two sentences below it, at 1.1875rem.
- **Headline in a rail** (800, up to 3rem, 1): the title of a part that has something beside it.
- **Headline in the docs** (800, up to 4.25rem, 1): the title of a page. Below it are 2rem, 1.5rem and 1.1875rem.
- **Title** (800, 1.5rem, 1.2): a step, a system, or a part of an exhibit.
- **Lead** (400, up to 1.4375rem, 1.45): the first sentence or two, at most 36em wide.
- **Body** (400, 1.0625rem, 1.6): everything else. In the docs the lines are 1.65 apart, and a page is at most 46rem wide.
- **Label** (600, 1.0625rem): links in the head, in the foot and in rows of links.
- **Code** (500, 0.96875rem, 1.65): commands. Code in a sentence is a little smaller than the text around it.

### Named Rules

**The Machine Letters Rule.** The code face is for commands, addresses and file names. A sentence is never set in it.

**The Fifteen Pixel Rule.** No text is smaller than 15 pixels (0.9375rem). Soft Ink has a contrast of 8 to 1 or more on black and
on Sheet.

**The Sentence Case Rule.** Headlines, buttons and column heads start with one capital and go on in small letters.

## Layout

The page has no frame around its middle. Text and exhibits go from gutter to gutter, and the gutter is 1.125rem to 3.5rem by the
width of the window. Parts have 4.5rem to 8rem of room above and below.

**A part** is a rail and an exhibit. The rail is at most 20rem wide. It has the headline and a short text, and it stays in place
while the exhibit scrolls. Beside it stand the packages of `/get/` or the prompts of `/agents/`. At 62rem and
below, the rail goes above the exhibit and no longer stays in place.

**The home page** changes its layout from part to part: half black and half red, with the red below the root of the tree, a drawing in the middle, steps beside a picture, two columns on red.
Pictures stay between the gutters. The screenshot of the console is as wide as the window is high, so that its part fits into a window of any size: neither too large on a laptop nor lost on a wide screen.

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

There are two families. What people press is a pill (99px). What holds something for a machine has a round corner of 0.75rem. Code in
a sentence has less of it (0.3rem).

What was put on by hand has an uneven edge. That is a stamp, and the top of a red region. The edges
come from SVG filters with noise, so they are drawn and not pictures.

Vessels branch and bend, with round ends. The logo is made of the same strokes. The drawn machines are simple outlines in Ink with
round joints, filled with Sheet.

Rows are kept apart by a hairline (1px). Links between docs pages have a heavier line of Ink above them (2px).

## Components

### The tree

The mark of the system. It is drawn with WebGL, in `web/site/src/scripts/grow.ts` and `web/site/src/scripts/resin.ts`.

- **Growth:** a trunk comes first, then an artery to each machine, then capillaries in three generations. A vessel is as thick as
  its branches need. No vessel enters a place where words stand, with 16px to spare.
- **Print:** the resin has a halftone screen of 3.5px, turned by 45 degrees. It stands still on the page. Vessels that are too
  thin for it are plain.
- **Root:** the trunk comes out of the red region below and has its colour there.
- **Load:** it grows once, in 2.6 seconds, fast at first and slow at the end.
- **A pulse:** a vessel swells and gets lighter where the engine sends a packet.
- **A direct path:** when two machines find one, a vessel of its own grows between them.
- **Cut:** on the page for a wrong address, it is red below the cut and bone above it.
- **Control:** it has no buttons or text of its own. A click on a machine sends a message from it, and a screen reader hears how that
  went. It rests when nobody sees it. For people who asked for less motion it is there at once, without pulses. Without WebGL 2 the
  page is complete without it.

### Stamps

- **Style:** dark letters at 800 on Stamp Red, with uneven edges, on one line.
- **Use:** what matters most in a headline or a lead, one on a page. On the home page it is "encrypted" in the lead.

### Buttons

- **Main:** a pill, white on Blood, 800, at least 3.25rem high. In the head of the page it is 2.75rem high. Under the pointer it
  gets darker and lifts. The colour changes in 0.2s.
- **Quiet:** a pill on Sheet with an outline of 2px in Ink, 700, at least 2.75rem high. Under the pointer it turns round to dark
  letters on Ink. It is for downloads.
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
group to the open page, in Stamp Red and 5px thick. The name of that page is Lit Red and looks bold, by its outline and not
by its weight: a wider name could break into other lines and move all below it.

### Commands

- **Style:** a block of Sheet with the command in the code face, without a frame, a title bar or dots.
- **Copy:** a small pill of Shade at the right that says "Copy". Then it is Blood and says "Copied" for 1.8 seconds. On a phone it
  goes below the command. In the docs it is a round button with an icon.
- **Long lines:** a command wraps, so that none of it hides. Drawings and tables made of letters scroll.

### Prompts

Each prompt on `/agents/` is a row between hairlines with its name, what it is for, and what the reader has to fill in. It opens to show the whole prompt, and copies without that.
The first one is open, so that people see what they get. A prompt is made of sentences, so its block of Sheet has the text face at 1.0625rem. What is to fill in is Lit Red at 700,
and is copied as plain text.

### Drawings in the docs

A drawing shows how something works, next to the words that explain it. It has steps or two cases that one can compare, each with a sentence below. They stand
side by side. In a narrower window they stand below each other with the sentence beside, and on a phone below each other with the sentence below.

- **Machines** are the outlines in Ink of the home page, with their names at 800.
- **Vessels** are what goes through Vein, in Stamp Red. An empty one is Pale Vessel. What is outside of Vein is a thin line in Ink.
- **Letters** are never below 15 pixels, so a drawing is 360 wide, and what does not fit goes into the sentence below.
- Each is a file in `src/assets/docs/`, and a picture with a title in Markdown. `scripts/drawings.mjs` puts it into the page.

### Notes and warnings

In the docs, a note stands between two hairlines, with a title at 800 and no icon, frame or ground of its own. The lines are Pale Vessel and the title Ink.
For a warning the lines are Stamp Red and the title Lit Red. A page has few of them, or nobody reads them.

### Tables and lists

Rows have a hairline above them, and no stripes or frame. Column heads are Soft Ink at 600. In a comparison the Vein side is Lit
Red and 700. Steps have large numbers in Lit Red, because their order matters.

### Drawings on the home page

They have the machines and vessels of the docs, but larger, and the vessels look like those of the tree: halftone, a line of gloss, and capillaries. `src/data/drawings.ts` makes
them while the site is built, so they are there without scripts. Letters are never below 15 pixels, so they grow on a phone. A vessel is bone when nothing goes through it.

### Things to press on the home page

- **Uses:** rows between thin white lines on red. One is open at a time, and its drawing is beside it. README.md and the index of the docs have the same uses.
- **What fails:** the real engine runs it, in `src/scripts/fails.ts`. The times and the way that a message takes are what it says, and no script of ours makes them up.
- **An agent at work:** its commands on Sheet, then its question. It goes on when somebody has answered. It is an example, and nothing is run.
  *Copy this prompt* has the marks of five agents in it, on black and in their own colours. That is the one place on the site with other hues.
- **Tabs:** quiet pills. The chosen one is turned round. Without scripts there are none, and all that belongs to them is shown.

A picture that can be pressed has a ring of Ink around the place.

## Do's and Don'ts

### Do:

- **Do** keep the look of blood and veins. It is a sibling of blood-lang.org, with text that is easier to read.
- **Do** present a product. Say what it does, how it works and how to get it.
- **Do** write headlines that somebody who has never heard of Vein understands, and explain each in a sentence or two.
- **Do** say only what is true. Mark made-up machines and a simulated internet as such, and show a package as coming soon until its
  file is there.
- **Do** use everyday words on the home page. Hearts, arteries, controllers and protocols belong to the docs.
- **Do** use `blood` for fills, `lit` for red text and lines on black, and `stamp` under dark letters.
- **Do** let the tree show what the engine does, without words beside it.
- **Do** keep the space around words free of vessels.
- **Do** set commands and addresses in the code face, and all sentences in the text face.

### Don't:

- **Don't** write about experiments, audits or trust in public copy. Don't claim the opposite either.
- **Don't** make up customers, quotes or benchmarks.
- **Don't** use slogans as headlines. "What happens when something fails" says more than "Go on, break it".
- **Don't** fill the home page with text alone, or with one layout from top to bottom.
- **Don't** take over the monospace prose, the capitals or the small grey text of blood-lang.org.
- **Don't** draw networks as dots and lines, or commands as a terminal window.
- **Don't** set text in `blood` on black. It is too dark to read there.
- **Don't** add a second hue, a light scheme, or a red between black and drenched for a region.
- **Don't** stamp whole sentences, or so many words that none stands out.
- **Don't** use grey vessels as decoration. Grey says that the blood is gone.
- **Don't** put rows or parts into cards. Use a hairline and room.
- **Don't** bring this look into the console, or the look of the console into the site.
