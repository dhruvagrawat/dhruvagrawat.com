<!-- Snapshot of dhruvagrawat/rolewire@ccr-bdc3cef8-oz2x76:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs rolewire -->
# Rolewire

*New software jobs, as they're posted.*

Find **fresh software jobs** straight from company career pages and the best remote boards, and **track every application** in one place, from the web, your phone or a Chrome extension. There's also a moderated **community board** where members can post jobs.

**[▶ Live: jobsearch.dhruvagrawat.com](https://jobsearch.dhruvagrawat.com)**

<img src="/projects/rolewire/readme/demo-82bd36.mp4" alt="Rolewire: the job feed and landing page" width="100%" />

![Rolewire landing page](/projects/rolewire/readme/landing-3a2ec8.png)

```
apps/
  web/                 Next.js 16: feed, Kanban tracker, profile/filters, community board, admin
  mobile/              Expo (SDK 58, expo-router): feed, tracker, board, profile
  extension/           Chrome MV3 (WXT): one-click save + "already tracked" badge
  runner-node/         Scraper CLI (local + GitHub Actions)
  runner-cloudflare/   Scraper as a Cloudflare Worker with cron triggers
packages/
  core/                Shared types, normalisation, salary/remote/seniority/visa detection, matching
  scrapers/            Source adapters + orchestrator (runs on Node, Workers and Deno)
  db/                  Typed Supabase queries used by all three apps
  hooks/               React Query hooks shared by web + mobile
supabase/
  migrations/          Schema, RLS, RPCs (feed, bootstrap, save-from-URL, ingest, public stats…)
  functions/scrape/    Supabase Edge Function runner
  seed.sql             ~75 starter company boards
  tests/               Migration + RLS behaviour tests (plain Postgres)
brand/                 Name, logo files, palette, type, voice (BRAND.md)
marketing/             Launch posts, SEO plan, launch plan, social images
store/                 Chrome Web Store / App Store / Google Play listings + screenshots
docs/                  architecture.md, runners.md, consistency-audit.md, research/
tools/demo/            Mock Supabase + fixtures + screenshot/asset generators
```

> Internal package names stay `@rolewire/*`. The product name lives in `packages/core/src/brand.ts`.

## Docs

| Doc | What |
| --- | --- |
| [docs/architecture.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/docs/architecture.md) | System design, request budget per screen, caching layers, free-tier capacity, security |
| [docs/runners.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/docs/runners.md) | Scheduling the scraper on GitHub Actions / Cloudflare / Supabase Edge |
| [docs/consistency-audit.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/docs/consistency-audit.md) | Web vs mobile vs extension feature parity, shared conventions, issues fixed |
| [docs/research/competitive-landscape.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/docs/research/competitive-landscape.md) | Huntr, Teal, Simplify, Jobright, hiring.cafe, JobSpy, Apify, and where Rolewire fits |
| [docs/research/avoiding-ai-look.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/docs/research/avoiding-ai-look.md) | **Design direction**: research on why sites look AI-generated, audit of v1, and the rules + libraries the UI follows now |
| [docs/research/ui-libraries.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/docs/research/ui-libraries.md) | Motion, GSAP, Lenis, Magic UI, Aceternity, WebGL: what we used and why |
| [brand/BRAND.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/brand/BRAND.md) | Brand guide + name availability checklist |
| [store/README.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/store/README.md) | Publishing checklist and how to regenerate store art |
| [marketing/README.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/marketing/README.md) | Launch kit |

## What it does

- **Fresh feed:** scrapers pull from Greenhouse, Lever, Ashby and Workable company boards, plus RemoteOK, Remotive, We Work Remotely, Arbeitnow and HN "Who's hiring". Jobs are normalised (remote/hybrid, seniority, salary range, visa sponsorship, countries, tech tags), filtered to software roles, and deduplicated across sources.
- **Your filters:** keywords, exclusions, locations (cities/countries/regions), remote-only, seniority, minimum salary (currency-converted) and visa sponsorship. "New since last visit" badges and *mark all seen*.
- **Tracker:** a Kanban board (Saved → Applied → Interviewing → Offer / Rejected, plus Archived) with drag and drop, coloured tags, notes, ratings and an automatic stage timeline. Changes sync live across devices via Supabase Realtime.
- **Save from anywhere:** the extension or the *Add a job* form saves any URL (LinkedIn, Indeed, careers pages). URLs are canonicalised, so the same posting is recognised later.
- **Community board:** signed-in users submit jobs, admins approve or reject them (edits go back to review), and approved posts are public, SEO-friendly (JSON-LD) and trackable.

## Setup

### 1. Install

```bash
corepack enable          # pnpm 10
pnpm install
```

### 2. Supabase (free tier)

1. Create a project at [supabase.com](https://supabase.com).
2. Link it and create the schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-ref>
   npx supabase db push --include-seed   # runs supabase/migrations, then seed.sql (starter company boards)
   ```
   (Or paste the migration files, then `seed.sql`, into the SQL editor in order.)
3. **Auth → URL configuration:** set *Site URL* to your web URL and add redirect URLs:
   - `http://localhost:3000/auth/callback` (and your production URL + `/auth/callback`)
   - `rolewire://auth/callback` and `exp://**` (mobile)
   - `https://<extension-id>.chromiumapp.org/**` (extension OAuth; the ID is shown on `chrome://extensions`)
4. **Auth → Providers:** enable GitHub and/or Google and paste their client ID/secret (callback URL is `https://<ref>.supabase.co/auth/v1/callback`).
5. **Auth → Email templates → Magic Link:** include `{{ .Token }}` so emails contain the 6-digit code used by the mobile app and extension, e.g.
   `Your code is {{ .Token }} or <a href="https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/{{ .ConfirmationURL }}">click to sign in</a>`.
6. Make yourself admin (SQL editor, after signing in once):
   ```sql
   update profiles set is_admin = true where id = (select id from auth.users where email = 'you@example.com');
   ```

### 3. Environment

Copy `.env.example` and fill in the values from Project Settings → API:

```bash
cp .env.example apps/web/.env.local
cp .env.example apps/mobile/.env
cp .env.example apps/extension/.env
cp .env.example .env                  # for `pnpm scrape` (needs SUPABASE_SERVICE_ROLE_KEY)
```

The anon key is safe in clients (RLS protects data). The **service role key** is only for runners. Never put it in a client app.

### 4. Run

```bash
pnpm dev:web                    # http://localhost:3000
pnpm dev:mobile                 # Expo: press i / a / w, or scan the QR with Expo Go
pnpm dev:extension              # opens Chrome with the extension loaded (hot reload)
pnpm scrape --dry-run           # try the scrapers without a database
pnpm scrape                     # fill your database
```

Load the production extension: `pnpm --filter @rolewire/extension build`, then `chrome://extensions` → Developer mode → *Load unpacked* → `apps/extension/.output/chrome-mv3`.

### 5. Schedule the scraper

See [docs/runners.md](https://github.com/dhruvagrawat/rolewire/blob/ccr-bdc3cef8-oz2x76/docs/runners.md): GitHub Actions (recommended), Cloudflare Worker or Supabase Edge Function + pg_cron.

## Deploying

- **Web:** Vercel (set root to `apps/web`, add the `NEXT_PUBLIC_*` env vars), or any Node host.
- **Mobile:** `npx eas-cli build` from `apps/mobile` (EAS free tier), or keep using Expo Go during development.
- **Extension:** `pnpm --filter @rolewire/extension zip` produces a zip for the Chrome Web Store (or keep it unpacked while the project is private).

## Development

```bash
pnpm typecheck                  # all packages
pnpm test                       # core, scrapers, extension extractors
supabase/tests/run.sh           # migrations + RLS + RPC behaviour on a throwaway Postgres
node tools/demo/filter-check.mjs http://localhost:3000   # clicks every feed + landing filter in a real browser (against the mock)
```

### Data model

| Table | Purpose |
| --- | --- |
| `jobs` | Every posting (scraped, community, or saved from a URL). Unique on `(source, source_job_id)`; `fingerprint` links duplicates across sources; `url_key` is the canonical URL. |
| `user_jobs` | Your tracked copy: stage, position (Kanban order), tags, notes, rating, applied date. |
| `stage_events` | Stage history, written by a trigger. |
| `user_tags` | Tag colours. |
| `search_preferences` | Feed filters. |
| `job_dismissals` | Jobs hidden from your feed. |
| `public_posts` | Community posts. A trigger forces `pending` for non-admins, and approval mirrors the post into `jobs`. |
| `source_boards`, `scraper_settings`, `scrape_runs` | Scraper configuration and logs (admin only). |

Key RPCs: `feed_jobs` (filters, dedupe, "is new", tracked state), `save_external_job`, `tracked_by_url_keys`, `tracker_stats`, `rename_tag`, plus the service-role-only `ingest_jobs`, `boards_due`, `record_board_results`, `deactivate_stale_jobs`.
