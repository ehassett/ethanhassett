import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: "ethanhassett",
    compatibilityDate: "2025-05-07",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@astrojs/cloudflare/entrypoints/server",
    workersDev: false,
    previewUrls: true,
    env: {
      MAILGUN_DOMAIN: bindings.text("ethanhassett.com"),
      TURNSTILE_SITE_KEY: bindings.text(
        isPreview ? "0x4AAAAAABNLEpdaRKmabBNe" : "0x4AAAAAABNLN_PugeImZoys",
      ),
      MAILGUN_API_KEY: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
  },
}));
