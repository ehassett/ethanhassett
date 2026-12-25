# ethanhassett.com

[![Release](https://github.com/ehassett/ethanhassett/actions/workflows/release.yml/badge.svg)](https://github.com/ehassett/ethanhassett/actions/workflows/release.yml)

Repo for https://ethanhassett.com

# Contents

- [ethanhassett.com](#ethanhassettcom)
- [Contents](#contents)
- [Development](#development)
- [Deployment](#deployment)
  - [Infrastructure](#infrastructure)

# Development

- Follow [conventional commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) for commits _and_ PR titles.
- For IaC changes, follow [the Terraform best practices](https://www.terraform-best-practices.com) as close as possible.
- Make sure any app code changes also include a version bump, following [Semantic Versioning](https://semver.org).
- Use Node.js 26.15.1 from [`app/.tool-versions`](./app/.tool-versions). [The build version file](./app/.node-version) mirrors this pin for Workers Builds, and CI checks that they match.

Install dependencies:

```sh
cd app
npm ci
```

For local contact form testing, define these secrets in `app/.dev.vars`:

- `MAILGUN_API_KEY`
- `TURNSTILE_SECRET_KEY`

Run `npm run dev` for Astro's local Workers runtime with hot reload. The default URL is http://localhost:4321.

```sh
npm run types         # Generate runtime and binding declarations
npm run check         # Generate types, check Astro, and run TypeScript 7
npm run build         # Check and build the Worker
npm run preview       # Preview the built Worker locally
npm run test:server   # Build and test the Worker with mocked providers
npm run test:cypress  # Run Cypress tests against the local dev server
```

`npm run preview` is local-only. `npm run deploy` builds and publishes production; `npm run deploy:preview` builds and publishes a Preview named after the current branch. Run `npm run check` before either deploy command. Preview builds use their own Turnstile site key. Both deploy commands require Cloudflare authentication.

Generated bindings are ignored by git and regenerated before development and builds. `bindings.secret()` declares secret names so CI can generate types without live secret values.

Astro Check uses the TypeScript 6 compatibility API alongside the TypeScript 7 compiler. The Astro language server and converter are pinned to working versions because the latest converter fails to initialize. Astro's formatter remains at 0.14.1 because the latest v1 formatter does not yet work with published Tailwind class sorting; the changelog's 0.14.2 fallback is not published.

# Deployment

The deployment process follows [GitHub Flow](https://githubflow.github.io). Version 2.x.x targets Cloudflare Workers, not Pages. GitHub Actions performs PR checks and creates releases; [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) owns application deployment and branch previews.

Workers Builds uses `app` as its root directory, `npm run check` as its build command, `npm run deploy` as its production deploy command, and `npm run deploy:preview` as its Preview command. Each deploy command builds for its target after the checks pass.

## Infrastructure

The [site infrastructure](./infrastructure/) is managed via OpenTofu. Its version is pinned in [`infrastructure/.tool-versions`](./infrastructure/.tool-versions).

DNS records are configured through the `dns_records` variable.
