---
name: Vein console
description: A blood test report. Every value has its column, and only what is out of range is bold red with a flag.
colors:
  red: "#b3122b"
  red-deep: "#8c0a1f"
  on-red: "#ffffff"
  alarm: "#b3122b"
  wash: "#fbebed"
  sheet: "#ffffff"
  side: "#f1f3f4"
  ink: "#1c2326"
  soft: "#525e66"
  line: "#dde3e6"
  edge: "#7d8a91"
  red-dark: "#c4203a"
  red-deep-dark: "#a5172e"
  alarm-dark: "#ff8593"
  wash-dark: "#331a20"
  sheet-dark: "#12171a"
  side-dark: "#1b2226"
  ink-dark: "#edf1f3"
  soft-dark: "#acb8be"
  line-dark: "#2e383d"
  edge-dark: "#76858d"
typography:
  headline:
    fontFamily: "Vein Text, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Vein Text, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.005em"
  body:
    fontFamily: "Vein Text, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Vein Text, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.55
  table:
    fontFamily: "Vein Text, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Vein Text, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  code:
    fontFamily: "Vein Code, ui-monospace, SF Mono, Cascadia Mono, Menlo, Consolas, Liberation Mono, monospace"
    fontSize: "0.9375em"
    fontWeight: 400
rounded:
  round: "0.3125rem"
spacing:
  label-gap: "0.3125rem"
  row-gap: "0.75rem"
  section-gap: "0.875rem"
  form-gap: "1rem"
  rail-top: "2rem"
  view-gap: "2.25rem"
components:
  button:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.round}"
    padding: "0.375rem 1rem"
    height: "2.5rem"
  button-hover:
    backgroundColor: "{colors.side}"
  button-active:
    backgroundColor: "{colors.line}"
  button-main:
    backgroundColor: "{colors.red}"
    textColor: "{colors.on-red}"
    typography: "{typography.button}"
    rounded: "{rounded.round}"
    padding: "0.375rem 1rem"
    height: "2.5rem"
  button-main-hover:
    backgroundColor: "{colors.red-deep}"
  button-danger:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.alarm}"
    rounded: "{rounded.round}"
    padding: "0.375rem 1rem"
  button-danger-hover:
    backgroundColor: "{colors.red}"
    textColor: "{colors.on-red}"
  button-small:
    textColor: "{colors.ink}"
    rounded: "{rounded.round}"
    padding: "0 0.375rem"
    height: "2rem"
  button-small-hover:
    backgroundColor: "{colors.line}"
  input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.round}"
    padding: "0.375rem 0.6875rem"
    height: "2.625rem"
  nav-item:
    textColor: "{colors.ink}"
    rounded: "{rounded.round}"
    padding: "0.375rem 0.75rem"
    height: "2.75rem"
  nav-item-hover:
    backgroundColor: "{colors.line}"
  nav-item-current:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
  notice:
    backgroundColor: "{colors.side}"
    textColor: "{colors.ink}"
    rounded: "{rounded.round}"
    padding: "0.875rem 1.125rem"
  notice-bad:
    backgroundColor: "{colors.wash}"
  question:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink}"
    rounded: "{rounded.round}"
    padding: "1rem 1.125rem"
  command:
    backgroundColor: "{colors.side}"
    textColor: "{colors.ink}"
    rounded: "{rounded.round}"
    padding: "0.625rem 0.625rem 0.625rem 1.125rem"
  message:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.round}"
    padding: "0.75rem 1.125rem"
---

# Design System: Vein console

## Overview

**Creative North Star: "The Lab Report"**

The page reads like a blood test report. It is a white sheet with a grey list at its side. Every value sits in its column,
and only a value that is out of range is bold red, with a flag that points at it. What is normal looks like plain text.

People come to do one thing and leave, so the page is made to be read. Sentences are in a text face, in sentence case. No text
is smaller than 15 pixels. Hairlines keep the rows apart, and there are no cards around them.

This covers the files in `web/console/page/`: the console and its login. The web demo (`web/demo/page.html`) and
`web/example` have looks of their own and are not covered.

**Key Characteristics:**

- One colour, blood red, on white and cool grey. In the dark, the same sheet in blue-black.
- Four levels of state: plain, bold ink, bold red with a flag, grey.
- A text face for sentences, and a code face only for what a machine reads.
- Hairlines between rows, and one heavy ink line above the head of a report.
- Flat: no shadows, one corner radius.

