import { unified } from "@astrojs/markdown-remark";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { buildWorker } from "./scripts/offline.mjs";
import { drawings } from "./scripts/drawings.mjs";
import { MOVED } from "./src/data/moved.mjs";
import { SIDEBAR } from "./src/data/sidebar.mjs";

const own = name => `./src/components/docs/${name}.astro`;
const code = {
  name: "vein", type: "dark", colors: { "editor.background": "#181415", "editor.foreground": "#f4f0f0" },
  tokenColors: [
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "#a99c9f" } },
    { scope: ["string", "constant", "support.type.property-name"], settings: { foreground: "#ff97a3" } },
    { scope: ["punctuation"], settings: { foreground: "#b8acae" } },
  ],
};

export default defineConfig({
  site: "https://vein.nstlopez.com",
  trailingSlash: "always",
  // For `astro dev`. Online, public/_redirects does it, which scripts/sources.mjs makes: a page that says "go there" is no redirect to an agent.
  redirects: MOVED,
  build: { redirects: false },
  markdown: { processor: unified({ remarkPlugins: [drawings] }) },
  integrations: [starlight({
    title: "Vein",
    favicon: "/icon.svg",
    disable404Route: true,
    credits: false,
    lastUpdated: true,
    editLink: { baseUrl: "https://github.com/Nsttt/vein/edit/main/web/site/" },
    customCss: ["./src/styles/docs.css"],
    routeMiddleware: "./src/head.ts",
    components: { Header: own("Header"), PageTitle: own("PageTitle"), ThemeProvider: own("ThemeProvider"), ThemeSelect: own("Nothing"), EditLink: own("EditLink"), Sidebar: own("Sidebar") },
    head: [
      { tag: "link", attrs: { rel: "manifest", href: "/docs/manifest.webmanifest" } },
      { tag: "link", attrs: { rel: "apple-touch-icon", href: "/docs/icon-180.png" } },
      { tag: "meta", attrs: { property: "og:image", content: "https://vein.nstlopez.com/og.png" } },
      { tag: "meta", attrs: { name: "theme-color", content: "#0b0a0a" } },
    ],
    sidebar: SIDEBAR.map(([label, folder, pages]) => ({ label, items: pages.map(p => ({ slug: p ? `docs/${folder}/${p}` : `docs/${folder}` })) })),
    expressiveCode: {
      themes: [code], useStarlightDarkModeSwitch: false, useStarlightUiThemeColors: false,
      defaultProps: { frame: "none", overridesByLang: { sh: { wrap: true } } },
      styleOverrides: { borderRadius: ".75rem", borderWidth: "0px", codeFontFamily: "var(--code)", codeFontSize: ".9375rem", codeLineHeight: "1.65", codePaddingInline: "1.125rem", codePaddingBlock: ".9375rem", codeBackground: "#181415" },
    },
  }), { name: "vein-docs-offline", hooks: { "astro:build:done": buildWorker } }],
});
