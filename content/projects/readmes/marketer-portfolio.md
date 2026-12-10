<!-- Snapshot of dhruvagrawat/Client-portfolio@ccr-d8701a0a-ezpus3:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs marketer-portfolio -->
# Performance marketer portfolio (with a paid audit)

A bold, playful **personal portfolio for a freelance performance marketer** (Meta, Google & TikTok ads), built with **Next.js + Tailwind CSS + Motion + Lenis**. Emails via **Resend**, and a fixed-price **Ad Account Audit** sold online with **Stripe Checkout**.
Results-first: case studies with animated before → after numbers, count-up stats and a platforms grid. One switch (`playful: false`) calms the design down.
Bouncy type mixed with *italic serif* accents and hand-drawn circles, draggable stickers, a shuffle-able card stack, marquees, tilted service cards, floating phones, buttery smooth scrolling and a footer that changes color on every page.
It's built so it **rarely needs a developer**: all text, projects and settings live in `src/content/`.

> 📘 **Looking after the site?** Read **[MAINTENANCE.md](https://github.com/dhruvagrawat/Client-portfolio/blob/ccr-d8701a0a-ezpus3/MAINTENANCE.md)**: step-by-step guides for adding case studies, images, the audit price, FAQs, emails (Resend), payments (Stripe), SEO, colors, a launch checklist and troubleshooting.
>
> 🎨 **Colors?** See **[PALETTE.md](https://github.com/dhruvagrawat/Client-portfolio/blob/ccr-d8701a0a-ezpus3/PALETTE.md)** (quiet-luxury palette with contrast ratings).
>
> 🧭 **Why it looks like this?** See **[DESIGN-NOTES.md](https://github.com/dhruvagrawat/Client-portfolio/blob/ccr-d8701a0a-ezpus3/DESIGN-NOTES.md)**: the client brief, the three reference sites and what we took from each.

All names, clients and numbers are **placeholders** ("Jordan Avery", "Glow Theory"…). Replace them with the real profile before launch.

---

## Quick start

```bash
npm install
npm run dev        # → http://localhost:3000
```

| Command         | What it does                         |
| --------------- | ------------------------------------ |
| `npm run dev`   | Local preview with live reload       |
| `npm run build` | Production build (run before deploy) |
| `npm run start` | Serve the production build           |
| `npm run lint`  | Check the code                       |

Requires Node.js 20+ (22 recommended).

---

## What's included

### Pages
| Page | Highlights |
| ---- | ---------- |
| **Home** `/` | 17 sections you can switch on/off and reorder from one list (see below) |
| **Results** `/work` | Case-study grid with animated **filter buttons** by channel |
| **Case study** `/work/[slug]` | Client / industry / channels / spend / duration, challenge → what I did → result, **animated before/after metric bars**, client quote, audit nudge, "Where to next?" |
| **Services** `/services` | Sticky jump links, press band, alternating service blocks with deliverables, 6-step process, full FAQ, booking CTA |
| **About** `/about` | Portrait & intro, stats, story, **experience timeline + certifications**, principles, platforms, services, clients |
| **Audit** `/audit` | The paid service: price card, what's included, how it works, fit / not-fit, guarantee, FAQ, **Buy button → Stripe Checkout** |
| **Thank you** `/audit/success` | Greets the buyer by name (from Stripe), next steps, book-a-call button (hidden from Google) |
| **Contact** `/contact` | Form sent with **Resend** (project type + budget pickers, auto-reply, spam protection), book-a-call & WhatsApp, email, office & socials, FAQ |
| **Privacy / Terms** | Simple legal pages driven by `legal.ts` |
| **404** | A playful "Oops!" page |

### Homepage sections
`hero` (headline + 2 CTAs, draggable stickers, or a video hero) · `marquee` · `stats` · `workStack` (drag-to-shuffle case-study cards) · `work` · `platforms` (ad platforms & tools) · `scrollType` · `serviceCards` · `services` · `auditPromo` (price + buy button) · `offers` · `social` (phones with ads she scaled) · `showreel` (video intro) · `clients` · `about` · `testimonials` · `press` · `faq` · `follow`

Turn them on/off and reorder them in `src/content/home.ts` → `homeSections`.

### Everywhere
- **Headline markers** in content: `*serif*`, `~circled~`, `==highlighted==`
- Floating **pill nav** that hides while scrolling down, project dropdown, WhatsApp button, full-screen mobile menu
- **Footer**: giant "Let's talk!", spinning badge, **newsletter (Resend contacts)**, address + map, social icons, legal links, giant wordmark, checkerboard edge. Color changes per page.
- Floating **chat bubble** with WhatsApp / email / book-a-call
- **Smooth scrolling** (Lenis), soft page transitions, blob **cursor** (desktop only)
- **Icons** by name everywhere (react-icons: Lucide + brand icons)

### SEO
- Per-page titles, descriptions, **canonical URLs**, Open Graph + Twitter cards
- **Auto-generated branded share images** for every page and case study (built at build time)
- **Structured data** (JSON-LD): business/organization with address, website, services, FAQ, case studies, breadcrumbs, about/contact pages
- `sitemap.xml`, `robots.txt`, web app manifest, favicon/SVG/Apple icons, theme color
- Google Search Console verification field, semantic headings, alt text, self-hosted fonts

### Accessibility & performance
- Respects **reduced-motion** settings: smooth scrolling, big animations and the custom cursor switch off
- Keyboard friendly: skip link, Esc closes menus, native `<details>` FAQ, `aria` states on filters/toggles
- Every page and share image is **pre-rendered** at build time: fast, cheap to host, no database. Only the forms run on the server.

---

## Content files

| File | Controls |
| ---- | -------- |
| `src/content/site.ts` | Name, domain, **SEO**, contact, WhatsApp, booking link, address, socials, nav, footer, chat bubble |
| `src/content/home.ts` | Homepage text + section order |
| `src/content/projects.ts` | Case studies |
| `src/content/services.ts` | Services + process steps |
| `src/content/about.ts` | Intro, portrait, story, experience, principles, certifications |
| `src/content/audit.ts` | The paid audit: price, inclusions, steps, FAQ, thank-you text |
| `src/content/proof.ts` | Clients, press/awards, testimonials, stats |
| `src/content/faq.ts` | FAQ |
| `src/content/contact.ts` | Contact page text, form options |
| `src/content/legal.ts` | Privacy & terms |

Colors are chosen **by name** (`cobalt`, `navy`, `sand`, `linen`, `mist`, `clay`, `chestnut`, `ink`, `cream`; see [PALETTE.md](https://github.com/dhruvagrawat/Client-portfolio/blob/ccr-d8701a0a-ezpus3/PALETTE.md)), icons too (`icon: "rocket"`). Change the actual colors at the top of `src/app/globals.css`; icons live in `src/lib/icons.tsx`.

---

## Payments (Stripe)

The audit is sold with **Stripe Checkout** (hosted, so no card data touches the site). Full setup: [MAINTENANCE.md §7](https://github.com/dhruvagrawat/Client-portfolio/blob/ccr-d8701a0a-ezpus3/MAINTENANCE.md#7-payments-with-stripe-the-paid-audit).

| Variable | Purpose | Without it |
| -------- | ------- | ---------- |
| `STRIPE_SECRET_KEY` | Turns on checkout | "Buy" goes to the contact form with the audit pre-selected |
| `STRIPE_WEBHOOK_SECRET` | Verifies `/api/stripe/webhook` → order emails | Payments still work; no order emails |
| `STRIPE_PRICE_ID` | Charge a Price from your Stripe catalog | Uses `price` from `audit.ts` |
| `STRIPE_AUTOMATIC_TAX` | Stripe Tax for VAT | No automatic tax |

Checkout: server action `src/app/audit/actions.ts` (custom fields for website + platform, promo codes, tax IDs, automatic invoice). Webhook: `src/app/api/stripe/webhook/route.ts` (signature-verified, emails via Resend with idempotency keys so retries never duplicate).

## Emails (Resend)

Contact form and newsletter run as **Server Actions** (`src/app/actions.ts`) using [Resend](https://resend.com) (`src/lib/email.ts`).
Copy `.env.example` to `.env.local` for local work, or add the variables in your host's dashboard. Full setup steps are in [MAINTENANCE.md §6](https://github.com/dhruvagrawat/Client-portfolio/blob/ccr-d8701a0a-ezpus3/MAINTENANCE.md#6-emails-with-resend-contact-form--newsletter).

| Variable | Purpose | Without it |
| -------- | ------- | ---------- |
| `RESEND_API_KEY` | Turns on sending | Forms open the visitor's email app (nothing breaks) |
| `EMAIL_FROM` | Sender on your verified domain | Uses `onboarding@resend.dev` (testing only) |
| `CONTACT_TO_EMAIL` | Inbox for enquiries | `email` from `site.ts` |
| `RESEND_SEGMENT_ID` | Newsletter segment | Contacts are added without a segment |
| `CONTACT_AUTO_REPLY` | `false` disables the visitor confirmation email | Auto-reply on |

Includes server-side validation, a honeypot field, a simple rate limit, reply-to set to the visitor, and branded HTML + plain-text emails.

---

## Project structure

```
src/
├── app/                     # Pages (each folder = a URL)
│   ├── page.tsx             # Home (section registry)
│   ├── actions.ts           # Server actions: contact form + newsletter (Resend)
│   ├── audit/               # /audit page, /audit/success, checkout server action (Stripe)
│   ├── api/stripe/webhook/  # Stripe webhook → order emails
│   ├── opengraph-image.tsx  # Share images (one per page, + per case study)
│   ├── sitemap.ts · robots.ts · manifest.ts · icon.svg · apple-icon.png · favicon.ico
│   ├── work/                # /work and /work/[slug]
│   ├── services/ about/ contact/ privacy/ terms/
│   ├── layout.tsx           # Fonts, SEO defaults, nav, footer, chat, cursor
│   ├── template.tsx         # Page transition
│   └── globals.css          # Colors, fonts, base styles
├── components/
│   ├── sections/            # Hero, WorkStack, Platforms, ServiceCards, AuditPromo, SocialPhones, Services, Testimonials, Faq, Proof, HomeExtras
│   ├── MetricBars · BuyButton (Stripe) · …
│   ├── BouncyText · Marks (serif/circle/highlight) · Stickers · Marquee · ScrollType · Reveal · CheckerStrip
│   ├── ProjectCard · ProjectArt · WorkFilter · Video · StatCounter
│   ├── Nav · Footer · ChatWidget · Newsletter · ContactForm · ContactLinks
│   └── Cursor · PageHeader · LegalPage · JsonLd · Providers (Lenis + MotionConfig)
├── assets/fonts/            # TTFs used only for share images (OFL licensed)
├── content/                 # ✏️ All words & settings
└── lib/                     # colors · icons · marks · seo · og · email · stripe · links · address
```

### Reusable playful bits
```tsx
<BouncyText text="Hello *there* ~you!~" />
<h2><Rich text="Kind ==words==" /></h2>
<Icon name="rocket" />
<Marquee items={["One", "Two"]} color="sand" tilt={-2} />
<Draggable className="top-10 right-10 h-24 w-24"><Star /></Draggable>
<SpinBadge text="New!" className="h-32 w-32" />
<Reveal rotate={-2}>…anything…</Reveal>
<Video src="https://youtu.be/…" title="Reel" />
<CtaBand title="Let's go" text="…" />
```
Add `data-cursor="View"` (any word) to an element and the cursor shows that word on hover.

---

## Deploying

**[Vercel](https://vercel.com/new)** is the easiest: import the GitHub repo and click Deploy. It then redeploys on every commit and makes a preview link for every branch.
Netlify, Cloudflare Pages or any Node host work too (`npm run build`, then `npm run start`).

---

## Tech notes for developers

- Next.js 16 (App Router, Cache Components) with **Turbopack**. This version differs from older Next.js; the bundled docs in `node_modules/next/dist/docs/` are the reference (see `AGENTS.md`).
- Tailwind CSS v4: theme tokens live in `@theme` in `globals.css`; there is no `tailwind.config`.
- Animations use `motion` (`motion/react`). `<MotionConfig reducedMotion="user">` wraps the app. Smooth scroll is Lenis (`lenis/react`), disabled for reduced motion; scroll-linked effects read scroll directly (no extra springs) so they stay in sync.
- **Performance rules (keep these when adding animations):** prefer CSS for anything that plays on load or on scroll (`.bounce-letter`, `.reveal`, `.fade-up`, `.page-in`, scroll-driven `.scroll-slide-*` in `globals.css`); animate only `transform` and `opacity` (never `width`, `top`, `clip-path`); give Motion full `transform: "..."` strings so it can hand animations to the GPU; keep pointer-only effects (tilt, cursor) off touch devices. Lenis is disabled on touch devices. The mobile menu closes on tap, before the next page loads.
- One easing language: `--ease-out-expo` for entrances, `--ease-bounce` (Tailwind default transition curve) for hovers.
- Share images use `next/og` with fonts loaded through a `"use cache"` helper so they're prerendered.
- Fonts: Bricolage Grotesque, Instrument Serif, Caveat (Google Fonts, SIL Open Font License).
- Content is plain typed TypeScript objects, so typos in content are caught at build time. To move to a CMS later (Sanity, Contentful, Keystatic…), replace the exports in `src/content/` with fetches; components don't need to change.
