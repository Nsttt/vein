// Where `cf deploy dist` puts the site: files only, on a domain of its own. The account is that of the `personal` profile.
import { defineConfig } from "cf/config";

export default defineConfig({
  worker: { name: "vein-site", compatibilityDate: "2026-11-20", domains: ["vein.nstlopez.com"], workersDev: false, assets: { notFoundHandling: "404-page" } },
});
