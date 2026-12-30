import type { APIRoute } from "astro";
import { answer } from "../../data/agents.mjs";
import { full, GROUPS, plain } from "../../data/prompts.mjs";
const SITE = import.meta.env.SITE;
export const GET: APIRoute = () => answer(`---
title: "For Agents"
description: "Prompts for an AI agent that sets up Vein, looks after a network, or finds a fault."
---

> All pages of the site are listed in ${SITE}/llms.txt

# For Agents

Prompts that people copy for an AI agent on their machine. Words in capitals are for them to fill in: ask for those that are missing. If you are the agent, start with the [skill](${SITE}/.well-known/agent-skills/vein/SKILL.md).

${GROUPS.map(g => `## ${g.name}

${g.about}

${g.prompts.map(p => `### ${p.name}

${p.about}

\`\`\`text
${plain(full(p, SITE))}
\`\`\``).join("\n\n")}`).join("\n\n")}`);
