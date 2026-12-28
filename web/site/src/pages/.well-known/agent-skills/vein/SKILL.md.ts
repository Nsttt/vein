// A skill for AI agents: how to look after Vein on somebody's machine.
import type { APIRoute } from "astro";
import skill from "../../../../skill/SKILL.md?raw";
export const GET: APIRoute = () => new Response(skill, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
