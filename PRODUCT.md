# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who run their own virtual network: at home, in a small office, or for a few rented servers. They come to the control
page or the console to do one thing and leave: let a machine in, find out why one is offline, change a setting. Some use a
console only as viewers, who can look and change nothing.

## Product Purpose

Vein joins machines on different networks into one virtual Ethernet switch, encrypted from end to end. The control page
(`vein ui`) and the console (`vein console`) do without commands what the command line does. They succeed when somebody can
read what is going on, and act on it, without help.

## Positioning

There is no company in the middle: people run their own hearts and controllers. The node serves the page itself, and the page
loads nothing from anywhere else.

## Operating Context

- `vein ui` opens the page on the machine itself, with a token. `vein console` serves the same files behind a login, also to
  other machines, desktop and phone.
- What people compare and copy: addresses of 16 characters, network IDs of 20, IPv4 addresses, commands for a terminal.
- A network may have 1024 members. The page asks the node every two seconds and draws what changed.

## Capabilities and Constraints

- One HTML file, one stylesheet, one script, no framework and no build step. `tools/page.sh` puts them into
  `node/page_files.blood`, so they become part of the program and their size counts.
- The content security policy allows only files from the page's own origin, and no inline styles or scripts.
- Names and messages come from other machines. They are shown as text, never as HTML.
- The words are Vein's own: heart, artery, aorta, graft, controller, member.
- `tools/page_test.mjs` clicks through every view, in light and dark, on a wide screen and a phone. It checks labels and contrast.

## Brand Commitments

- The name Vein, and its theme of blood and veins.
- Blood red is the one brand colour. (Confirmed by the owner, 2026-12-23.)
- The veins that grow behind the login stay. (Confirmed by the owner, 2026-12-23.)
- The present logo, typeface and drop-shaped states may change.

## Evidence on Hand

Vein is an experiment and has not been audited. There are no customers, testimonials or benchmarks to show, and none may be
made up. `tools/mock_console.mjs` has made-up data for every view.

## Product Principles

- Reading comes first. The owner named the text itself as what was hard to read: its size, typewriter letters for whole
  sentences, capitals, and grey help text.
- Say what is happening in words. Colour and shape only support them.
- What needs somebody comes before what does not.
- Nothing typed is lost or replaced without a word.

## Accessibility & Inclusion

Both colour schemes, keyboard use and screen readers have to work, on a phone too. The page's tests check that every field has a
label and that text has enough contrast.
