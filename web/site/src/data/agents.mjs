/**
 * What the site has for AI agents, which read Markdown better than HTML. All of it is made from the pages themselves. Each of them is also at its address with index.md
 * behind it, and llms.txt lists them.
 */
const NAMES = { note: "Note", tip: "Tip", caution: "Warning", danger: "Be careful" };
/** Where the Markdown of a page is, for the pages that have some: all of the docs, the home page, the downloads and the prompts. */
export const asMarkdown = path => path === "/" || path === "/get/" || path === "/agents/" || path.startsWith("/docs/") ? `${path}index.md` : undefined;

/**
 * The Markdown of a page as anybody can read it, without what only this site understands. Links say the whole address, since an agent may have lost that of the page, and
 * lead to Markdown again. A drawing is what it shows, in words.
 */
export function markdown(body, path, site) {
  let code = false, box = false;
  const link = to => {
    if (!/^[/#]/.test(to)) return to;
    const { pathname, hash } = new URL(to, site + path);
    return site + (pathname.endsWith("/") && asMarkdown(pathname) || pathname) + hash;
  };
  const out = [];
  for (const line of body.trim().split("\n")) {
    const put = text => out.push(box ? `> ${text}`.trimEnd() : text);
    if (/^\s*```/.test(line)) { code = !code; put(line); continue; }
    if (code) { put(line); continue; }
    const [, open, name] = /^:::(\w+)(?:\[(.+)\])?$/.exec(line) ?? [];
    if (open) { box = true; out.push(`> **${name ?? NAMES[open]}**`, ">"); continue; }
    if (line === ":::") { box = false; out.push(""); continue; }
    put(line
      .replace(/!\[([^\]]*)\]\(([^)\s]+)(?: "([^"]*)")?\)/g, (_, alt, file, title) => `${file.endsWith(".svg") ? "Drawing" : "Picture"}: ${alt}${title ? ` ${title}` : ""}`)
      .replace(/\]\(([^)\s]+)\)/g, (_, to) => `](${link(to)})`));
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
/** A file of Markdown, or of plain text. Online its type comes from public/_headers, and this one is for `astro dev`. */
export const answer = (text, type = "text/markdown") => new Response(text.trimEnd() + "\n", { headers: { "Content-Type": `${type}; charset=utf-8` } });
