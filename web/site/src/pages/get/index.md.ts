// The downloads as Markdown.
import type { APIRoute } from "astro";
import { answer } from "../../data/agents.mjs";
import { RELEASE, SYSTEMS } from "../../data/packages";
const SITE = import.meta.env.SITE;
export const GET: APIRoute = () => answer(`---
title: "Get Vein"
description: "Packages of Vein for Linux, macOS and Windows."
---

> All pages of the site are listed in ${SITE}/llms.txt

# Get Vein

${RELEASE.out ? `Version ${RELEASE.version}.` : `Version ${RELEASE.version} is on its way, and cannot be downloaded yet.`} One command loads the package for the machine, checks the signature and installs it. It starts a service that comes back after a restart. The files are here too, for an installation by hand.

${SYSTEMS.map(s => `## ${s.name}

Needs: ${s.needs}

${s.files.map(f => f.url ? `- [${f.name}](${new URL(f.url, SITE)})` : `- ${f.name}: coming soon`).join("\n")}

\`\`\`sh
${s.command}
\`\`\`

${s.note}`).join("\n\n")}

## After that

[Your first network](${SITE}/docs/start/first-network/index.md) has every step, and [Install](${SITE}/docs/start/install/index.md) says how to update and remove it.`);
