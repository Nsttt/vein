import { docsSchema } from "@astrojs/starlight/schema";
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

/** scripts/docs.mjs writes these out of README.md and docs/. They are at /docs/. */
export const collections = {
  docs: defineCollection({ loader: glob({ base: "./.docs", pattern: "docs/*.md", generateId: ({ entry }) => entry.replace(/\.md$/, "").replace(/\/index$/, "") }), schema: docsSchema() }),
};
