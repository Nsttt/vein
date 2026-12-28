# The site: vein.nstlopez.com

A home page with the real engine in it, a page for downloads, one about security, and the docs. [Astro](https://astro.build) makes plain
files of it, with [Starlight](https://starlight.astro.build) for the docs, and Cloudflare serves them.

```sh
cd site
pnpm install
pnpm dev                                  # while you work on it. The search needs a build
pnpm build && pnpm preview                # what gets deployed, on a port that it prints
pnpm test                                 # the links between the docs and the repository, the tree, and all links of the last build
BASE=http://localhost:4321 pnpm drive     # uses the built site as a visitor does. Needs Chrome
pnpm run deploy                           # builds, and puts it online
```

**The docs** are in `src/content/docs/docs/`, a file for each page, and this is the only place where they are written. A folder is a part of the menu and of the address, and
`src/data/sidebar.mjs` has the order. They are for people who use Vein.
What is for people who work on it stays in `docs/` of the repository, and the site links there. The packages bring these pages too, so `packaging/linux/docs.sh` has to understand what they use:
Markdown, notes such as `:::note`, and links such as `/docs/start/install/`.

**A release.** Put its version into `src/data/release.json`. The addresses of the files follow from it. While `out` is `false` there, the pages
say that the version is on its way. Cloudflare takes files of up to 25 MiB here.
`compose.yaml` is made by `scripts/sources.mjs` of the one in `packaging/container`, with the image of that version in `ghcr.io/nsttt/vein`. A release pushes it.
Put the site online only once anybody can fetch that image: `docs/RELEASING.md` says how to make it public.

**Pull requests** get a site of their own. Cloudflare is connected to the repository, builds each push to a branch that changes the site, and names the address in a comment. It is on
`workers.dev`, and search engines leave it out. The settings are at Cloudflare, under *Builds* of the Worker `vein-site`.

**`main`** has such a site too, always at the same address: https://main-vein-site.nstsh.workers.dev. Each merge that changes the site renews it. It can be ahead of the last release.

**The site itself** goes with a release, so it tells of nothing that nobody can install yet. A merge does not change it: `pnpm run deploy` does that, as the last step in `docs/RELEASING.md`.

**What pages may load** is in `public/_headers`: files of the site, and the Web Analytics that Cloudflare adds to all sites of the domain.

**The engine** is the module in `web/demo/index.html`, which `web/demo/build.sh` makes. `scripts/sources.mjs` takes it out of there.

**The tree** on the home page: `src/scripts/grow.ts` grows it around the words, `resin.ts` draws it, and `hero.ts` lets the engine's packets
run through it. `scripts/shots.mjs` takes pictures of all pages. Its picture `og` is `public/og.png`, for links that people share.

The site speaks of Vein as a product, so it has no sentences about audits. A test looks for them.

The look is a cast of blood vessels, in the manner of the site of [Blood](https://blood-lang.org). No code or font of it is in here.
