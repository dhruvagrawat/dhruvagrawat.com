# dhruvagrawat.com upgrade plan

Status: **Phase 2 in progress** on branch `upgrade/portfolio` (plan approved 24 Dec 2026; remove the broken admin pieces).
Reviewed commit: `0f76874` (latest `main`, 23 Dec 2026).

## How to run

```bash
pnpm install
pnpm dev            # http://localhost:3000
pnpm build && pnpm start
```

Env vars (all optional; the site builds and renders without them): `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, `RESEND_API_KEY`,
`CRON_SECRET`. There is no `.env.example`.

Main flows: home → projects (cards open a README modal) → writing, photography, travel globe,
music decks → `/tools` (search, then 532 in-browser tools at `/tools/<slug>`) → Secret Santa (emails
via Resend) → `/status` (daily cron check stored in Supabase) → `/godmod` admin.

## Baseline (23 Dec 2026)

| Check | Result |
|---|---|
| `pnpm build` | Passes, 104 s, 1,268 static pages. **But** `typescript.ignoreBuildErrors` and `eslint.ignoreDuringBuilds` are on (`next.config.mjs:4`, `:34`), so the build checks neither. |
| `tsc --noEmit` | **21 errors**: `components/section/hackathons-section.tsx` (18), `app/api/seed/route.ts` (2), `tailwind.config.ts` (1) |
| `pnpm lint` | **Fails to run**: ESLint 10 is installed with no `eslint.config.*` |
| Tests | **None** (no test runner, no test files) |
| `pnpm audit --prod` | **53 vulnerabilities: 3 critical, 26 high**, 22 moderate, 2 low. Criticals are all `next@15.5.9` (unauthenticated RCE); fixed in 15.5.24+, latest 15.5.x is 15.5.31 |
| First-load JS | 103 kB shared. Heaviest: `/` 236 kB, `/travel/[slug]` 181 kB, `/travel` 162 kB, `/secret-santa` 159 kB |
| Home page network | 59 requests, **4.14 MB of video** within 6 s of load (desktop and phone), LCP ~0.3 s locally |
| Mobile (390 px) | Horizontal scroll on `/` (+203 px), `/projects` (+254 px), `/music` (+45 px) |
| axe (WCAG A/AA, 12 pages) | 12 × missing button name (one per page), 89 × colour contrast, 8 × link-in-text-block, 2 × definition-list |
| Console | React hydration error #418 on `/secret-santa` for reduced-motion users |

Screenshots (1440 and 390) were taken of home, projects, about, photography, travel, music, blogs,
tools, status and Secret Santa.

## Findings, by severity

### Critical
1. **Next.js 15.5.9 has known unauthenticated remote code execution and DoS bugs.** `package.json` pins
   `"next": "15.5.9"`. Fixed in 15.5.24 (Aug 2026) and later; 15.5.28 also fixes the sharp/librsvg RCE.
   Bump to 15.5.31 (same minor, low risk). Transitive highs: `postcss`, `ws`, `nanoid`, `sharp`, `lodash`,
   `source-map-js`, `zod`.
2. **Supabase content tables may be writable by anyone (needs checking in the Supabase dashboard).**
   `scripts/setup-database.sql:70-73` leaves `ENABLE ROW LEVEL SECURITY` commented out for recipes, blogs,
   articles and music. The write APIs use the *public* anon key (e.g. `app/api/projects/route.ts:44-46`), and
   the anon key ships in the browser bundle, so if RLS is off on the live database anyone can insert or
   delete rows directly through Supabase's REST API, bypassing `requireAdmin`. I can't see the live database.
   **You need to check** Table Editor → each table → RLS. Changing policies is a schema change, so I won't do it
   without your OK.

### High
3. **No security headers.** `next.config.mjs:15-20` only sets cache headers; there's no `middleware.ts`.
   Missing: `X-Content-Type-Options`, `Referrer-Policy`, frame protection (`frame-ancestors` /
   `X-Frame-Options`), `Permissions-Policy`, and a Content-Security-Policy. The site is almost all static, so a
   static CSP header (not nonces) fits; start in report-only. `Permissions-Policy` must still allow camera,
   microphone and display-capture on `self` for the recorder tools.
4. **Admin panel is half broken.** `/godmod` tabs call `/api/blogs`, `/api/articles` and `/api/recipes`
   (`components/admin/blog-admin.tsx:83`, `article-admin.tsx:83`, `recipe-admin.tsx:103`). Those routes don't
   exist, so the tabs fail. Meanwhile `/api/projects` and `/api/photography` exist with no UI using them; the
   site now reads projects and photos from `content/` files. **Your call:** remove the dead tabs and routes, or rebuild them.
5. **Secret Santa can be used to send email to arbitrary addresses.** `app/api/secret-santa/route.ts:8-20`
   limits 6 draws per IP per hour *per server instance* (memory is lost on cold starts), and each draw can email
   up to 250 people. The origin check (`:23-27`) passes when the `Origin` header is simply left off. Content is
   HTML-escaped (`lib/secret-santa.ts:93`), so it's an abuse/reputation risk for your Resend domain, not XSS.
   Fix without paid services: require a same-site `Origin`, lower per-request recipients, add a global daily cap,
   and optionally a Vercel Firewall rate-limit rule (free tier).
6. **Types and lint are switched off in the build** (`next.config.mjs:4`, `:34`) and lint can't run at all.
   Real type errors are slipping through.
7. **No tests.** Nothing guards the tool catalog, the Secret Santa draw, admin auth or the main pages.

### Medium
8. **Mobile horizontal overflow.** Grid/flex children without `min-width:0`:
   - `/`: the tools shelf search link and the Secret Santa card (`components/summit/sections.tsx`, `ToolsShelf`)
   - `/projects`: featured card `li.md:col-span-2 > article` (`components/project/projects-explorer.tsx`)
   - `/music`: deck header row in `.edm-panel` (`components/music/edm/*`)
9. **Home page downloads ~4 MB of demo video up front.** `components/project/showcase.tsx:30` sets
   `eager={i < 3}`, which makes `LoopVideo` use `preload="auto"` (`components/project/project-media.tsx:44`)
   for clips far below the fold. They should start loading as they near the viewport. This also costs Vercel bandwidth.
10. **Hydration error for reduced-motion users.** `app/secret-santa/page.tsx:83` (and `:920`) return `null` on
    the client when `useReducedMotion()` is true, but the server always renders them. A CSS media query already
    hides the animation (`:253`), so the early return can go.
11. **Accessibility**
    - Theme toggle has no accessible name on every page: `components/mode-toggle.tsx:26`.
    - Contrast failures: category count chips at 2.6:1 (`components/kit/explorer.tsx`, `opacity-60`), project index numbers using the
      project accent colour (`--accent-project`, as low as 1.3:1), and status labels in `emerald-500` and `amber-500` on paper (2.2:1 and 1.9:1)
      on `/status`.
    - Links inside paragraphs rely on colour alone (`/about`, `/photography`).
12. **Admin login has no real rate limit.** `app/api/admin/login/route.ts:9` adds a fixed 600 ms delay only. The
    session token is a static hash of the password (`lib/admin-auth.ts:17-20`), so it never expires on
    the server side and stays valid until the password changes.
13. **Public admin password fallback.** `lib/admin-auth.ts:14` still reads `NEXT_PUBLIC_ADMIN_PASSWORD`. If that
    variable is set in Vercel, the password is in the public JS. **You need to check Vercel and delete it if present** (and
    rotate the password if it was ever set). The code fallback should go.
14. **Write APIs insert the raw request body.** `app/api/projects/route.ts:62`, `photography/[id]`, `music`.
    No validation (zod is installed). Only matters while those routes exist.

### Low
15. Dead code: ~30 unused files (`components/ui/svgs/*` ×19, `components/section/contact-section.tsx`,
    `work-section.tsx`, `components/blog/blog-card.tsx`, `article/article-card.tsx`, `recipe/recipe-grid.tsx`,
    `recipe-carousel.tsx`, `music/music-card.tsx`, `magicui/blur-fade*.tsx`, `admin/admin-tabs.tsx`,
    `ui/avatar.tsx`, `lib/supabase/client.ts`).
16. ~25 unused dependencies (15 `@radix-ui/*`, `cmdk`, `date-fns`, `input-otp`, `react-day-picker`,
    `react-hook-form`, `@hookform/resolvers`, `react-resizable-panels`, `sonner`, `vaul`, `@vercel/analytics`).
    They don't reach the bundle, but they slow installs and widen the audit surface.
17. `HackathonsSection` type errors come from `hackathons: []` being typed `never[]` (`data/resume.tsx:290`).
18. Supabase server client setup is copy-pasted into every API route (8 copies) instead of `lib/supabase/server.ts`.
19. Package name is still `my-v0-project`; no `.env.example`; README doesn't list env vars or scripts.
20. 5 emoji used as icons (🎁 🎅 in the home tools shelf and Secret Santa).

## Research: what strong sites in this category do better

Ideas to adapt, not designs to copy.

- **Brittany Chiang** ([brittanychiang.com](https://brittanychiang.com/)): on desktop, a sticky left column with name, one-line pitch and
  section links; work history reads as a scannable list with tech tags. Your home page is 13,300 px tall on
  desktop and 20,800 px on a phone, so it would gain from an in-page section index.
- **Lee Robinson** (leerob.com): very little JavaScript; writing and work load instantly. A reminder to keep the heavy pieces
  (globe, decks, videos) loading only when needed.
- **Josh W. Comeau** (joshwcomeau.com): small, purposeful hover and press feedback that respects reduced motion.
  Fits your motion rules below.
- **IT Tools** ([it-tools.tech](https://github.com/CorentinTh/it-tools)) and **JellyKit**: favourites and "recently used" for tools,
  plus a keyboard command palette. You already have search and `/`; recents in `localStorage` would be a cheap win.
- Portfolio roundups ([Colorlib 2026](https://colorlib.com/wp/developer-portfolios/), [Elementor](https://elementor.com/blog/best-web-developer-portfolio-examples/))
  agree: say who you are and what you build within one screen, and make the best work one click away.

Docs consulted:
- [Next.js CSP guide](https://nextjs.org/docs/app/guides/content-security-policy): nonces need dynamic rendering, so use a static header for this static site.
- Next.js security releases: [Aug 2026](https://nextjs.org/blog/august-2026-security-release), [Sep 22 2026](https://nextjs.org/blog/nextjs-security-update-september-22-2026), [Oct 2026 OOB](https://thehackernews.com/2026/10/nextjs-ships-out-of-band-patch-for-two.html).

## Design direction

The site already has a clear, human identity: **a Himalayan summit journal**. Paper background, ink-dark
serif display type, mono "camp" kickers, a cold mountain blue accent, and trek photography. That
stays. This is a tightening pass, not a redesign.

- **Tokens.** Write the existing palette, type scale, spacing, radius and motion into one block in `styles/globals.css`:
  - Colour: paper `#f4f0e7`, ink `#16181d`, summit blue `#1f5e96`, and status colours darkened to pass AA on paper.
  - Type: serif display / sans body / mono kicker.
  - Radius: 12 px controls, 16 px cards, full pills. Retire `rounded-3xl` except the dock.
  - Motion: 150 / 220 / 300 ms, ease-out, transform and opacity only.
- **Home.** Add a slim section index (camp names) that appears after the hero; trim repeated stats;
  replace the 🎁 🎅 emoji with drawn icons in the same line style as lucide.
- **Accessibility.** Pass AA everywhere; visible focus rings on every interactive element; underline links in prose.
- **States.** Every async view (status, Secret Santa, tools, admin) gets designed loading, empty and error states.
- **Copy.** Already specific and personal; keep it. Fix only generic UI labels.

Charts: `recharts` is installed but unused. The one place real data helps is **/status**: a 90-day uptime
strip per service and a response-time line from the stored daily checks, with units, tooltips and an
empty state ("No checks recorded yet"). Nothing else needs a chart.

