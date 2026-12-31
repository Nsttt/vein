import { getCollection } from "astro:content";
import { markdown } from "./agents.mjs";
import { SIDEBAR } from "./sidebar.mjs";

const HUB = "https://github.com/Nsttt/vein";
/** Every page of the docs, in the order of the menu, with the part of the menu that it is in. */
export async function pages(site: string) {
  const all = new Map((await getCollection("docs")).map(e => [e.id, e]));
  return [["Docs", "docs"], ...SIDEBAR.flatMap(([part, folder, names]) => (names as string[]).map(n => [part, n ? `docs/${folder}/${n}` : `docs/${folder}`]))].map(([part, id]) => {
    const { data, body } = all.get(id)!, path = `/${id}/`;
    return { part, path, title: data.title, about: data.description!, text: markdown(body!, path, site) as string };
  });
}
/** The list of all pages: llms.txt, which is also the home page as Markdown. */
export async function list(site: string) {
  const all = await pages(site), part = (name: string) => all.filter(p => p.part === name).map(p => `- [${p.title}](${site}${p.path}index.md): ${p.about}`);
  return `# Vein

> Vein joins computers, servers and whole home networks into one private network, wherever they are, encrypted from end to end. You run it yourself, on Linux, macOS and Windows, and Android has an app.
> People use it to run coding agents on several servers, to connect T3 Code, Orca and other agent development environments, to reach a homelab, and to share a service with nobody but their own network.

Each link below leads to Markdown. Without \`index.md\` at its end, the same address is the page for people. All pages of the docs in one file: ${site}/llms-full.txt

## Docs

${part("Docs").join("\n")}
- [Get Vein](${site}/get/index.md): The packages of the newest release for each system, and the command that installs each.
- [For Agents](${site}/agents/index.md): Prompts that people copy for an agent, to set up Vein, look after a network or find a fault.
- [Skill for AI agents](${site}/.well-known/agent-skills/vein/SKILL.md): How to set up and look after Vein on somebody's machine, and when to ask them first.

${SIDEBAR.map(([name]) => `## ${name}\n\n${part(name as string).join("\n")}`).join("\n\n")}

## Optional

- [What Vein protects against](${HUB}/blob/main/docs/THREATS.md): What it withstands, and what it does not.
- [The protocol](${HUB}/blob/main/docs/SPEC.md): Byte by byte, for who writes a program that speaks it.
- [The source](${HUB}): The repository, with how to build Vein and where to report a fault.`;
}
