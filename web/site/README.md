# The site: vein.nstlopez.com

A home page with the real engine in it, a page for downloads, one with prompts for AI agents, and the docs. [Astro](https://astro.build) makes plain
files of it, with [Starlight](https://starlight.astro.build) for the docs, and Cloudflare serves them.

```sh
cd web/site
pnpm install
pnpm dev                                  # while you work on it. The search needs a build
pnpm build && pnpm preview                # what gets deployed, on a port that it prints
pnpm test                                 # the links between the docs and the repository, the tree, and all links of the last build
BASE=http://localhost:4321 pnpm drive     # uses the built site as a visitor does. Needs Chrome
pnpm run deploy                           # builds, and puts it online by hand, if the release is out
```

**The docs** are in `src/content/docs/docs/`, a file for each page, and this is the only place where they are written. A folder is a part of the menu and of the address, and
`src/data/sidebar.mjs` has the order. They are for people who use Vein.
What is for people who work on it stays in `docs/` of the repository, and the site links there. The packages bring these pages too, so `packaging/linux/docs.sh` has to understand what they use:
Markdown, notes such as `:::note`, and links such as `/docs/start/install/`.

**Offline reading.** Open `/docs/` over HTTPS or on localhost and use the browser's install command. Open **Vein Docs** once while online
to save the articles, screenshots and search index. Downloads, installers and Markdown exports require a connection.

`pnpm sources` renders the launcher icons from the console SVG. After Starlight builds the search index, `scripts/offline.mjs` writes
`/docs/sw.js` with the file list and a version derived from the contents. Installation or a standalone launch registers the worker.
It tries the network first and keeps the previous offline copy until the update finishes and the old tabs close.
Use `pnpm build` and `pnpm preview` to test it. The development server skips registration.

**A release.** The pull request of the release puts its version into `src/data/release.json`. The addresses of the files follow from it. While `out` is `false` there, the pages
say that the version is on its way. Cloudflare takes files of up to 25 MiB here.
`compose.yaml` is made by `scripts/sources.mjs` of the one in `packaging/container`, with the image of that version in `ghcr.io/nsttt/vein`. A release pushes it.
`scripts/released.mjs` has `pnpm run deploy` refuse until the release is signed and published and anybody can fetch that image. `docs/RELEASING.md` says how to make it public.

**Pull requests** get a site of their own. Cloudflare is connected to the repository, builds each push to a branch that changes the site, and names the address in a comment. It is on
`workers.dev`, and search engines leave it out. The settings are at Cloudflare, under *Builds* of the Worker `vein-site`.

**`main`** has such a site too, always at the same address: https://main-vein-site.nstsh.workers.dev. Each merge that changes the site renews it. It can be ahead of the last release.

**The site itself** goes with a release, so it tells of nothing that nobody can install yet. A merge does not change it: once a release and its image are out, `image.yml` has Cloudflare build `main`, and
`scripts/online.mjs` puts what has the tag of the release online. [RELEASING.md](../../docs/RELEASING.md#the-site) says how that works and how it is set up.

**For AI agents** each page of the docs, the home page, the downloads and the prompts are there as Markdown too, at their address with `index.md` behind it. `/llms.txt` lists them, and `/llms-full.txt` has all docs
in one file. The build makes all of that from the pages, so there is nothing to write twice: `src/data/agents.mjs` turns a page into Markdown that anybody can read, and `src/data/llms.ts` makes the
lists. Each HTML page says where its Markdown is, in its head and in a line that only agents get to see. `public/robots.txt` lets everybody in, and says that search, answers and training are all fine.
`src/skill/SKILL.md` is a skill for agents that work on somebody's machine. It is written by hand, and
each command in it has to be in the docs. `src/data/prompts.mjs` has the prompts of `/agents/`, which people copy for their agent. The same goes for the commands in them. `test/agents.test.mjs` keeps this together.

Some agents ask for a page with `Accept: text/markdown` instead, and browsers get HTML at the same address. Files alone cannot tell the two apart, so a URL rewrite rule of Cloudflare gives agents the
`index.md` of the page. It is in `markdown-rule.json`, and belongs to the domain. `pnpm run deploy` has `scripts/rule.mjs` make or change it once the files are online, and look whether both get what they asked
for. The builds at Cloudflare may not change it, and only look. So after a change to the rule, run it by hand once the site is online. The addresses on `workers.dev` are on another domain and do not have it.

```sh
node scripts/rule.mjs --profile personal --validate-only      # has Cloudflare look at the rule, and changes nothing
```

Cloudflare's own *Markdown for Agents* would do the same out of the HTML, but needs a paid plan. A Worker in front would count each page against a limit, and `cf deploy dist` takes no site that has one.

To see how agents fare with the site: `npx afdocs check https://vein.nstlopez.com/docs/`, or https://isitagentready.com.

**Addresses that moved** are in `src/data/moved.mjs`. `scripts/sources.mjs` makes `public/_redirects` of it, so Cloudflare answers with a 301. `astro preview` does not know that file.

**What pages may load** is in `public/_headers`: files of the site, and the Web Analytics that Cloudflare adds to all sites of the domain.

**The engine** is the module in `web/demo/index.html`, which `web/demo/build.sh` makes. `scripts/sources.mjs` takes it out of there.

**The tree** on the home page: `src/scripts/grow.ts` grows it around the words, `resin.ts` draws it, and `hero.ts` lets the engine's packets
run through it. `scripts/shots.mjs` takes pictures of all pages. Its picture `og` is `public/og.png`, for links that people share.

The site speaks of Vein as a product, so it has no sentences about audits. A test looks for them.

The look is a cast of blood vessels, in the manner of the site of [Blood](https://blood-lang.org). No code or font of it is in here.