## Checklist

Impact / effort / risk: H = high, M = medium, L = low.

### 1. Critical bugs and security
- [x] Bump `next` and `eslint-config-next` to 15.5.31; refresh lockfile; fix transitive highs via pnpm overrides (H / L / L)
- [x] Add security headers in `next.config.mjs`: nosniff, referrer, frame-ancestors, Permissions-Policy, CSP report-only (H / L / M)
- [x] Secret Santa: require same-site Origin, global daily cap, smaller per-request cap (H / L / L)
- [x] Remove the `NEXT_PUBLIC_ADMIN_PASSWORD` fallback; expiring signed admin session; login attempt limit (M / L / L)
- [x] **Approved 24 Dec:** remove broken admin tabs and orphan `/api/projects`, `/api/photography` (or rebuild them) (M / L / M)
- [ ] **Needs approval:** RLS SQL for content tables (only after you confirm the live state) (H / L / M)
- [x] Validate write-API bodies with zod (M / L / L)
- [x] Fix the reduced-motion hydration error on `/secret-santa` (M / L / L)
- [x] Found during Phase 2: fix hydration error on `/time` (M / L / L)
- [x] Found during Phase 2: fix hydration error on unknown `/tools/<slug>` and `/projects/<slug>` 404s (L / L / L)

