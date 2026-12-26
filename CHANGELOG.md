# Changelog

All notable changes to dhruvagrawat.com. Newest first.

## Unreleased: upgrade/portfolio

### Security
- Next.js 15.5.9 → 15.5.31 and eslint-config-next to match. Fixes 3 critical (unauthenticated remote code execution) and 13 high advisories. pnpm overrides pin patched postcss, nanoid, source-map-js, ws, lodash, semver and sharp; zod moves to v4. `pnpm audit --prod` goes from 53 findings to 0.
- Security headers on every response: nosniff, SAMEORIGIN framing, strict-origin referrer, HSTS, and a Permissions-Policy that keeps camera, mic and screen capture for the recorder tools. A minimal CSP (frame-ancestors, base-uri, object-src, form-action) is enforced; the full CSP ships report-only and produced no violations across 23 pages.
- Secret Santa: requests without a same-site Origin are refused, a group is capped at 100 people (was 250), and the draw API now limits emails per IP per day and per instance per day, on top of 6 draws per IP per hour. The limiter moved to `lib/rate-limit.ts`.
- Admin login reads only the server-side `ADMIN_PASSWORD` (the `NEXT_PUBLIC_ADMIN_PASSWORD` fallback, which would ship the password to every browser, is gone). The session cookie is now `<expiry>.<HMAC>`, checked in constant time and expiring after 12 hours on the server too; the login route refuses cross-site requests and locks an IP out for 15 minutes after 10 wrong passwords.
- `POST /api/music` and `PUT /api/music/[id]` validate bodies with zod: unknown columns are dropped, slugs are normalised, lengths are capped and only http(s) or site-relative URLs are accepted.

### Fixed
- `/secret-santa` no longer throws React hydration error #418 for visitors who prefer reduced motion; the snow is hidden with CSS instead of being removed in JavaScript. The form's people limit matches the new server cap of 100.
- `/time` no longer throws a hydration error: the clock renders after the page loads, with a same-sized placeholder and the page heading in the server HTML.
- Unknown `/tools/<slug>` and `/projects/<slug>` URLs still return 404 but no longer throw a hydration error.
- No more sideways scrolling on phones: `/` (tools and Secret Santa cards), `/projects` (lead project cards) and `/music` (DJ booth panels) were 30 to 250 px wider than a 390 px screen.
- `tsc --noEmit` passes (21 errors before): `DATA.hackathons` has a real type, and the unused Tailwind 3 config file is gone (Tailwind 4 reads its config from CSS).
- `pnpm lint` works again (it crashed with no config): ESLint 9 with the Next.js core-web-vitals and TypeScript rules, 0 errors (90 on first run). Production builds now fail on type or lint errors instead of skipping both. Fixed along the way: four internal links that forced full page reloads now use client navigation, unescaped quotes in JSX, and `let` that should be `const`.

### Removed
- Admin tabs for recipes, blogs and articles (they called `/api/recipes`, `/api/blogs` and `/api/articles`, which never existed), the "coming soon" photo and project tabs, unused `admin-tabs.tsx`, the `/seed` page and `/api/seed`, and the unused `/api/projects`, `/api/projects/[id]` and `/api/photography/[id]` routes. Those pages read from `content/`, so nothing visible changes. `/godmod` now opens straight into the music library, the only table still edited there. `GET /api/photography` stays.
- 22 unused component files (11 unused brand SVGs, old blog, article, recipe, contact, work and music cards, avatar, blur-fade, the browser Supabase client) and 25 unused dependencies (react-hook-form, 15 Radix packages, cmdk, date-fns, sonner, vaul and others). Nothing imported them.

### Added
- Tests. `pnpm test` runs 41 Vitest unit tests: Secret Santa input checks, the draw (no one draws themselves, every arrangement possible), email HTML escaping, admin sessions, the rate limiter, the music schema, and a catalog check that imports every tool module and confirms all 532 tool pages have an implementation. `pnpm test:e2e` runs a Playwright smoke suite against a production build at 1440 px and 390 px: 14 main pages load with no errors or sideways scroll, unknown URLs 404, tool search works, four tools run end to end, and Secret Santa blocks a draw that is too small without calling the API. `pnpm typecheck` runs tsc.
- `.env.example` listing every environment variable the code reads, what it's for and which ones are public. The package is renamed from `my-v0-project` to `dhruvagrawat-com`.

### Performance
- The homepage no longer downloads project videos on load: 4.14 MB of video before, 0 now (55 requests at 1440 px, down from 59). Videos start loading when they scroll into view, as they already did elsewhere; posters still show immediately.

### Changed
- Music API routes share one Supabase service client (`lib/supabase/server.ts`) that fails with a clear message when Supabase isn't configured; the old unused helper there read variable names nothing sets.
