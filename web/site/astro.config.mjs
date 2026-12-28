import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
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
  // One that was cut into smaller ones, and those that are for people who work on Vein.
  redirects: {
    "/docs/more/": "/docs/",
    "/docs/protocol/": "https://github.com/Nsttt/vein/blob/main/docs/SPEC.md",
    "/docs/certificates/": "https://github.com/Nsttt/vein/blob/main/docs/CERTIFICATES.md",
    "/docs/testing/": "https://github.com/Nsttt/vein/blob/main/docs/TESTING.md",
  },
  integrations: [starlight({
    title: "Vein",
    favicon: "/icon.svg",
    disable404Route: true,
    credits: false,
    customCss: ["./src/styles/docs.css"],
    components: { Header: own("Header"), PageTitle: own("PageTitle"), ThemeProvider: own("ThemeProvider"), ThemeSelect: own("Nothing"), MobileMenuFooter: own("MobileMenuFooter") },
    head: [
      { tag: "meta", attrs: { property: "og:image", content: "https://vein.nstlopez.com/og.png" } },
      { tag: "meta", attrs: { name: "theme-color", content: "#0b0a0a" } },
    ],
    sidebar: SIDEBAR.map(([label, pages]) => ({ label, items: pages.map(p => ({ slug: `docs/${p}` })) })),
    expressiveCode: {
      themes: [code], useStarlightDarkModeSwitch: false, useStarlightUiThemeColors: false,
      defaultProps: { frame: "none", overridesByLang: { sh: { wrap: true } } },
      styleOverrides: { borderRadius: ".75rem", borderWidth: "0px", codeFontFamily: "var(--code)", codeFontSize: ".9375rem", codeLineHeight: "1.65", codePaddingInline: "1.125rem", codePaddingBlock: ".9375rem", codeBackground: "#181415" },
    },
  })],
});
