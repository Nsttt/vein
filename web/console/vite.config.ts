/** Builds the page into `dist/client`. scripts/pack.mjs puts that into the program. */
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Few files, with names that stay: each is one constant in the program, and browsers keep none of them.
const output = { assetFileNames: "[name][extname]" };

export default defineConfig({
  base: "/console/",
  build: { assetsInlineLimit: 0 },
  environments: {
    client: { build: { rolldownOptions: { output: { ...output, codeSplitting: false, entryFileNames: "page.js" } } } },
    ssr: { build: { rolldownOptions: { output } } },
  },
  plugins: [
    // There is no Node.js where the page runs. The server that this makes only draws the empty page once, at the end of the build.
    tanstackStart({ srcDirectory: "page", spa: { enabled: true } }),
    react(),
  ],
});
