import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { GROUPS, PAGES } from "./scripts/docs.mjs";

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
  // Pages that were cut into smaller ones.
  redirects: { "/docs/more/": "/docs/" },
  integrations: [starlight({
    title: "Vein",
    favicon: "/icon.svg",
    disable404Route: true,
    credits: false,
    // Or a note in there is not one: Starlight looks only into src/content/docs by itself.
    markdown: { processedDirs: ["./.docs/"] },
    customCss: ["./src/styles/docs.css"],
    components: { Header: own("Header"), PageTitle: own("PageTitle"), ThemeProvider: own("ThemeProvider"), ThemeSelect: own("Nothing"), MobileMenuFooter: own("MobileMenuFooter") },
    head: [
      { tag: "meta", attrs: { property: "og:image", content: "https://vein.nstlopez.com/og.png" } },
      { tag: "meta", attrs: { name: "theme-color", content: "#0b0a0a" } },
    ],
    sidebar: GROUPS.map(label => ({ label, items: PAGES.filter(p => p.group === label).map(p => ({ slug: `docs/${p.id}` })) })),
    expressiveCode: {
      themes: [code], useStarlightDarkModeSwitch: false, useStarlightUiThemeColors: false,
      defaultProps: { frame: "none", overridesByLang: { sh: { wrap: true } } },
      styleOverrides: { borderRadius: ".75rem", borderWidth: "0px", codeFontFamily: "var(--code)", codeFontSize: ".9375rem", codeLineHeight: "1.65", codePaddingInline: "1.125rem", codePaddingBlock: ".9375rem", codeBackground: "#181415" },
    },
  })],
});
