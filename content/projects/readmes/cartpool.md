<!-- Snapshot of dhruvagrawat/cartpool@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs cartpool -->
# Cart Pool

Shopify app that lets shoppers **share carts**, **fill one cart together** and
**save carts for later**, plus the **scheduled sales** and **volume discounts**
that make buying together worth it.

**[▶ Live site](https://cartpool-one.vercel.app)**

<img src="/projects/cartpool/readme/demo-82bd36.mp4" alt="Cart Pool marketing site" width="100%" />

| | |
| --- | --- |
| Status | v0.1 — first draft, ready for dev-store testing |
| Stack | Shopify React Router app · Drizzle + Supabase Postgres · Shopify Functions · Next.js + Nextra site |

## Repository layout

```
apps/
  shopify-app/   the Shopify app (admin, storefront API, theme extension, Function)
  web/           marketing site + public docs (Next.js)
docs/            engineering docs — how to run, test, deploy
context/         research, product decisions, company records (not code)
```

## Quick start

```bash
npm run install:all          # installs both apps
# then follow docs/getting-started.md (Supabase + Shopify CLI)
npm run dev:app              # Shopify app with tunnel
npm run dev:web              # website on http://localhost:3100
npm run check                # all checks for both apps
```

## Read next

- [docs/getting-started.md](https://github.com/dhruvagrawat/cartpool/blob/main/docs/getting-started.md): setup + test checklist
- [docs/architecture.md](https://github.com/dhruvagrawat/cartpool/blob/main/docs/architecture.md): how it fits together
- [context/README.md](https://github.com/dhruvagrawat/cartpool/blob/main/context/README.md): research, scope and decisions
