// What the head of each page of the docs says beyond what Starlight puts there: where its Markdown is, and the list of all pages.
import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { asMarkdown } from "./data/agents.mjs";
export const onRequest = defineRouteMiddleware(({ url, site, locals }) => {
  const md = asMarkdown(url.pathname);
  if (md) locals.starlightRoute.head.push({ tag: "link", attrs: { rel: "alternate", type: "text/markdown", href: new URL(md, site).href } });
  locals.starlightRoute.head.push({ tag: "link", attrs: { rel: "describedby", type: "text/plain", href: "/llms.txt" } });
});
