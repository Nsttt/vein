// All pages of the docs in one file.
import type { APIRoute } from "astro";
import { answer } from "../data/agents.mjs";
import { pages } from "../data/llms";
const SITE = import.meta.env.SITE;
export const GET: APIRoute = async () => answer(`# Vein: all pages of the docs

> The list of them, with an address for each, is ${SITE}/llms.txt

${(await pages(SITE)).map(p => `# ${p.title}\n\nSource: ${SITE}${p.path}\n\n${p.about}\n\n${p.text}`).join("\n\n---\n\n")}`, "text/plain");