## Words

The page sounds like a tool. People look for a word they know, and act on it. The [glossary](../../GLOSSARY.md) has the words, and these are the rules for putting
them together:

- **Name the thing.** A label is a noun, such as "Access" or "Offline limit", and not a question such as "Who gets in".
- **A button is a verb with its object:** "Create network", "Revoke access". Where the thing stands beside it, the verb is enough: "Approve", "Edit".
- **One verb all the way.** "Create network" on the button, "Creating…" while it works, and "Network created" at the end.
- **The state first, then the number,** with a middle dot between them: "Offline · 23 h", "1 rule · Unmatched traffic allowed".
- **One sentence of help,** which says what a setting does. A second one only for a catch that people have to know.
- **A question asks, and then says what happens.** "Revoke access for nas? It cannot join again until you restore access." Its button names the act again.
- **An error says what to do:** "Enter a port from 1 to 65535." If something did not work, it says what, and what next: "Node not responding. The change may not have been
  applied. Try again later."
- **The common word wins** where the glossary has none: "DNS" and not "Names", "Latency" and not "Round trip".
- **No "somebody", "whoever" or "nobody".** Say "you", "an admin", "another user" or "members", or leave people out of it.
- **A sentence ends with a full stop.** A short message that is no sentence has none: "Access revoked for nas".

What the node says appears here as well: problems, refusals and the log of changes. So the same rules hold for those, in `node/`.

## Colors

Blood red is the only hue with a meaning. All else is white, ink and cool grey. The values above without `-dark` are for the
light scheme. Those with it replace them when the system asks for dark. The code uses one name for both.

### Primary

- **Blood Red** (`red`): the fill of the main button, ticked boxes, selected text, and the veins behind the login. White text
  goes on it.
- **Deep Red** (`red-deep`): the main button under the pointer.
- **Alarm Red** (`alarm`): red as text and line. States out of range and their flags, errors and the danger button. Links, the
  text cursor and the focus ring are ink, because they are normal. In the light it is the same as Blood Red. In the dark it is lighter, so it can be read.
- **Red Wash** (`wash`): the ground behind a question, a serious notice, and a line of the rules that is wrong.
- **The logo** is Blood Red, and CSS makes it brighter in the dark. The icon is the red of the dark scheme, for any tab bar.

### Neutral

- **Sheet** (`sheet`): the page, fields, and the current place in the side list.
- **Side Grey** (`side`): the side list, notices, commands, and a table row under the pointer or open for changes.
- **Ink** (`ink`): text, the heavy line, and the ground of the short message at the bottom.
- **Soft Ink** (`soft`): column heads, names of values, hints, examples in empty fields, and what is not known.
- **Hairline** (`line`): lines between rows and parts, and the ground of a quiet control under the pointer.
- **Edge** (`edge`): borders of fields and buttons, and the line under column heads.

### Named Rules

**The Out of Range Rule.** A state is red only when something is wrong or waits for you. A good state has no colour. There is
no green, amber or blue.

**The Two Reds Rule.** Red text and red lines use `alarm`, red fills use `red`. In the dark they differ, and `red` is too dark
to read as text there.

## Typography

**Body Font:** Vein Text, which is Libre Franklin, weights 400 to 700 (with system-ui, sans-serif)
**Label/Mono Font:** Vein Code, which is Atkinson Hyperlegible Mono, weights 400 to 700 (with ui-monospace and others)

**Character:** Libre Franklin is a plain news face that is easy to read in long rows. Atkinson Hyperlegible Mono keeps letters
and digits apart that look alike, which helps people who compare addresses. Both are inside the program.

### Hierarchy

- **Headline** (700, 2rem, 1.2): the title of a view, once. On a phone it is 1.75rem.
- **Title** (700, 1.3125rem, 1.35): the parts of a view, such as Members or Routes.
- **Body** (400, 1.0625rem, 1.55): sentences and values. A paragraph is at most 68ch wide.
- **Label** (600, 1.0625rem, 1.55): names of fields and groups, and what opens a hidden part.
- **Table** (400, 1rem, 1.5): tables. Hints and errors have this size too. Names of members are 600.
- **Button** (600, 1rem, 1.4): buttons. Small ones are 400 and underlined.
- **Code** (400, 0.9375em): addresses, IDs, ranges, keys and commands, a little smaller than the text around them.

