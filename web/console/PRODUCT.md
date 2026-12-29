# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who run their own virtual network: at home, in a small office, or for a few rented servers. They come to the
page to do one thing and leave: approve a machine, find out why one is offline, change a setting. Some are viewers only, who can look
and change nothing. Their machines join with the app in the tray, which is another thing.

## Product Purpose

Vein joins machines on different networks into one virtual Ethernet switch, encrypted from end to end. The page
manages those networks without commands. It succeeds when somebody can read what is going on, and act on it, without help.

## Positioning

There is no company in the middle: people run their own controllers. A common heart comes with Vein, and whoever wants to runs their own. The page is part of the
program, runs in a container of their own, and loads nothing from anywhere else.

## Operating Context

- The console in the container serves the page behind a login, also to other machines, desktop and phone.
- What people compare and copy: addresses of 16 characters, network IDs of 20, IPv4 addresses, commands for a terminal.
- A network may have 16,384 members. The page asks the node every two seconds, and draws what changed. A long list it asks for less often, and shows at most 2000 rows of it: whoever is not among those is found by searching.

## Capabilities and Constraints

- An app with TanStack Start and React, which runs in the browser alone. `tools/page.sh` builds it and puts it into
  `node/console/page_files.blood`, so it becomes part of the program and its size counts. No package more without a good reason.
- In `page/`, `routes/` has the addresses, `views/` what they show, `parts.tsx` what all views are made of, `state.ts` what the page knows
  and what somebody is typing, and `ask.ts` how it asks the console and the node.
- To work on it: `node test/mock_console.mjs`, and beside it `pnpm dev`, which shows each change at once at `/console/`.
- The content security policy allows only files from the page's own origin, and no inline styles or scripts.
- Names and messages come from other machines. They are shown as text, never as HTML.
- Vein's own words stay where there is no common one: heart, artery, controller, member. All others are the common ones, and `DESIGN.md` says how to put them together.
- `web/console/test/page_test.mjs` clicks through every view, in light and dark, on a wide screen and a phone. It checks labels and contrast.

## Brand Commitments

- The name Vein, and its theme of blood and veins.
- Blood red is the one brand colour.
- The veins that grow behind the login stay.
- The present logo, typeface and drop-shaped states may change.

## Evidence on Hand

Vein is at version 0.1 and has not been audited. The page shows no customers, testimonials or benchmarks, and none may be made up. `web/console/test/mock_console.mjs` has made-up data for every view.

## Product Principles

- Reading comes first. Text is large enough, in sentence case, and dark. Typewriter letters are for addresses and commands, never for
  whole sentences, and help text is not grey.
- Say what is happening in few words. Colour and shape only support them.
- What needs somebody comes before what does not.
- Nothing typed is lost or replaced without a word.

## Accessibility & Inclusion

Both colour schemes, keyboard use and screen readers have to work, on a phone too. The page's tests check that every field has a
label and that text has enough contrast.
