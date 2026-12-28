// Each page of the docs as Markdown, at its address with index.md behind it.
import type { APIRoute } from "astro";
import { answer } from "../../data/agents.mjs";
import { pages } from "../../data/llms";

const SITE = import.meta.env.SITE;
export const getStaticPaths = async () => (await pages(SITE)).map(p => ({ params: { page: `${p.path.slice("/docs/".length)}index` }, props: p }));
export const GET: APIRoute = ({ props: { title, about, text } }) => answer(`---
title: ${JSON.stringify(title)}
description: ${JSON.stringify(about)}
---

> All pages of these docs are listed in ${SITE}/llms.txt

# ${title}

${about}

${text}`);
