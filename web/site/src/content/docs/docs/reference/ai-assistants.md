---
title: Docs for AI assistants
description: Have an assistant read these pages, as Markdown and without the menu around them.
---

An AI assistant that can open web pages can look things up here before it answers. Give it this address with your question:

```text
https://vein.nstlopez.com/llms.txt
```

That is a short list of all pages, with a sentence on each. The assistant picks the ones that it needs.

## Addresses

| address | what it has |
|---|---|
| [`/llms.txt`](/llms.txt) | the list of all pages |
| [`/llms-full.txt`](/llms-full.txt) | all pages of the docs in one file, about 200 KB |
| a page with `index.md` behind it, such as `/docs/start/install/index.md` | that page as Markdown |
| `/get/index.md` | the packages of the newest release |

*Read as Markdown* at the end of each page leads to its Markdown.

## Programs that talk to Vein

- Commands that list something have `--json`. [Commands](/docs/reference/commands/) has all of them.
- [The local API](/docs/reference/api/) manages networks and members on a running node.