### Named Rules

**The Machine Letters Rule.** The code face is for what people compare, copy or type into a machine. A sentence is never set
in it.

**The Fifteen Pixel Rule.** No text is smaller than 15 pixels (0.9375rem). Grey text is Soft Ink, which has a contrast of more
than 5.5 to 1 on every ground.

**The Sentence Case Rule.** Titles, labels, column heads and buttons start with one capital and go on in small letters.

## Layout

From 60rem on, a side list of 15.5rem stays in place at the left, and the sheet is beside it, at most 72rem wide. The side
list has the logo, how the node is, the places, and who is signed in at its foot. Below 60rem it lies on top of the sheet, and
the places become a row that scrolls sideways. The margin of the sheet is 1rem to 3.5rem, by the width of the window.

A view is one column. Its parts are 2.25rem apart, and the lines inside a part 0.875rem. What is pending comes first,
then the values. A network has two pages, so that people who look after its members do not go past its settings.

Other views that end in settings have a hairline above each. Where the sheet is 50rem wide or more, their title and text stand
in a column of 16rem beside the fields.

Tables fill the sheet. When it gets narrow, the last and least needed column goes first. At 40rem and below, each row becomes
a small list of labelled lines, and the members get a menu to sort by. Fields are 16.5rem wide, long ones 28rem, numbers 8rem.
On a phone they take the whole width.

With a finger instead of a mouse, buttons, places and fields are at least 2.75rem high, and small buttons 2.375rem.

## Elevation & Depth

The system is flat and has no shadows. Two grounds, the white sheet and the side grey, show what belongs together. A block of
grey on the sheet is a notice or a command. Where such a block lies on grey, it turns white.

Only the short message at the bottom lies over the page. It sets itself apart by turning the colours round: sheet on ink.

## Shapes

Everything with a ground or a border has the same slightly round corner (0.3125rem, which is 5px). On a small screen the
places have round corners only at the top, so the current one joins the sheet below it.

Lines carry the structure, in three strengths:

- **Heavy ink line** (2px, `ink`): above the head of a report, a list of facts that fills a view, and an empty view. With 3px it is
  under the current page of a network.
- **Edge line** (1px, `edge`): under column heads and the pages of a network, and around fields and buttons.
- **Hairline** (1px, `line`): between rows, and between parts.

The one figure is the flag, a small solid triangle 0.5rem wide and 0.625rem high. It stands after a word and points back at it.
It is drawn with borders and takes the colour of the text.

## Components

### States and the flag

The mark of the system. The word says it all, and the weight, the colour and the flag support it.

| level | look | for example |
|---|---|---|
| Normal | plain ink | Direct · 4 ms, Online, Connected |
| Borderline | bold ink | Relayed · 48 ms, Waiting for approval, Looking for the controller |
| Out of range | bold red with a flag | Offline · 23 h, Denied, No interface |
| Not measured | Soft Ink | Unknown, Not joined yet |

- The time belongs to the state: in "Offline · 9 min" all of it is red, and the flag comes at the end.
- When the node does not answer, states that depend on it turn grey and say "Unknown".
- The number of pending machines is red with a flag, in the side list too. Their title is red, without a flag.

### Buttons

Plain and firm. The colour of the ground and border changes in 0.15s, and nothing moves.

- **Shape:** slightly round (0.3125rem), at least 2.5rem high, with a border of 1px.
- **Default:** ink on the sheet with an Edge border. Under the pointer it has a grey ground and an ink border.
- **Main:** white on Blood Red. For the step that somebody came for: Add machine, Approve, Sign in. A form that saves changes
  shows its button as main only when there is something to save.
- **Danger:** red text and border, filled red under the pointer. It stands in a question, or where the press replaces
  somebody else's change. The button that opens the question is a default one.
- **Small:** underlined text without a border, for Copy, Edit and Sign out. It turns grey when open or under the pointer.
- **Focus:** a ring of ink, 2px, 2px away. All controls have it.
- **Busy:** 60% strong, and the word changes, such as "Saving…". The button keeps its place and its focus.

### Questions

A step that takes something away asks once more, in the page and not in a window over it.

