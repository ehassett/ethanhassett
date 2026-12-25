import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: "ethanhassett",
    compatibilityDate: "2025-05-07",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@astrojs/cloudflare/entrypoints/server",
    workersDev: false,
    previewUrls: true,
    observability: {
      enabled: true,
      logs: {
        headSamplingRate: 1,
        invocationLogs: true,
        persist: true,
      },
      traces: { enabled: false },
    },
    env: {
      MAILGUN_DOMAIN: bindings.text("ethanhassett.com"),
      MAILGUN_ERROR_DETAILS: bindings.text(isPreview ? "enabled" : "disabled"),
      TURNSTILE_SITE_KEY: bindings.text(
        isPreview ? "0x4AAAAAABNLEpdaRKmabBNe" : "0x4AAAAAABNLN_PugeImZoys",
      ),
      MAILGUN_API_KEY: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
  },
}));
