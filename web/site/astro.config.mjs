import { unified } from "@astrojs/markdown-remark";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { drawings } from "./scripts/drawings.mjs";
import { SIDEBAR } from "./src/data/sidebar.mjs";

const own = name => `./src/components/docs/${name}.astro`;
/** Code in the colours of the site. */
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
  // Where the pages of the first site were. The last three are for people who work on Vein, and are read in the repository.
  redirects: {
    "/docs/install/": "/docs/start/install/",
    "/docs/first-network/": "/docs/start/first-network/",
    "/docs/laptop-to-server/": "/docs/start/laptop-to-server/",
    "/docs/app/": "/docs/machine/app/",
    "/docs/android/": "/docs/machine/android/",
    "/docs/console/": "/docs/network/console/",
    "/docs/bridge/": "/docs/reach/bridge/",
    "/docs/what-a-heart-learns/": "/docs/hearts/what-a-heart-learns/",
    "/docs/from-zerotier/": "/docs/reference/from-zerotier/",
    "/docs/commands/": "/docs/reference/commands/",
    "/docs/api/": "/docs/reference/api/",
    "/docs/how-it-works/": "/docs/inside/how-it-works/",
    "/docs/try/": "/docs/inside/try/",
    "/docs/more/": "/docs/",
    "/docs/protocol/": "https://github.com/Nsttt/vein/blob/main/docs/SPEC.md",
    "/docs/certificates/": "https://github.com/Nsttt/vein/blob/main/docs/CERTIFICATES.md",
    "/docs/testing/": "https://github.com/Nsttt/vein/blob/main/docs/TESTING.md",
  },
  markdown: { processor: unified({ remarkPlugins: [drawings] }) },
  integrations: [starlight({
    title: "Vein",
    favicon: "/icon.svg",
    disable404Route: true,
    credits: false,
    lastUpdated: true,
    editLink: { baseUrl: "https://github.com/Nsttt/vein/edit/main/web/site/" },
    customCss: ["./src/styles/docs.css"],
    components: { Header: own("Header"), PageTitle: own("PageTitle"), ThemeProvider: own("ThemeProvider"), ThemeSelect: own("Nothing"), MobileMenuFooter: own("MobileMenuFooter") },
    head: [
      { tag: "meta", attrs: { property: "og:image", content: "https://vein.nstlopez.com/og.png" } },
      { tag: "meta", attrs: { name: "theme-color", content: "#0b0a0a" } },
    ],
    sidebar: SIDEBAR.map(([label, folder, pages]) => ({ label, items: pages.map(p => ({ slug: p ? `docs/${folder}/${p}` : `docs/${folder}` })) })),
    expressiveCode: {
      themes: [code], useStarlightDarkModeSwitch: false, useStarlightUiThemeColors: false,
      defaultProps: { frame: "none", overridesByLang: { sh: { wrap: true } } },
      styleOverrides: { borderRadius: ".75rem", borderWidth: "0px", codeFontFamily: "var(--code)", codeFontSize: ".9375rem", codeLineHeight: "1.65", codePaddingInline: "1.125rem", codePaddingBlock: ".9375rem", codeBackground: "#181415" },
    },
  })],
});
