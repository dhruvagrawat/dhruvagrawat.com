<!-- Snapshot of dhruvagrawat/quadcydle.com@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs quadcydle -->
# Quadcydle.com

The Quadcydle studio website — Next.js 14 (app router), Tailwind CSS, Framer Motion and Lenis smooth scrolling.

**[▶ Live: quadcydle.com](https://quadcydle.com)**

<img src="/projects/quadcydle/readme/demo-82bd36.mp4" alt="Quadcydle home page" width="100%" />

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

## Editing content

Almost everything the site says lives in **`lib/site.ts`**:

| What | Where |
| --- | --- |
| Company name, tagline, email, reply times, socials, "booking" badge | `site` |
| Top navigation | `nav` |
| The four pillars (Build / Host / Run / Grow) and every service in them | `pillars` |
| Homepage process ("the quad cycle") | `process` |
| Homepage manifesto paragraph | `manifesto` |
| Case studies (homepage shows the first four) | `caseStudies` |
| Support response times | `urgencyLevels` |

Add a service to a pillar and it appears in the header mega-menu, footer, homepage, services page and contact form automatically.

Each service's detail page is `app/(site)/services/<slug>/page.tsx`, which passes its copy, pricing and FAQ into the shared `components/services/ServicePage.tsx` template. Blog posts live in `lib/blog/posts/`.

## Design system

- **Colours** — `tailwind.config.js`: `ink` (background), `bone` (text), `ember` (accent) plus one colour per pillar.
- **Type** — Inter Tight (sans), Instrument Serif (italic accents), JetBrains Mono (labels), loaded in `app/(site)/layout.tsx`. In any `SplitReveal`/`PageHero` title, wrap a word in `*asterisks*` to set it in the italic serif.
- **Motion** — reusable pieces in `components/motion/`: `SplitReveal`, `Reveal`, `ScrollText`, `Parallax`, `Marquee`, `Magnetic`, `Counter`, the custom `Cursor` (add `data-cursor="Label"` to any element), `Preloader` (first visit per session) and `SmoothScroll`.
- Everything respects `prefers-reduced-motion`.

## Free tools (`/tools`)

| Tool | How it works |
| --- | --- |
| Website Speed Test | Calls Google PageSpeed Insights from the visitor's browser (`components/tools/speed-test.tsx`) |
| SEO Checker | Our API route `app/api/seo-check` fetches the page server-side (with SSRF protection in `lib/server/safe-fetch.ts`) and analyses it (`lib/tools/seo-analyze.ts`) |
| Google & Social Preview | Runs entirely in the browser |
| Website Cost Calculator | Runs in the browser; prices live at the top of `components/tools/cost-calculator.tsx` — keep them in line with the service pages |

**Recommended:** create a free PageSpeed Insights API key (Google Cloud Console → APIs & Services → enable "PageSpeed Insights API" → Credentials → API key, restricted to HTTP referrer `quadcydle.com/*`) and set it as the environment variable `NEXT_PUBLIC_PAGESPEED_API_KEY` in your hosting project. Without it the speed test uses Google's shared anonymous quota, which is often exhausted.

## Forms

The contact and support forms have no backend yet: submitting opens the visitor's email app with a pre-filled brief addressed to `site.email`. To collect submissions server-side, swap the `submit` handler in `components/contact-form.tsx` / `components/support-form.tsx` for a POST to your form service or an API route.