- **Style:** Red Wash, round corners, 1rem by 1.125rem of room, below the button or row that it belongs to.
- **Words:** the question and what will happen, then a danger button that names the act, then Cancel.
- **Keys:** the focus goes to Cancel. Escape closes it. To delete a network you type its name first, so the focus goes there.

### Notices and messages

- **Notice:** grey ground, no border, as wide as its text. For what is good to know.
- **Serious notice:** Red Wash, with its first words bold and red. For a page or network that does not work.
- **Short message:** ink ground at the bottom, for 7 seconds, after something is done.
- **Empty view:** a heavy line above and a hairline below, with a sentence that says what to do next.

### Inputs / Fields

- **Style:** sheet ground, Edge border, slightly round, 2.625rem high. The label is above and the hint below.
- **Hover:** the border turns to ink.
- **Error:** the border turns red and 2px thick, and a bold red sentence says what to type.
- **Values for a machine:** in the code face at 1rem.
- **Boxes and dots:** 1.25rem, Blood Red when on, with the hint under the label.
- **In place:** the name and IPv4 address of a member look like text. Under the pointer they get a border, and a press turns
  them into a field in the same place.

### Tables

Rows on the sheet, without stripes and without a frame.

- **Heads:** Soft Ink, regular. The one that sorts is bold ink with a small triangle.
- **Rows:** a hairline below each. In the list of members the row under the pointer turns grey.
- **Actions:** at the right end. What Edit opens lies in a grey row below.

### Head of a report

What to know about a network at a glance: its ID, range, access, members. Names in Soft Ink stand above their values, in
columns between the line of the two pages and a hairline. Values are 600, and values in the code face stay regular.

### Navigation

- **Style:** plain ink words, 2.75rem high, with a count at the right end.
- **Current:** a white ground, as if the sheet came through, and bold text.
- **Hover:** the ground turns to Hairline grey.
- **Phone:** a row above the sheet that scrolls sideways.

### The two pages of a network

Members and Settings are two links below the name, on an Edge line. The current one is bold with a heavy ink line under it, 3px,
and has `aria-current`. The number of pending machines stands beside Members as it does in the side list. What the page has first
follows that line without another one above it.

### Settings of a network

One list with a hairline between the rows, and no cards. A row has the name of the setting in 600, how it is now in words, and at
the right a small button. Names have a column of 14rem. Where the sheet is narrower than 40rem, the button stays beside the name
and the value goes below both.

- **Value:** words and not a control: "Approval required", "Forwarded to all members · 1320 bytes". What more there is to know stands below it in
  Soft Ink. Nothing set is "None" in Soft Ink. A long list shows the first few and how many more there are, and what is out of range
  comes first.
- **Button:** "Edit", or what somebody would do there: "Add route", "Create", "Show". It opens the form in the row, below the value,
  and says "Close" then. The names that a screen reader hears say of what.
- **What stays open:** a row with something unsaved, a question or an error. Whoever closes one with something unsaved is told why it stays.
- **Red:** when all is well, only a missing handover key.
- **Who may only look** gets the same rows without buttons, and lists in full.

### Commands and rules

- **Command:** a grey block with the line in the code face and Copy at its right end. On a phone Copy goes below.
- **Rules:** a field with line numbers on grey. A wrong line has Red Wash behind it and a bold red number.

### Veins behind the login

Blood Red veins grow from the right edge, beside the form on a wide screen and below it on a narrow one. They fade out towards
the form. They mean nothing, so screen readers pass over them. For people who asked for less motion they are drawn at once.

## Do's and Don'ts

### Do:

- **Do** say every state in words, and use the four levels for how it looks.
- **Do** put what waits for somebody above what does not.
- **Do** use `alarm` for red text and lines, and `red` for fills under white text.
- **Do** set addresses, IDs, ranges and commands in the code face, and everything else in the text face.
- **Do** use the names of the colours, so that both schemes work, and check a new view in both.
- **Do** put Soft Ink on hints and names of values, at 1rem or more. Codes may go down to 0.9375rem.
- **Do** ask before a step that takes something away, in the page, below its button.

### Don't:

- **Don't** give a good state a colour, and don't bring in green, amber or blue for states.
- **Don't** use the flag as decoration. It points at a value that is out of range or waits.
- **Don't** set sentences in the code face, or words in capitals.
- **Don't** put rows or parts into cards. Use a hairline.
- **Don't** add shadows or a second corner radius.
- **Don't** let the veins grow anywhere but behind the login.
