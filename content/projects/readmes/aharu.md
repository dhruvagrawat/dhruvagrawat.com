<!-- Snapshot of dhruvagrawat/dietshealth@claude/dietician-web-app-1p57rw:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs aharu -->
<div align="center">

<img src="/projects/aharu/readme/icon-c7b603.svg" width="64" alt="Aharu logo" />

# Aharu

**Personalised Indian diet plans by dietitian Diksha Agrawat — website, client onboarding and practice dashboard in one monorepo.**

Next.js 16 · React 19 · Tailwind CSS 4 · shadcn/ui · Motion · Supabase · Resend · Turborepo

<img src="/projects/aharu/readme/home-scroll-aabf06.mp4" width="760" alt="Scrolling through the homepage" />

</div>

---

## Contents

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Testing mode (no login)](#testing-mode-no-login)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [Going live](#going-live)
- [Content & SEO](#content--seo)
- [Design notes](#design-notes)
- [Scripts](#scripts)

---

## What it does

| For clients | For Diksha (dashboard) | For search & discovery |
|---|---|---|
| Google sign-in, then a short profile (name, email, phone) — no OTP | Pipeline overview: new → intake submitted → payment → active | 53 cited articles authored by Diksha |
| 9-step intake form built for Indian diets: veg / Jain / sattvic / non-veg, fasting days, regional cuisine, allergies, routine, 24-hour recall | Every intake answer, with BMI / BMR / daily calories worked out (ICMR-NIN 2020) | 12 local pages ("dietitian in Mumbai" …) |
| Autosave, confirmation email, account page with shared plans | **7 ready-made AI prompts** built from each client's answers — copy into any AI chatbot | 22 free calculators, each with FAQs |
| Printable diet charts | Diet chart builder → branded, printer-friendly A4 (daily or weekly) | JSON-LD schema, sitemap, `robots.txt`, `llms.txt`, OG images |
| Enquiry form (no phone numbers shown anywhere) | Email composer with live preview: payment (UPI + link), booking, plan ready, check-in, reminder, custom | Indian-standard formulas: Asian BMI, ICMR-NIN BMR & PAL, Hammond IBW |

---

## Screenshots

### Website

| Homepage | Programs |
|---|---|
| <img src="/projects/aharu/readme/home-hero-fa7f45.webp" alt="Homepage hero" /> | <img src="/projects/aharu/readme/programs-95d3c5.webp" alt="Programs" /> |
| **Program page** | **About** |
| <img src="/projects/aharu/readme/program-page-67ab3c.webp" alt="PCOS program page" /> | <img src="/projects/aharu/readme/about-6ae108.webp" alt="About Diksha" /> |
| **Journal** | **Article** |
| <img src="/projects/aharu/readme/journal-6aac3d.webp" alt="Journal" /> | <img src="/projects/aharu/readme/article-c2e06a.webp" alt="Article page" /> |

<details>
<summary><b>Full homepage (click to expand)</b></summary>
<img src="/projects/aharu/readme/home-full-15e9d9.webp" alt="Full homepage" />
</details>

### Free tools

| Tools with predictive search | Ideal body weight (Hammond) | Water intake (by age) |
|---|---|---|
| <img src="/projects/aharu/readme/tools-d8b472.png" alt="Tools index" /> | <img src="/projects/aharu/readme/tool-ideal-weight-73b684.png" alt="Ideal weight calculator" /> | <img src="/projects/aharu/readme/tool-water-d02602.png" alt="Water intake calculator" /> |

### Client onboarding

<img src="/projects/aharu/readme/intake-flow-59f9db.mp4" width="760" alt="Filling the intake form" />

| Profile step | Enquiry form |
|---|---|
| <img src="/projects/aharu/readme/onboarding-profile-16d8e0.png" alt="Onboarding profile" /> | <img src="/projects/aharu/readme/contact-2850ca.png" alt="Contact form" /> |

### Dashboard

<img src="/projects/aharu/readme/dashboard-tour-dc45dd.mp4" width="760" alt="Dashboard walkthrough" />

| Overview | Clients |
|---|---|
| <img src="/projects/aharu/readme/dashboard-overview-1670e1.png" alt="Dashboard overview" /> | <img src="/projects/aharu/readme/dashboard-clients-0b2c2a.png" alt="Client list" /> |
| **Intake answers** | **AI prompt studio** |
| <img src="/projects/aharu/readme/dashboard-client-intake-817797.png" alt="Intake answers" /> | <img src="/projects/aharu/readme/dashboard-client-ai-98a307.png" alt="AI prompts" /> |
| **Diet chart builder** | **Email composer** |
| <img src="/projects/aharu/readme/dashboard-client-plan-324fbb.png" alt="Diet chart builder" /> | <img src="/projects/aharu/readme/dashboard-client-email-311f3a.png" alt="Email composer" /> |
| **Printable diet chart (A4)** | **Email templates** |
| <img src="/projects/aharu/readme/diet-chart-print-fae356.png" alt="Printable diet chart" /> | <img src="/projects/aharu/readme/email-templates-9f4d51.png" alt="Email templates" /> |

### Mobile

| Home | Calculator | Program |
|---|---|---|
| <img src="/projects/aharu/readme/mobile-home-284637.png" width="260" alt="Mobile home" /> | <img src="/projects/aharu/readme/mobile-tool-f3026a.png" width="260" alt="Mobile calculator" /> | <img src="/projects/aharu/readme/mobile-program-4d4e6d.webp" width="260" alt="Mobile program" /> |

---

## Quick start

Requirements: **Node 20+** and **pnpm 10** (`corepack enable` gives you the right pnpm).

```bash
git clone https://github.com/dhruvagrawat/dietshealth.git
cd dietshealth
pnpm install
cp apps/web/.env.example apps/web/.env.local   # then fill it in — see below
pnpm --filter @dietshealth/web dev              # http://localhost:3000
```

The quickest way to try everything is **testing mode**: set `DEMO_MODE=true` in `apps/web/.env.local` and restart.

---

## Testing mode (no login)

`DEMO_MODE=true` turns the site into a self-contained test environment:

- **Intake form and enquiry form work without Google login.** Each browser gets an anonymous ID cookie.
- **`/dashboard` opens without logging in** — there's a *Dashboard* link in the header and a dark "Testing mode" bar at the top of every page.
- Data is saved to **`apps/web/.demo-data/db.json`** (git-ignored) — no Supabase needed. It's pre-filled with fictional sample clients, a diet plan and enquiries.
- **Reset test data** in the top bar restores the sample data.
- Emails are logged and skipped unless `RESEND_API_KEY` is set.

Try it:

1. Open **Try the intake form** → fill the profile → go through the 9 steps → submit.
2. Open **Dashboard** → your submission is at the top of *Latest intakes*.
3. Open the client → try *AI prompts*, build a *Diet chart*, click *Print / PDF*, preview emails in *Send email*.

> ⚠️ **Never enable `DEMO_MODE` on the public production site** — it opens the dashboard to anyone. On Vercel, if you want a shareable test link, set it only for **Preview** deployments. (Test data on Vercel lives in `/tmp` and resets on each deploy.)

---

## Environment variables

`apps/web/.env.local` (local) and Vercel → *Settings → Environment Variables* (production):

| Variable | Required | What it is |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | recommended | Public URL, e.g. `https://aharu.quadcydle.com` (later `https://aharu.in`). Falls back to the Vercel URL. |
| `NEXT_PUBLIC_SUPABASE_URL` | for real data | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | for real data | The **publishable** key |
| `SUPABASE_SERVICE_ROLE_KEY` | for real data | The **secret** key — server-only, never expose |
| `ADMIN_EMAILS` | yes | Comma-separated Google emails allowed into `/dashboard` |
| `ADMIN_NOTIFY_EMAIL` | optional | Where new-intake / enquiry alerts go (defaults to first admin) |
| `RESEND_API_KEY` | for email | From resend.com after verifying your domain |
| `RESEND_FROM`, `RESEND_REPLY_TO` | optional | e.g. `Diksha Agrawat <hello@aharu.in>` |
| `DEMO_MODE` | optional | `true` = testing mode (see above). Default `false`. |

---

## Project structure

```
dietshealth/
├── apps/
│   ├── web/                     Next.js 16 app (App Router)
│   │   ├── src/app/(site)/      Public pages: home, programs, tools, blog, cities, about, contact
│   │   ├── src/app/(app)/       Login, onboarding (intake form), client account
│   │   ├── src/app/dashboard/   Diksha's dashboard (admin only)
│   │   ├── src/components/      UI (shadcn/ui), site sections, tools, onboarding, dashboard
│   │   ├── src/content/blog/    53 Markdown articles
│   │   ├── src/emails/          React Email templates
│   │   ├── src/lib/             Site config, SEO, tools, programs, cities, Supabase, demo store
│   │   └── public/images/       Food photography (credits in CREDITS.md)
│   └── mobile/                  Reserved for a future Expo app
├── packages/
│   ├── shared/                  Intake schema (zod), Indian option lists, ICMR-NIN maths, AI prompt builder
│   └── db/                      Supabase SQL migration, RLS policies, seed
└── docs/screenshots/            README images and GIFs
```

The brand name, author details, email and UPI ID all live in **`apps/web/src/lib/site.ts`** — change them there and they update everywhere (pages, emails, schema, print).

---

## Going live

1. **Supabase**
   - Create a project. In *SQL Editor*, run `packages/db/supabase/migrations/20261130000000_init.sql`.
   - Run `insert into public.admin_emails (email) values ('her-google-email@gmail.com');` with her real Google email.
   - *Authentication → Providers → Google*: paste the Client ID and Secret (step 2).
   - *Authentication → URL Configuration*: set the Site URL and add `https://<your-site>/auth/callback` and `http://localhost:3000/auth/callback`.
2. **Google Cloud Console**
   - Create a project. Configure the OAuth consent screen as *External*, then **Publish** it.
   - Create an OAuth client of type *Web application*.
   - Authorised JavaScript origins: your site and `http://localhost:3000`.
   - Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
3. **Resend** — verify your domain, then add `RESEND_API_KEY`.
4. **Vercel** — import the repo, set **Root Directory = `apps/web`**, add the env vars above (`DEMO_MODE` off), deploy.
5. **Before launch** — in `site.ts` fill the real email, UPI ID and city, add Diksha's photo, pick the final brand name, and set up a Google Business Profile.

---

## Content & SEO

- **Articles**: add `apps/web/src/content/blog/<slug>.md` with front-matter (`title`, `description`, `category`, `tags`, `keyword`, `date`). End with `## FAQs` (`### Question` + answer) and `## Sources` (Markdown links) — they render automatically and feed the FAQ / citation schema.
- **Calculators** follow Indian standards, with references on each page:
  - BMI: Asian cut-offs (Lim et al., 2017).
  - BMR and daily calories: ICMR-NIN 2020 (FAO/WHO/UNU equations minus 5% + 5%, with PAL 1.4 / 1.8 / 2.3).
  - Ideal body weight: Hammond (2000).
  - Water: Banerjee (2025), by age group.
  - Waist: Indian cut-offs (Misra et al., 2009).
  - Salt and sugar: ICMR-NIN 2024.
- **Technical SEO**: per-page metadata and canonicals; JSON-LD (MedicalBusiness, Person, Service, BlogPosting, FAQPage, BreadcrumbList, WebApplication); `sitemap.xml`; `robots.txt`, which explicitly welcomes AI crawlers; `/llms.txt`; dynamic OG images.

---

## Design notes

- **Type**: Source Serif 4 for headings and Hanken Grotesk for body text.
- **Colour**: a deep peacock-teal brand colour with turmeric, tomato and leafy-green food accents on warm cream.
- **Imagery**: real, bright food photography (Unsplash licence, credited in `public/images/CREDITS.md`).
- **Motion** (Motion + Lenis):
  - a layered hero collage drifting at different speeds as you scroll
  - an auto-scrolling food strip that pauses on hover
  - count-up stats
  - a "how it works" section whose photo changes as each step scrolls into view
  - photo parallax
  - All motion is disabled for visitors who prefer reduced motion.
- **Components**: shadcn/ui on Radix (accordion, sheet menu, tabs).
- **Print and email**: the diet chart prints in black and grey only (logo excepted), and the emails use a single-column layout with no emoji.

---

## Scripts

```bash
pnpm --filter @dietshealth/web dev         # dev server
pnpm --filter @dietshealth/web build       # production build
pnpm --filter @dietshealth/web lint        # eslint
pnpm --filter @dietshealth/web typecheck   # tsc --noEmit
```

---

<sub>Content on the site is educational and not medical advice. Consultations focus on diet and lifestyle change and work alongside a doctor's care.</sub>