### 2. Tests
- [x] Add Vitest with unit tests: Secret Santa parse and derangement, admin auth, tool catalog coverage (every slug has a spec or a link, no duplicates) (H / M / L)
- [x] Add a Playwright smoke suite: main pages load at 1440 and 390 with no console errors or horizontal scroll; tools search; one tool run per category; Secret Santa validation (H / M / L)
- [x] `pnpm test` and `pnpm test:e2e` scripts (M / L / L)

### 3. Performance and cleanup
- [ ] Load home showcase videos when they near the viewport, not on page load (H / L / L)
- [ ] Fix 390 px overflow on `/`, `/projects`, `/music` (H / L / L)
- [ ] Add `eslint.config.mjs` (next core-web-vitals + TS); fix the 21 type errors; turn build checks back on (M / M / M)
- [ ] Delete ~30 unused files and ~25 unused deps (L / L / L)
- [ ] Share one Supabase server helper across API routes (L / L / L)
- [ ] `.env.example`; rename the package (L / L / L)

### 4. Design
- [ ] Token block (colour, type, spacing, radius, motion) and status colours that pass AA (M / M / L)
- [ ] Accessibility pass: theme-toggle label, contrast fixes, link underlines, focus rings (H / L / L)
- [ ] Home: section index after the hero; emoji to icons; trim repetition (M / M / M)
- [ ] Loading, empty and error states for status, Secret Santa and tools (M / M / L)
- [ ] Tools: favourites and recently used (localStorage) (M / L / L)

### 5. Charts and animation
- [ ] `/status`: 90-day uptime strip and response-time chart from real checks, with empty state (M / M / L)
- [ ] Motion tokens applied to hover, press and route transitions; respect reduced motion (L / L / L)

### 6. Docs
- [ ] README: stack, scripts, env vars, content workflow, tools architecture; `CHANGELOG.md` (M / L / L)

## Things only you can do
- Check RLS on each Supabase table (see Critical 2).
- Check Vercel env vars for `NEXT_PUBLIC_ADMIN_PASSWORD`; delete it if present and rotate the admin password.
- Decide on the admin panel (finding 4).
