// Where agents look for the skills of a site: https://github.com/cloudflare/agent-skills-discovery-rfc
import { createHash } from "node:crypto";
import type { APIRoute } from "astro";
import skill from "../../../skill/SKILL.md?raw";
const says = (field: string) => new RegExp(`^${field}: (.+)$`, "m").exec(skill)![1];
export const GET: APIRoute = () => new Response(JSON.stringify({
  $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  skills: [{ name: says("name"), type: "skill-md", description: says("description"), url: "/.well-known/agent-skills/vein/SKILL.md", digest: `sha256:${createHash("sha256").update(skill).digest("hex")}` }],
}, null, 2) + "\n", { headers: { "Content-Type": "application/json" } });
