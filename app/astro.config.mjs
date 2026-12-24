// @ts-check
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

// https://astro.build/config
export default defineConfig({
  site: "https://ethanhassett.com",
  output: "server",
  compressHTML: true,
  session: false,
  adapter: cloudflare({
    imageService: "compile",
  }),
  integrations: [sitemap()],
  vite: {
    plugins: [
      tailwindcss(),
      {
        // Remove once the Cloudflare adapter handles exports in its frontmatter scan.
        name: "fix-astro-frontmatter-scan",
        apply: "serve",
        configEnvironment(name) {
          if (!["astro", "ssr", "prerender"].includes(name)) return;
          return {
            optimizeDeps: {
              rolldownOptions: {
                plugins: [
                  {
                    name: "fix-prerender-export-in-scan",
                    transform(code, id) {
                      if (!id.endsWith(".astro")) return;
                      return code.replace(
                        /^(\s*)export\s+(?=const\s+prerender\s*=)/gm,
                        "$1",
                      );
                    },
                  },
                ],
              },
            },
          };
        },
      },
    ],
  },
});
