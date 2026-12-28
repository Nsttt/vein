# The site: vein.nstlopez.com

A home page with the real engine in it, a page for downloads, one about security, and the docs. [Astro](https://astro.build) makes plain
files of it, with [Starlight](https://starlight.astro.build) for the docs, and Cloudflare serves them.

```sh
cd site
pnpm install
pnpm dev                                  # while you work on it. The search needs a build
pnpm build && pnpm preview                # what gets deployed, on a port that it prints
pnpm test                                 # the cutting of the docs, the tree, and all links of the last build
BASE=http://localhost:4321 pnpm drive     # uses the built site as a visitor does. Needs Chrome
pnpm run deploy                           # builds, and puts it online
```

**The docs come from the repo.** `scripts/docs.mjs` makes them from `docs/` at each build, and says which file makes which page. A note there, such as
`> [!WARNING]`, becomes one of Starlight's. The menu follows from that list. Change the text there and not here. When a section or a sentence that it needs is gone, the build stops and names it.

**A release.** Put its version into `src/data/release.json`. The addresses of the files follow from it. While `out` is `false` there, the pages
say that the version is on its way. Cloudflare takes files of up to 25 MiB here.
`compose.yaml` is made by `scripts/sources.mjs` of the one in `packaging/container`, with the image of that version in `ghcr.io/nsttt/vein`. A release pushes it.
Put the site online only once anybody can fetch that image: `docs/RELEASING.md` says how to make it public.

**What pages may load** is in `public/_headers`: files of the site, and the Web Analytics that Cloudflare adds to all sites of the domain.

**The engine** is the module in `web/demo/index.html`, which `web/demo/build.sh` makes. `scripts/sources.mjs` takes it out of there.

**The tree** on the home page: `src/scripts/grow.ts` grows it around the words, `resin.ts` draws it, and `hero.ts` lets the engine's packets
run through it. `scripts/shots.mjs` takes pictures of all pages. Its picture `og` is `public/og.png`, for links that people share.

The site speaks of Vein as a product, so sentences of `docs/` about audits stay out. `docs.mjs` names each one, and a test looks for them.

The look is a cast of blood vessels, in the manner of the site of [Blood](https://blood-lang.org). No code or font of it is in here.
