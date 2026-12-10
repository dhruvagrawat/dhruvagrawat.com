<!-- Snapshot of dhruvagrawat/argos@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs argos -->
<div align="center">

# Argos

**Precision additive manufacturing, on the web.**

A production e-commerce platform for a 3D printing business — instant geometry-based
quoting, a storefront, customer accounts with private model storage, and a full
operations dashboard.

An open-source project by [Quadcycle](https://quadcycle.com).

**[▶ Live: argos.dhruvagrawat.com](https://argos.dhruvagrawat.com)**

<img src="/projects/argos/readme/demo-82bd36.mp4" alt="Argos storefront" width="100%" />

</div>

---

## What this is

Most print shops make you email an STL into a void and wait a day for a number.
Argos puts the quoting engine in the browser: it parses your mesh, computes real
solid volume, and prices it against actual material and machine rates — live, as
you change options.

### Features

**Storefront**
- Interactive 3D landing page (react-three-fiber) with a print-in-progress scene
- Product catalogue with categories, filtering and sorting
- Service pages, portfolio case studies, and full policy pages
- Dark-first theme with a genuine light mode, fully responsive

**Instant quote engine**
- Drag-and-drop **STL / OBJ / 3MF** parsing, entirely client-side
- Exact solid-volume measurement via the divergence theorem
- Live 3D preview with an orbit camera and build-volume envelope
- Material, colour, layer height, infill, finish, scale and quantity — price updates on every change
- Volume discounts, minimum part pricing, and build-volume overflow detection

**Accounts**
- Google OAuth via Supabase Auth
- **3 stored models per account** (quota enforced by a database trigger, not just the UI)
- Saved quotes with 30-day price locks
- Server-side cart that follows the user across devices
- Order tracking with a live production timeline

**Checkout**
- Zone-based shipping calculator (PIN-code matching, weight tiers, free-shipping thresholds)
- Express delivery option, GST calculation
- Payments deliberately stubbed behind a provider interface — see [Payments](#payments)

**Content & SEO**
- File-based blog (`src/content/blog/*.md`) with a dependency-free Markdown renderer
- JSON-LD throughout: Organization/LocalBusiness, WebSite, Product, Article, FAQ, BreadcrumbList
- Generated `sitemap.xml` and `robots.txt`, with AI crawlers explicitly allowed
- Regional targeting for Delhi NCR, serving all India
- Web Share API with WhatsApp fallback on posts, orders and quotes

**Customer support**
- Ticketing with threaded conversations — **guests can open tickets without an account**
- Transactional email via [Resend](https://resend.com): confirmations, agent replies, order updates
- Canned replies with `{{name}}` / `{{reference}}` / `{{order_ref}}` substitution
- Internal notes that are never shown to the customer or emailed
- Status pipeline, priority triage, and first-response-time tracking
- Email delivery log, so a silent failure is visible rather than lost

**Admin dashboard**
- Orders with one-click production status transitions and tracking
- Support inbox with unread badges and one-click resolve
- Quote review with manual price overrides visible to the customer
- Product CRUD, material rate editing, shipping zone rates
- Customer management including per-account model quotas
- Inquiry pipeline, and live site settings (pricing, branding, support, marketplace badges)

---

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, RSC, Server Actions) |
| Language | TypeScript, strict |
| Database | Supabase Postgres with Row Level Security on every table |
| Auth | Supabase Auth — Google OAuth |
| Email | Resend (optional — the app degrades gracefully without it) |
| Analytics | Vercel Analytics + Speed Insights, optional GA4 |
| Storage | Supabase Storage — private per-user model bucket |
| Styling | Tailwind CSS v4 with a token-based design system |
| Animation | Framer Motion |
| 3D | three.js / react-three-fiber / drei |
| Hosting | Vercel (free tier compatible) |

No separate backend service. Route Handlers and Server Actions cover everything,
which is what keeps it deployable on Vercel's free tier.

---

## Getting started

### 1. Install

```bash
git clone https://github.com/dhruvagrawat/argos.git
cd argos
npm install
```

### 2. Create a Supabase project

At [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**.
Pick a region near your customers (`ap-south-1` for India).

### 3. Run the migrations

In the Supabase dashboard, open **SQL Editor** and run these three files in order:

1. `supabase/migrations/0001_init.sql` — schema, RLS policies, triggers
2. `supabase/migrations/0002_storage.sql` — storage buckets and their policies
3. `supabase/migrations/0003_seed.sql` — materials, services, products, shipping zones
4. `supabase/migrations/0004_support.sql` — tickets, messages, canned replies, email log
5. `supabase/migrations/0005_support_seed.sql` — canned replies and support settings
6. `supabase/migrations/0006_shop_expansion.sql` — more categories, products and reviews
7. `supabase/migrations/0007_capabilities.sql` — fulfilment modes and per-material build volumes

**Or paste [`supabase/SETUP_ALL.sql`](https://github.com/dhruvagrawat/argos/blob/main/supabase/SETUP_ALL.sql) into the SQL Editor
in one go** — it is all seven bundled and made safely re-runnable. See
[supabase/README.md](https://github.com/dhruvagrawat/argos/blob/main/supabase/README.md).

Or with the Supabase CLI:

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

### 4. Enable Google sign-in

**Google Cloud Console** → create an OAuth 2.0 Client ID (Web application):

- Authorised JavaScript origins: `http://localhost:3000`
- Authorised redirect URI: `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`

Then in Supabase → **Authentication → Providers → Google**, paste the client ID
and secret and enable it.

Under **Authentication → URL Configuration**, set the Site URL to
`http://localhost:3000` and add `http://localhost:3000/**` to the redirect allow-list.

### 5. Environment

```bash
cp .env.example .env.local
```

Fill it in from **Project Settings → API**:

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` `public` key |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key — **server-only, never expose** |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` in development |
| `ADMIN_EMAILS` | Comma-separated emails auto-granted admin |
| `RESEND_API_KEY` | Optional — [resend.com/api-keys](https://resend.com/api-keys) |
| `EMAIL_FROM` | Optional — an address on your Resend-verified domain |

### 6. Run

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000). Sign in with a Google account whose
email is in `ADMIN_EMAILS`, and `/admin` unlocks.

---

## Deploying to Vercel

1. Push to GitHub and import the repo at [vercel.com/new](https://vercel.com/new).
2. Add all the environment variables from `.env.local`, setting
   `NEXT_PUBLIC_SITE_URL` to your production URL.
3. Deploy.
4. Go back to Supabase → **Authentication → URL Configuration** and add your
   production URL as the Site URL plus `https://your-domain.com/**` to the
   redirect list. Add the production origin in Google Cloud Console too.

Everything here fits inside Vercel's Hobby tier and Supabase's free tier.

---

## Email

Support and order email runs through [Resend](https://resend.com). It is
**optional**: without `RESEND_API_KEY` and `EMAIL_FROM` the whole app still
works, and every send is recorded as `skipped` in **Admin → Email log** so it is
obvious what would have gone out.

To turn it on:

1. Sign up at [resend.com](https://resend.com) and verify your sending domain.
2. Create an API key and set `RESEND_API_KEY`.
3. Set `EMAIL_FROM` to an address on that domain, e.g. `Argos Support <support@yourdomain.com>`.

Templates live in [`src/lib/email/templates.ts`](https://github.com/dhruvagrawat/argos/blob/main/src/lib/email/templates.ts) —
hand-written HTML with inline styles, because email clients have no useful CSS
support. Each one also returns a plain-text part.

Sends are fire-and-forget: a slow SMTP hop never makes a customer wait on a
checkout or a support reply.

## Fulfilment model

The site only instantly quotes what can actually be produced in-house. Today
that is **PLA and PETG on a Bambu Lab A1 Mini, 180 × 180 × 180 mm**.

Materials carry a `fulfilment` mode:

- `in_house` — instant quote, instant checkout
- `on_request` — browsable and indicatively priced, but routed to a manual
  enquiry rather than checkout
- `unavailable` — hidden

The configurator sorts in-house materials first, resolves the build envelope
per material, and swaps the checkout button for a "Request a firm quote" action
on anything brokered. Promote a material from **Admin → Materials** when you add
a machine — no deploy needed.

## Payments

**No payment provider is wired up.** This is deliberate and the flow is complete
without one: orders are placed, land in `awaiting_payment`, and the team follows
up with a payment link. The admin dashboard has a one-click **Mark as paid**.

To go live, implement the `PaymentProvider` interface in
[`src/lib/payments/provider.ts`](https://github.com/dhruvagrawat/argos/blob/main/src/lib/payments/provider.ts), register it in
`getProvider()`, and set `PAYMENT_PROVIDER` in the environment. Checkout already
calls through the interface, so nothing else needs to change.

---

## Architecture notes

**Money is integer paise, everywhere.** Never floats. `formatINR()` divides by
100 only at the point of display.

**Pricing is recomputed server-side.** The browser calculates a quote for
responsiveness, but `/api/quotes` and `/api/orders` recompute every figure from
catalogue rates before anything is persisted. A client-supplied total is never
trusted.

**RLS is the security boundary.** Every table has policies; the app talks to
Supabase as the signed-in user. The service-role client exists but is used only
in the auth callback for profile reconciliation.

**Quotas are enforced in the database.** The 3-model limit is a `BEFORE INSERT`
trigger, so it holds even if the API were bypassed entirely.

**Mesh parsing is client-side.** Parsing 50 MB meshes on a serverless function
is not viable, so geometry is measured in the browser and treated as declared —
verified by hand before printing. The UI says so, and flags non-watertight meshes.

### Layout

```
src/
├── app/
│   ├── (marketing)/     Public storefront
│   ├── (app)/           Customer dashboard (auth required)
│   ├── (auth)/          Sign-in
│   ├── admin/           Operations dashboard (admin required)
│   ├── api/             Route handlers
│   └── auth/            OAuth callback
├── components/          UI primitives, sections, 3D scenes
├── lib/
│   ├── quote/           engine.ts (pricing) · mesh.ts (STL/OBJ/3MF parsing)
│   ├── supabase/        client · server · admin · proxy
│   ├── payments/        Provider abstraction
│   └── admin-actions.ts Server Actions
└── proxy.ts             Session refresh + route gating
supabase/migrations/     Schema, storage, seed
```

---

## Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm run check      # typecheck + lint
```

---

## Licence

MIT — see [LICENSE](https://github.com/dhruvagrawat/argos/blob/main/LICENSE).
