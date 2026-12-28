// The home page as Markdown says what Vein is and what there is to read, and so does llms.txt.
import type { APIRoute } from "astro";
import { answer } from "../data/agents.mjs";
import { list } from "../data/llms";
export const GET: APIRoute = async () => answer(await list(import.meta.env.SITE));
