import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "effect-days-2026",
    compatibilityDate: "2026-11-23",
    observability: { enabled: true },
    assets: { notFoundHandling: "single-page-application" },
  },
});
