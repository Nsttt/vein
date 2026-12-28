import { docsLoader } from "@astrojs/starlight/loaders";
import { docsSchema } from "@astrojs/starlight/schema";
import { defineCollection } from "astro:content";

/** The pages in src/content/docs/docs, which are at /docs/. */
export const collections = { docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }) };
