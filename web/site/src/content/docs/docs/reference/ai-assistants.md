---
title: AI assistants
description: Access the Markdown documentation, page index and Vein skill from an AI assistant.
---

An AI assistant that can open web pages can look things up here before it answers. Give it this address with your question:

```text
https://vein.nstlopez.com/llms.txt
```

That is a short list of all pages, with a sentence on each. The assistant picks the ones that it needs.

[For Agents](/agents/) has prompts to copy, for setting up Vein, looking after a network and finding a fault.

## Addresses

| address | what it has |
|---|---|
| [`/llms.txt`](/llms.txt) | the list of all pages |
| [`/llms-full.txt`](/llms-full.txt) | all pages of the docs in one file, about 200 KB |
| a page with `index.md` behind it, such as `/docs/start/install/index.md` | that page as Markdown |
| `/get/index.md` | the packages of the newest release |
| `/agents/index.md` | the prompts to copy |
| [`/.well-known/agent-skills/vein/SKILL.md`](/.well-known/agent-skills/vein/SKILL.md) | a skill, for an assistant that works on your machine |

*Read as Markdown* at the end of each page leads to its Markdown.

<a id="an-assistant-that-runs-commands"></a>

## Vein skill installation

The **skill** tells an assistant how to set up Vein and find faults, what it has to ask you first, and what it must keep secret. Assistants that know
[Agent Skills](https://agentskills.io/) can load it. With Node.js, the [skills](https://skills.sh/) command finds it here and asks which of your assistants should get it:

```sh
npx skills add https://vein.nstlopez.com
```

Without Node.js, save the file yourself. For Claude Code, on Linux or macOS:

```sh
mkdir -p ~/.claude/skills/vein
curl -o ~/.claude/skills/vein/SKILL.md https://vein.nstlopez.com/.well-known/agent-skills/vein/SKILL.md
```

:::caution[Warning]
An assistant with administrator rights can change your network and who is in it. Have it ask before each command that changes something.
:::

<a id="programs-that-talk-to-vein"></a>

## CLI and API access

- Commands that list something have `--json`. [Commands](/docs/reference/commands/) has all of them.
- [The local API](/docs/reference/api/) manages networks and members on a running node.
