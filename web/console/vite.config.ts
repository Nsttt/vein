/** Builds the page into `dist/client`. scripts/pack.mjs puts that into the program. */
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const CONSOLE = "http://127.0.0.1:9898";
// Few files, with names that stay: each is one constant in the program, and browsers keep none of them.
const output = { assetFileNames: "[name][extname]" };

export default defineConfig({
  base: "/console/",
  build: { assetsInlineLimit: 0 },
  // The build asks a server of its own for the empty page, at this address, and `localhost` may mean another one.
  preview: { host: "127.0.0.1" },
  // For `pnpm dev`, with test/mock_console.mjs beside it as the console.
  server: {
    proxy: {
      "^/(api|console/(session|logout|change|user))(/|$)": CONSOLE,
      "/console/login": { target: CONSOLE, bypass: q => q.method === "GET" ? q.url : undefined },
    },
  },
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
