import type { ComponentType } from "react"
import { PROJECT_CATEGORIES, type ProjectMeta } from "@/content/types"

/* ── How to add or edit a project ─────────────────────────────────────────────
   This list is the ONLY place projects live: the home page, /projects,
   /projects/<slug>, the About page, the 1999 page and llms.txt all read it.

   1. Add an entry below. slug, title, description, technologies and category are
      required; every other field (see ProjectMeta in content/types.ts) is optional
      and simply doesn't show when empty.
   2. `featured: true` puts it on the home page (in list order).
   3. Screenshots: put them in public/projects/<slug>/ and set coverImage / galleryUrls.
      Projects without one get a generated poster in their accent colour.
   4. Private GitHub repo? Keep githubUrl and set `repoPrivate: true`: the button
      shows a lock. A fork? Set `forkOf` to credit the original.
   5. Want a fully custom page section (a demo, a chart, anything React)?
      Create content/projects/<slug>.tsx with a default export and register it in
      `projectExtras` below. It renders under the write-up on /projects/<slug>.
   ──────────────────────────────────────────────────────────────────────────── */
const GH = "https://github.com/dhruvagrawat"

export const allProjects: ProjectMeta[] = [
  /* ───────────── Products ───────────── */
  {
    slug: "ferry",
    title: "Ferry",
    category: "products",
    featured: true,
    year: "2026",
    startDate: "2026-12-23",
    status: "Development build",
    accent: "#5cf2a8",
    description:
      "An offline, end-to-end encrypted messenger: nearby phones relay each other's messages over Bluetooth LE, hop by hop, and files move between devices as a stream of QR codes. No servers, no accounts, no signal.",
    technologies: ["Expo", "React Native", "Kotlin", "Bluetooth LE", "TypeScript", "Next.js", "Ed25519", "XChaCha20-Poly1305"],
    liveUrl: "https://ferry.dhruvagrawat.com",
    githubUrl: `${GH}/ferry`,
    links: [{ label: "Download for Android", href: "https://github.com/dhruvagrawat/ferry/releases/latest/download/ferry.apk" }],
    coverImage: "/projects/ferry/cover.webp",
    highlights: [
      "Own mesh protocol: Ed25519-signed packets, X25519 + XChaCha20-Poly1305 private messages, 7-hop flood routing with dedupe, store-and-forward and signed delivery receipts",
      "Native Android BLE transport written in Kotlin as an Expo module: every phone advertises and scans, one link per pair, MTU-sized framing",
      "Air-gapped file transfer with an LT fountain code over animated QR codes: any frames the camera catches rebuild the file, checked by SHA-256",
      "Landing site runs eight simulated phones on the real protocol in the browser, so you can watch a message route around a phone that walks away",
    ],
  },
  {
    slug: "rolewire",
    title: "Rolewire",
    category: "products",
    featured: true,
    year: "2026",
    startDate: "2026-11-22",
    status: "Active",
    role: "Solo: product, design & engineering",
    teamSize: 1,
    accent: "#2563eb",
    description:
      "Fresh software jobs pulled straight from company career pages and remote boards, with a Kanban tracker that syncs across the web, your phone and a Chrome extension.",
    technologies: ["Next.js 16", "Expo", "Chrome MV3 (WXT)", "Supabase", "Cloudflare Workers", "TypeScript"],
    liveUrl: "https://jobsearch.dhruvagrawat.com",
    githubUrl: `${GH}/rolewire`,
    repoPrivate: true,
    coverImage: "/projects/rolewire/cover.webp",
    video: "/projects/rolewire/demo.mp4",
    galleryUrls: [
      "/projects/rolewire/web-tracker-dark.webp",
      "/projects/rolewire/web-feed-detail-light.webp",
      "/projects/rolewire/mobile-feed-dark.webp",
      "/projects/rolewire/mobile-tracker-dark.webp",
      "/projects/rolewire/web-board-light.webp",
      "/projects/rolewire/mobile-job-light.webp",
    ],
    highlights: [
      "Scrapes Greenhouse, Lever, Ashby and Workable boards plus RemoteOK, Remotive, We Work Remotely, Arbeitnow and HN “Who's hiring”",
      "One scraper package runs unchanged on Node, Cloudflare Workers and Supabase Edge Functions",
      "Web, mobile and extension share types, database queries and React Query hooks",
      "Tracker changes sync live across devices through Supabase Realtime",
    ],
    details: `Rolewire finds new software roles the minute they're posted and keeps every application in one place.

## What it does

- **Fresh feed.** Jobs are normalised (remote or hybrid, seniority, salary range, visa sponsorship, countries, tech tags) and filtered down to software roles.
- **Your filters.** Keywords, exclusions, locations, remote-only, seniority, a currency-converted minimum salary and visa sponsorship, with "new since last visit" badges.
- **Tracker.** A drag-and-drop Kanban board (Saved → Applied → Interviewing → Offer / Rejected) with tags, notes, ratings and an automatic stage timeline.
- **Save from anywhere.** The Chrome extension or the *Add a job* form saves any URL; links are canonicalised so the same posting is recognised later.
- **Community board.** Members submit jobs, admins approve them, and approved posts are public and SEO-friendly.

## How it's built

A pnpm monorepo: a Next.js 16 web app, an Expo app, a Chrome MV3 extension built with WXT, and scraper runners for the command line, GitHub Actions and Cloudflare cron triggers. Shared packages hold the core types and matching logic, the source adapters, the typed Supabase queries and the React hooks. Row-level security and RPCs live in SQL migrations with their own tests.`,
  },
  {
    slug: "argos",
    title: "Argos",
    category: "products",
    featured: true,
    year: "2026",
    startDate: "2026-08-25",
    status: "Active",
    role: "Design & full-stack engineering",
    accent: "#f97316",
    description:
      "A 3D-printing store that quotes your model instantly: drop in an STL, OBJ or 3MF file and it measures the real solid volume in your browser and prices it live as you change options.",
    technologies: ["Next.js", "React Three Fiber", "Supabase", "Resend", "TypeScript"],
    liveUrl: "https://argos.dhruvagrawat.com",
    githubUrl: `${GH}/argos`,
    repoPrivate: true,
    coverImage: "/projects/argos/cover.webp",
    video: "/projects/argos/demo.mp4",
    highlights: [
      "Meshes are parsed client-side and their exact volume is computed with the divergence theorem",
      "Price updates on every change: material, colour, layer height, infill, finish, scale and quantity",
      "A three-model storage quota per account is enforced by a database trigger, not just the UI",
      "Zone-based shipping by PIN code, GST, saved quotes with 30-day price locks",
    ],
    details: `Most print shops make you email a file and wait a day for a price. Argos puts the quoting engine in the browser.

## Features

- **Storefront** with an interactive 3D landing scene, a product catalogue, service pages and case studies
- **Instant quotes** with a live 3D preview, the printer's build volume drawn around the part, volume discounts and overflow detection
- **Accounts** via Google sign-in, private model storage, a server-side cart that follows you across devices, and order tracking with a production timeline
- **Support tickets** with threaded replies; guests can open one without an account
- **SEO** with JSON-LD throughout, a Markdown blog and generated sitemap

Payments sit behind a provider interface so the gateway can be swapped without touching checkout.`,
  },
  {
    slug: "cartpool",
    title: "Cart Pool",
    featured: true,
    category: "products",
    year: "2026",
    startDate: "2026-11-18",
    status: "In development",
    accent: "#e11d48",
    description:
      "A Shopify app for buying together: shoppers share carts, fill one group cart with friends, and unlock volume discounts and scheduled sales that make it worth it.",
    technologies: ["Shopify app (React Router)", "Shopify Functions", "Drizzle ORM", "Supabase Postgres", "Next.js", "Nextra"],
    liveUrl: "https://cartpool-one.vercel.app",
    githubUrl: `${GH}/cartpool`,
    repoPrivate: true,
    coverImage: "/projects/cartpool/cover.webp",
    video: "/projects/cartpool/demo.mp4",
    highlights: [
      "Shared carts, group carts and saved-for-later carts inside any Shopify store",
      "Discounts run as Shopify Functions, so they apply at checkout with no extra scripts",
      "Monorepo with the embedded app, a theme extension and a marketing + docs site",
    ],
    details: `Cart Pool turns one shopper into a whole group order.

## How it's built

- \`apps/shopify-app\`: the embedded admin, storefront API, theme app extension and discount Function
- \`apps/web\`: the marketing site and public docs (Next.js + Nextra)
- Data in Supabase Postgres through Drizzle ORM

It's at v0.1: a first draft ready for dev-store testing.`,
  },
  {
    slug: "applyo",
    title: "Applyo",
    category: "products",
    year: "2025 – now",
    startDate: "2025-11-08",
    status: "Active",
    accent: "#b45309",
    description:
      "An AI job-application assistant: tailored resumes and cover letters, ATS checks and interview prep, with a tracker for every application. Powered by Gemini.",
    technologies: ["Next.js 16", "React 19", "Supabase", "Gemini 2.0 Flash", "Tailwind CSS", "Expo"],
    liveUrl: "https://v0-applyo-app-dashboard.vercel.app",
    githubUrl: `${GH}/app-applyo`,
    links: [{ label: "Mobile app (private)", href: `${GH}/app-applyo-mobile` }],
    coverImage: "/projects/applyo/cover.webp",
    video: "/projects/applyo/demo.mp4",
    highlights: [
      "Resume optimisation, cover-letter generation and ATS analysis in one workspace",
      "Application tracking alongside the AI tools, so materials and status live together",
      "Started as a HackCBS 8 hackathon build, then grew into a web app with a mobile companion",
    ],
    details: `Applyo helps early-career job seekers write better applications, faster.

## What's inside

- **Resume tools**: rewrite and tailor a resume to a job description, then score it against applicant-tracking systems
- **Cover letters** generated from your profile and the role
- **Interview prep** and an **application tracker**
- A try-it-free demo that needs no sign-up

Built with Next.js 16 and React 19 on Supabase (Postgres, auth and storage), with Google's Gemini 2.0 Flash doing the writing.`,
  },
  {
    slug: "voltbot",
    title: "Voltbot",
    category: "products",
    featured: true,
    year: "2026",
    startDate: "2026-06-13",
    status: "Active",
    role: "Game design & development",
    accent: "#a855f7",
    description:
      "An original, fully offline neon-arcade endless runner for Android starring pixel robots, with unlockable bots, skins and worlds, plus its marketing site.",
    technologies: ["Expo", "React Native", "TypeScript", "Next.js", "EAS"],
    liveUrl: "https://dino.dhruvagrawat.com",
    githubUrl: `${GH}/dino`,
    coverImage: "/projects/voltbot/cover.webp",
    video: "/projects/voltbot/demo.mp4",
    highlights: [
      "Plays completely offline; all progress is stored on the device",
      "Power-ups and close-call combos, with bots, skins and worlds to unlock",
      "Static Next.js site with the privacy policy and terms the Play Store requires",
    ],
    details: `A monorepo with two parts:

- \`mobile/\`: the game, built with Expo and React Native and shipped to Google Play with EAS
- \`website/\`: a one-page static site promoting the app, with its legal pages`,
  },
  {
    slug: "hide-and-speak",
    title: "Hide & Speak",
    category: "products",
    year: "2026",
    startDate: "2026-04-14",
    status: "Completed",
    accent: "#14b8a6",
    description:
      "A privacy-first Android chat app where photos arrive locked behind a blur, pixelate or noir filter and only reveal on tap. Fully self-hostable on Supabase.",
    technologies: ["Expo SDK 54", "React Native", "Supabase Realtime", "Supabase Storage", "TypeScript"],
    coverImage: "/projects/hide-and-speak/cover.webp",
    video: "/projects/hide-and-speak/demo.mp4",
    githubUrl: `${GH}/hide-and-speak`,
    highlights: [
      "Real-time messaging over Supabase postgres_changes subscriptions",
      "Hidden images never touch the phone gallery unless the user saves them",
      "No third-party servers or telemetry: everything runs on your own Supabase project",
    ],
  },

  /* ───────────── Science & creative ───────────── */
  {
    slug: "flybrain",
    title: "Flybrain",
    category: "research",
    featured: true,
    year: "2026",
    startDate: "2026-09-28",
    status: "Active",
    accent: "#ea580c",
    description:
      "All 138,639 neurons and 15.1 million connections of the fruit-fly brain, simulated in the browser: stimulate any cell type and watch the signal spread to the neurons that move the body.",
    technologies: ["Python", "NumPy", "Numba", "Next.js", "WebGL", "TypeScript"],
    liveUrl: "https://fly-brain-sim.vercel.app",
    githubUrl: `${GH}/fly-brain-sim`,
    links: [{ label: "Build log", href: "/blogs/simulating-fruit-fly-brain-in-browser" }],
    coverImage: "/projects/flybrain/cover.webp",
    video: "/projects/flybrain/demo.mp4",
    highlights: [
      "Reimplements the Shiu et al. (2024) whole-brain model: one simulated second in about 9 s on one CPU core",
      "Reproduces the paper's key result: stimulating sugar neurons drives the feeding motor neuron MN9 at ~115 Hz",
      "A WebGL map of every neuron at its real position, replaying experiments spike by spike",
      "Eight playable apps where the fly's own neurons take control, each with a scrambled-wiring control",
    ],
    details: `Flybrain switches on every neuron of an adult *Drosophila* brain.

## What's inside

- **The lab.** Brain output readout (feeding, escape, walking), a population chart, spike raster, neuron table and run comparison.
- **Command center.** Press ⌘K and type \`stimulate sugar at 200 hz, silence CB0248, run\`.
- **Apps.** Fly Food Critic, Smell-o-vision, Fly Brain Surgeon, Flappy Fly and more.
- **Explainers.** A live neuron you drive with sliders and a toy circuit you can lesion by clicking.
- **Simulator.** A Python CLI and local server; the hosted site replays recorded runs and can connect to it for live ones.

## Credits

The science comes from the FlyWire connectome (Dorkenwald et al. and Schlegel et al., *Nature* 2024) and the whole-brain model of Shiu et al. (*Nature* 2024).`,
  },
  {
    slug: "sonolith",
    title: "Sonolith",
    category: "research",
    featured: true,
    year: "2026",
    startDate: "2026-12-01",
    status: "Active",
    accent: "#d946ef",
    description:
      "A real-time audio visualizer that turns any sound (microphone, file or tab audio) into living geometry, with 20 audio-reactive modes. Runs entirely in the browser.",
    technologies: ["WebGL", "GLSL", "Web Audio API", "Canvas", "Next.js", "TypeScript"],
    liveUrl: "https://sonos.dhruvagrawat.com",
    githubUrl: `${GH}/sonolith`,
    links: [{ label: "Build log", href: "/blogs/sonolith-audio-visualizer-webgl" }],
    repoPrivate: true,
    coverImage: "/projects/sonolith/cover.webp",
    video: "/projects/sonolith/demo.mp4",
    galleryUrls: ["kaleidofractal", "liquidorb", "radialbloom", "particlegalaxy", "synthhorizon", "mandelbrot"].map((m) => `/projects/sonolith/${m}.mp4`),
    highlights: [
      "10 WebGL shader modes with feedback buffers and 10 canvas renderers, each with live controls",
      "Math Lab: write your own visuals as live formulas wired to the audio",
      "Post-FX on any mode: kaleidoscope mirror, RGB split and beat-triggered glitch",
      "No uploads, no servers: works offline once loaded",
    ],
    details: `## Modes

Kaleido Fractal, Liquid Orb, Radial Bloom, Sacred Mandala, Platonic Solids, Particle Galaxy (4,200 stars spun by the bass), Feedback Vortex, Synth Horizon, String Theory, Hypertunnel, Voronoi Pulse, Neon Plasma, Starfield Warp, Ridgeline Terrain, an XY oscilloscope, a spectrogram and more.

## Math Lab

Graph Lab and Formula Lab take formulas you type, from polar butterflies to a Mandelbrot set, and drive them with the spectrum.`,
  },
  {
    slug: "kairos",
    title: "Kairos",
    featured: true,
    category: "research",
    year: "2026",
    startDate: "2026-12-01",
    status: "In development",
    accent: "#22c55e",
    description:
      "A market-microstructure terminal that runs entirely in the browser with no backend: live order-book reconstruction, a liquidity heatmap, feed-latency telemetry and a paper-trading market maker.",
    technologies: ["TypeScript", "Vite", "WebSockets", "Canvas", "Vitest"],
    liveUrl: "https://kairos.dhruvagrawat.com",
    githubUrl: `${GH}/kairos`,
    links: [{ label: "Build log", href: "/blogs/kairos-hft-order-book-terminal-zero-backend" }, { label: "The maths", href: "/articles/reading-the-order-book-microstructure-explained" }],
    coverImage: "/projects/kairos/cover.webp",
    video: "/projects/kairos/demo.mp4",
    highlights: [
      "Rebuilds the level-2 order book from a live Binance feed, with snapshot + diff resyncs",
      "Estimates the exchange-to-local clock offset to measure true feed latency",
      "Paper-trades an Avellaneda–Stoikov market-making strategy against the live book",
    ],
  },

  {
    slug: "talos",
    title: "TALOS",
    category: "research",
    featured: true,
    year: "2026",
    startDate: "2026-12-10",
    status: "In development",
    accent: "#06b6d4",
    description:
      "A camera-first, hardware-agnostic self-driving stack: phones, dashcams and GoPros become the car's eyes, a Rust driving brain fuses them and drives, and a 3D city simulator in the browser lets you watch it work.",
    technologies: ["Rust", "WebAssembly", "JavaScript", "three.js", "Node.js", "WebSockets", "Leaflet", "YOLO", "FastAPI"],
    liveUrl: "https://talos.dhruvagrawat.com",
    githubUrl: `${GH}/TALOS`,
    links: [{ label: "Build log", href: "/blogs/building-talos-self-driving-from-phone-cameras" }, { label: "How it sees", href: "/articles/talos-pixels-to-metres-camera-only-driving" }],
    coverImage: "/projects/talos/cover.webp",
    video: "/projects/talos/demo.mp4",
    galleryUrls: ["jaywalk", "night", "bigmap", "app", "camera"].map((m) => `/projects/talos/${m}.mp4`),
    highlights: [
      "Rust brain (native and WebAssembly): monocular ranging, multi-camera tracking, A* lane routing, pure pursuit + IDM planning and AEB, at 1–3 µs per decision",
      "Procedural three.js city with traffic, pedestrians, signals, day/night and fog, where the real brain drives using only four virtual cameras",
      "Any phone becomes a camera node; Core budgets bandwidth across feeds and a safety supervisor can always bring the car to a controlled stop",
      "Driver app with OpenStreetMap routing and hazard reports, plus a fleet server that builds a shared hazard map from every ride",
    ],
  },

  /* ───────────── Client work ───────────── */
  {
    slug: "renorate",
    title: "RenoRate",
    category: "client",
    year: "2025",
    startDate: "2025-08-28",
    status: "Completed",
    client: "CData Insights",
    accent: "#7c3aed",
    description:
      "Instant renovation estimates: upload a photo of your backyard, get an AI-restyled preview of the remodel and a low / likely / high cost range for the Toronto market.",
    technologies: ["Next.js", "Gemini API", "Supabase", "Paper Shaders", "Framer Motion"],
    githubUrl: `${GH}/renorate`,
    repoPrivate: true,
    coverImage: "/projects/renorate/cover.webp",
    video: "/projects/renorate/demo.mp4",
    highlights: [
      "Gemini restyles the uploaded photo into the chosen renovation style",
      "A second Gemini call returns a structured JSON estimate tuned to Toronto labour and permit costs",
      "Accounts, saved estimates and a dashboard on Supabase",
      "Animated shader hero built with Paper Design's shaders",
    ],
  },
  {
    slug: "carditect",
    title: "Carditect",
    category: "client",
    year: "2025",
    startDate: "2025-07-02",
    status: "Completed",
    accent: "#ef4444",
    description:
      "A cardiovascular risk check for Indian children and teens: short cognitive tasks plus a health questionnaire, scored into a results report. Validated by pediatric cardiologists.",
    technologies: ["Next.js", "TypeScript", "Tailwind CSS", "shadcn/ui"],
    githubUrl: "https://github.com/quadcydle-main/caditech",
    repoPrivate: true,
    coverImage: "/projects/carditect/cover.webp",
    video: "/projects/carditect/demo.mp4",
    highlights: [
      "Four timed cognitive tasks: a flanker test, item recall, beep-tap and tap-the-green",
      "A lifestyle and health questionnaire feeds the final risk report",
      "Built around the Indian Hypertension Control Initiative's figures: 69 million young people at risk",
    ],
  },
  {
    slug: "moksha-catering",
    title: "Moksha Catering",
    category: "client",
    year: "2026",
    startDate: "2026-05-16",
    status: "Active",
    accent: "#b45309",
    description:
      "Website for a family-run halal South Asian caterer in the Greater Toronto Area: menus, live stations, event booking and an AI assistant that answers catering questions.",
    technologies: ["Next.js", "Supabase", "Claude API", "Resend"],
    liveUrl: "https://mokshacat.dhruvagrawat.com",
    githubUrl: `${GH}/moksha-catering`,
    repoPrivate: true,
    coverImage: "/projects/moksha-catering/cover.webp",
    video: "/projects/moksha-catering/demo.mp4",
    highlights: [
      "Booking and inquiry flows that email the team through Resend",
      "An AI chat assistant for menus, pricing and event questions",
      "Customer accounts and an admin dashboard for managing inquiries",
    ],
  },
  {
    slug: "aharu",
    title: "Aharu",
    category: "client",
    year: "2026",
    startDate: "2026-11-01",
    status: "Active",
    client: "Dietitian practice",
    accent: "#15803d",
    description:
      "Site, onboarding and private dashboard for a dietitian's practice: Indian diet plans, 22 free nutrition tools, 53 articles, and a 9-step client intake that feeds an AI diet-chart workflow.",
    technologies: ["Next.js 16", "Supabase", "React Email", "Resend", "Turborepo"],
    liveUrl: "https://dietshealth-web.vercel.app",
    githubUrl: `${GH}/dietshealth`,
    repoPrivate: true,
    coverImage: "/projects/aharu/cover.webp",
    video: "/projects/aharu/demo.mp4",
    highlights: [
      "22 calculators, from BMI with Asian cut-offs to an Indian food calorie counter and thali builder",
      "Google sign-in and a 9-step intake (diet type, regional cuisine, 24-hour recall) with autosave",
      "Dashboard: client pipeline, AI prompt studio, diet-chart builder and branded email composer",
      "Local SEO pages for 12 cities and rich structured data throughout",
    ],
  },
  {
    slug: "drivigo",
    title: "Drivigo",
    category: "client",
    year: "2025",
    startDate: "2025-04-03",
    status: "Completed",
    accent: "#f59e0b",
    description: "A driving-school app for learners and instructors, plus the showcase site where learners download it.",
    technologies: ["Expo", "React Native", "TypeScript", "Supabase", "Next.js"],
    liveUrl: "https://v0-drivigo-showcase-website.vercel.app",
    githubUrl: `${GH}/Drivigo`,
    repoPrivate: true,
    coverImage: "/projects/drivigo/cover.webp",
    video: "/projects/drivigo/demo.mp4",
  },
  {
    slug: "tana-bana-india",
    title: "Tana Bana India",
    category: "client",
    year: "2025",
    startDate: "2025-07-26",
    status: "Completed",
    accent: "#db2777",
    description: "A storefront for designer Indian ethnic wear: festive collections, shop-by-category and offers, in a soft pastel design.",
    technologies: ["Next.js", "Tailwind CSS", "shadcn/ui"],
    liveUrl: "https://ecom-demo-5.vercel.app",
    coverImage: "/projects/tana-bana-india/cover.webp",
    video: "/projects/tana-bana-india/demo.mp4",
  },
  {
    slug: "studio-pop",
    title: "Studio Pop",
    category: "client",
    year: "2026",
    startDate: "2026-11-26",
    status: "Completed",
    accent: "#4f46e5",
    description:
      "A loud, playful site for a creative studio: draggable stickers, a shuffle-able card stack, marquees and a footer that changes colour on every page. Built so the team can edit it without a developer.",
    technologies: ["Next.js", "Tailwind CSS", "Motion", "Lenis", "Resend"],
    liveUrl: "https://studio-pop-agency-site.vercel.app",
    githubUrl: `${GH}/studio-pop-agency-site`,
    repoPrivate: true,
    coverImage: "/projects/studio-pop/cover.webp",
    video: "/projects/studio-pop/demo.mp4",
    highlights: [
      "All text, projects and settings live in content files, with a step-by-step maintenance guide",
      "Contact and job-application emails through Resend",
    ],
  },

  /* ───────────── Portfolios ───────────── */
  {
    slug: "stefany-nieto",
    title: "Stefany Nieto",
    category: "portfolios",
    year: "2026",
    startDate: "2026-11-26",
    status: "Active",
    accent: "#e11d48",
    description:
      "Personal site for Stefany Nieto, a fractional co-founder for consumer brands: a cinematic launch hero, six case studies, services, press and FAQ.",
    technologies: ["Next.js (static export)", "Hand-written CSS & JS", "Cloudflare Pages"],
    liveUrl: "https://stefanynieto.com",
    coverImage: "/projects/stefany-nieto/cover.webp",
    video: "/projects/stefany-nieto/demo.mp4",
    highlights: [
      "Exported as plain static HTML: fast everywhere and free to host",
      "All copy, case studies and metrics in one content file",
      "Structured data, share images and llms.txt for search and AI assistants",
    ],
  },
  {
    slug: "sneha-ruhil",
    title: "Sneha Ruhil",
    category: "portfolios",
    year: "2025",
    startDate: "2025-09-18",
    status: "Completed",
    accent: "#166534",
    description:
      "Portfolio for an environmental researcher and plant scientist: research projects, geospatial maps, outreach, publications and skills.",
    technologies: ["Next.js", "Tailwind CSS", "shadcn/ui", "Recharts"],
    liveUrl: "https://v0-fermy-landing-page-alpha-jade.vercel.app",
    githubUrl: `${GH}/sneharuhil-resume`,
    repoPrivate: true,
    coverImage: "/projects/sneha-ruhil/cover.webp",
    video: "/projects/sneha-ruhil/demo.mp4",
  },
  {
    slug: "marketer-portfolio",
    title: "Performance-marketer portfolio",
    category: "portfolios",
    year: "2026",
    startDate: "2026-11-26",
    status: "Completed",
    accent: "#7f1d1d",
    description:
      "A portfolio for a freelance ads specialist that sells a fixed-price ad-account audit online. Two designs from one codebase: quiet luxury and playful.",
    technologies: ["Next.js", "Tailwind CSS", "Motion", "Stripe Checkout", "Resend"],
    liveUrl: "https://client-portfolio-opal.vercel.app",
    links: [{ label: "Playful version", href: "https://client-portfolio-qhva.vercel.app" }],
    githubUrl: `${GH}/Client-portfolio`,
    repoPrivate: true,
    coverImage: "/projects/marketer-portfolio/cover.webp",
    video: "/projects/marketer-portfolio/demo.mp4",
    galleryUrls: ["/projects/marketer-portfolio/playful.mp4"],
    highlights: [
      "Case studies with animated before → after numbers and count-up stats",
      "A paid audit sold with Stripe Checkout, with confirmation emails via Resend",
      "One setting switches the playful design to a calmer one",
    ],
  },

  /* ───────────── Open source & forks ───────────── */
  {
    slug: "nakime-volt",
    title: "Nakime Volt",
    featured: true,
    category: "open-source",
    year: "2026",
    startDate: "2026-05-12",
    status: "Active",
    accent: "#d4af37",
    description:
      "A self-hosted security operations dashboard: Wazuh SIEM alerts, Suricata IDS events, CVE threat intel and physical sites on a GPU-rendered globe, in one real-time screen.",
    technologies: ["Next.js 16", "TypeScript", "MapLibre GL", "Docker", "Wazuh", "Suricata"],
    coverImage: "/projects/nakime-volt/cover.webp",
    video: "/projects/nakime-volt/demo.mp4",
    liveUrl: "https://nakime.dhruvagrawat.com",
    githubUrl: `${GH}/nakime/tree/volt`,
    forkOf: { name: "OSIRIS", href: "https://github.com/simplifaisoul/osiris" },
    highlights: [
      "Unified, severity-sorted alert feed across Wazuh and Suricata with response suggestions",
      "Live CVE feed from CISA's Known Exploited Vulnerabilities catalogue",
      "Office floor plans with live occupancy and camera feeds per facility",
      "Runs fully on-premise with Docker: no data leaves the network",
    ],
    details: `Nakime Volt is my enterprise edition of the open-source OSIRIS dashboard: a rebrand plus a large rework on the \`volt\` branch.

## What I added

- A new enterprise UI: collapsible panels, alert and office detail modals, an asset browser with type filters and country grouping
- Office maps with SVG floor plans, staff presence and camera lists
- Sample data and Docker fixes so it runs in minutes, plus full documentation for an open-source release
- A hosted demo (frontend only) that runs on the backend's sample data for a fictional company`,
  },
  {
    slug: "caelestia-fork",
    title: "Caelestia, my fork",
    category: "open-source",
    year: "2026",
    startDate: "2026-10-01",
    status: "Active",
    accent: "#06b6d4",
    description:
      "My fork of the Caelestia Hyprland desktop, with a Lights tab that syncs Bluetooth LED strips to the keyboard colour or to what's on screen, plus cyberpunk colour schemes.",
    technologies: ["Hyprland", "Quickshell", "Lua", "TypeScript", "Bluetooth LE"],
    githubUrl: `${GH}/caelestia/tree/personal`,
    forkOf: { name: "caelestia-dots", href: "https://github.com/caelestia-dots/caelestia" },
    highlights: [
      "A light daemon and Lights dashboard tab for controlling LED strips from the shell",
      "Screen-sync (ambient) mode that follows a chosen monitor",
      "Support for a second, generic Bluetooth GATT LED strip",
      "Cyberpunk neon and cyberpunk noir colour schemes",
    ],
  },
  {
    slug: "open-source-contributions",
    title: "Merged upstream",
    category: "open-source",
    year: "2023",
    startDate: "2023-03-16",
    status: "Merged",
    accent: "#64748b",
    description:
      "Small fixes merged into other people's projects: four commits to the TACT onboarding challenge, the DTU ICPEICES-2023 conference site and IBM's Git and GitHub course.",
    technologies: ["Git", "TypeScript", "HTML", "CSS"],
    links: [
      { label: "TACT onboarding", href: `${GH}/TACT-Onboarding-Challenge` },
      { label: "ICPEICES-2023", href: `${GH}/ICPEICES-2023` },
      { label: "IBM Git course", href: `${GH}/jbbmo-Introduction-to-Git-and-GitHub` },
    ],
  },

  /* ───────────── Tools ───────────── */
  {
    slug: "convert",
    title: "Convert",
    category: "tools",
    year: "2025",
    startDate: "2025-11-24",
    status: "Active",
    accent: "#6366f1",
    description:
      "A private file converter and photo editor that runs entirely in your browser: images, PDFs, Word and PowerPoint, plus a passport-photo maker. Nothing is uploaded.",
    technologies: ["Next.js", "TypeScript", "Tailwind CSS", "shadcn/ui"],
    liveUrl: "https://convert.dhruvagrawat.com",
    githubUrl: `${GH}/Convert`,
    coverImage: "/projects/convert/cover.webp",
    video: "/projects/convert/demo.mp4",
    highlights: [
      "Images between JPG, PNG, WEBP, GIF and BMP, in batches",
      "PDF, DOCX, Markdown, HTML and text converted in either direction, CSV ↔ JSON",
      "Photo editor with filters, crop, rotate and flip, and passport photos for many countries",
    ],
  },
  {
    slug: "hookx",
    title: "HookX",
    category: "tools",
    year: "2025",
    startDate: "2025-12-02",
    status: "Active",
    accent: "#06b6d4",
    description:
      "A URL security scanner with a terminal-style interface: paste a link and it's checked with VirusTotal before you click it.",
    technologies: ["Next.js", "TypeScript", "VirusTotal API"],
    liveUrl: "https://virus-checker.dhruvagrawat.com",
    githubUrl: `${GH}/Virustotal-link-checker`,
    repoPrivate: true,
    coverImage: "/projects/hookx/cover.webp",
    video: "/projects/hookx/demo.mp4",
  },
  {
    slug: "url-shortener",
    title: "URL Shortener",
    category: "tools",
    year: "2025",
    startDate: "2025-04-12",
    status: "Completed",
    accent: "#0ea5e9",
    description: "A link shortener with user accounts: sign in, create short links and manage them from a dashboard.",
    technologies: ["Next.js", "Clerk", "Prisma", "nanoid"],
    githubUrl: `${GH}/url-shortener`,
    repoPrivate: true,
  },
  {
    slug: "wallpaper-sync",
    title: "Wallpaper Sync",
    category: "tools",
    year: "2025",
    startDate: "2025-05-15",
    status: "Completed",
    accent: "#f59e0b",
    description: "A Chrome extension that keeps your own uploaded wallpapers in your account and syncs the active one across every Chrome you sign in to.",
    technologies: ["Chrome MV3", "JavaScript", "Supabase Auth", "Supabase Storage"],
    githubUrl: `${GH}/Chrom-wallpaper-extention`,
    repoPrivate: true,
  },

  /* ───────────── Websites ───────────── */
  {
    slug: "quadcydle",
    title: "Quadcydle",
    category: "websites",
    year: "2024 – now",
    startDate: "2024-07-23",
    status: "Active",
    role: "Founder",
    accent: "#ff5a1f",
    description:
      "The site for Quadcydle, my digital studio that builds, hosts, runs and grows websites, stores and apps. Services, case studies, pricing and a journal.",
    technologies: ["Next.js 14", "Tailwind CSS", "Framer Motion", "Lenis"],
    liveUrl: "https://quadcydle.com",
    githubUrl: `${GH}/quadcydle.com`,
    coverImage: "/projects/quadcydle/cover.webp",
    video: "/projects/quadcydle/demo.mp4",
    highlights: [
      "Almost all copy lives in one file: add a service and it appears in the menu, footer, homepage and contact form",
      "A first-visit intro, an orbiting hero and smooth scrolling, with reduced-motion respected",
    ],
  },
  {
    slug: "dhruvagrawat-com",
    title: "dhruvagrawat.com",
    category: "websites",
    year: "2024 – now",
    startDate: "2024-01-01",
    status: "Active",
    role: "Design & development",
    teamSize: 1,
    accent: "#3b82f6",
    description:
      "This site: portfolio, writing, a 3D travel globe, trek photography and 30+ free browser tools, built with Next.js and static content files.",
    technologies: ["Next.js", "TypeScript", "Tailwind CSS", "Vercel"],
    liveUrl: "https://dhruvagrawat.com",
    githubUrl: `${GH}/dhruvagrawat.com`,
    coverImage: "/projects/dhruvagrawat-com/cover.webp",
    video: "/projects/dhruvagrawat-com/demo.mp4",
    highlights: [
      "Almost every page is pre-rendered static HTML, so it loads fast and costs next to nothing to host",
      "Photos are converted to small WebP copies ahead of time instead of paying for image optimisation",
      "Content lives in version-controlled TypeScript files, not a database",
    ],
    details: `A fully static portfolio with sections for blogs, articles, recipes, music, photography, travel and projects.

## How it's built

- **Next.js 15 App Router** with React Server Components, so most pages ship little or no JavaScript
- **Tailwind CSS 4** and Framer Motion for the "summit" look and the parallax hero
- Content in TypeScript files next to the code: fast, reviewable and deployable anywhere
- A small Supabase database only for the live status page`,
  },

  /* ───────────── Early work ───────────── */
  {
    slug: "studynotion",
    title: "StudyNotion",
    category: "early",
    year: "2024",
    startDate: "2024-06-28",
    status: "Completed",
    accent: "#facc15",
    description:
      "A MERN ed-tech platform: instructors publish courses, students buy and stream them and track their progress. Razorpay payments and OTP sign-up.",
    technologies: ["React", "Redux Toolkit", "Node.js", "Express", "MongoDB", "Cloudinary", "Razorpay"],
    liveUrl: "https://studynotion-taupe.vercel.app",
    githubUrl: `${GH}/Ed-Tech-platform`,
    repoPrivate: true,
    coverImage: "/projects/studynotion/cover.webp",
    video: "/projects/studynotion/demo.mp4",
  },
  {
    slug: "discord-clone",
    title: "Discord clone",
    category: "early",
    year: "2024",
    startDate: "2024-09-08",
    status: "Completed",
    accent: "#5865f2",
    description:
      "A full-stack Discord clone with servers, channels and roles, real-time chat over Socket.io, file attachments and voice and video rooms.",
    technologies: ["Next.js 13", "Socket.io", "Prisma", "MySQL", "Clerk", "LiveKit"],
    coverImage: "/projects/discord-clone/cover.webp",
    video: "/projects/discord-clone/demo.mp4",
    galleryUrls: ["/projects/discord-clone/videochat.webp", "/projects/discord-clone/audiochat.webp"],
    githubUrl: `${GH}/discord-chat-app`,
  },
  {
    slug: "emarket",
    title: "eMarket",
    category: "early",
    year: "2023",
    startDate: "2023-11-30",
    status: "Completed",
    accent: "#10b981",
    description:
      "A MERN e-commerce store with Razorpay checkout, an admin dashboard with sales charts, and printable PDF invoices.",
    technologies: ["React", "Redux Toolkit", "Material UI", "Node.js", "Express", "MongoDB", "Razorpay"],
    githubUrl: `${GH}/eMarket-main`,
    repoPrivate: true,
  },
  {
    slug: "hackcbs-healthcare",
    title: "Healthcare appointments",
    category: "early",
    year: "2023",
    startDate: "2023-11-04",
    status: "Hackathon",
    client: "HackCBS 6.0",
    teamSize: 3,
    accent: "#ef4444",
    description: "A doctor-appointment booking app built in a weekend with my team at the HackCBS 6.0 hackathon.",
    technologies: ["React", "Firebase", "Express"],
    coverImage: "/projects/hackcbs-healthcare/cover.webp",
    video: "/projects/hackcbs-healthcare/demo.mp4",
    githubUrl: `${GH}/HackCBS6.0`,
  },
  {
    slug: "ai-website-automation-tool",
    title: "AI Website Automation Tool",
    category: "early",
    year: "2024",
    startDate: "2024-01-01",
    status: "Completed",
    description:
      "An AI-powered platform that generates and deploys websites end to end, built on a modern full-stack setup.",
    technologies: ["Next.js", "Node.js", "MongoDB", "Docker", "AI APIs"],
  },
  {
    slug: "video-conferencing-platform",
    title: "Video Conferencing Platform",
    category: "early",
    year: "2023",
    startDate: "2023-01-01",
    status: "Completed",
    description: "A real-time video conferencing system built on WebRTC, with in-call chat and audio-video sync.",
    technologies: ["WebRTC", "Node.js", "JavaScript"],
  },
  {
    slug: "opencv-air-painter",
    title: "OpenCV Air Painter",
    category: "early",
    year: "2023",
    startDate: "2023-04-10",
    status: "Completed",
    accent: "#8b5cf6",
    description:
      "A gesture-based drawing app: draw in the air with your finger in front of a webcam. Built with OpenCV and MediaPipe hand tracking, and optimised for low-end hardware.",
    technologies: ["Python", "OpenCV", "MediaPipe"],
    githubUrl: `${GH}/Virtual-Painter-with-Hand-Tracking-using-Mediapipe-and-OpenCV`,
  },
]

/** Optional custom React sections, keyed by slug (see step 5 above). */
export const projectExtras: Record<string, () => Promise<{ default: ComponentType }>> = {
  // "my-project": () => import("./my-project"),
}

/** The home-page showcase, most interesting first. */
const SHOWCASE_ORDER = ["talos", "ferry", "flybrain", "sonolith", "kairos", "rolewire", "argos", "voltbot", "cartpool", "nakime-volt"]
export const featuredProjects = allProjects
  .filter((p) => p.featured)
  .sort((a, b) => (SHOWCASE_ORDER.indexOf(a.slug) + 1 || 99) - (SHOWCASE_ORDER.indexOf(b.slug) + 1 || 99))

/** Categories that have at least one project, in display order, with their projects. */
export const projectGroups = PROJECT_CATEGORIES.map((c) => ({
  ...c,
  projects: allProjects.filter((p) => p.category === c.id),
})).filter((g) => g.projects.length > 0)

/** "2024", "2023 – now"… */
export const projectYear = (p: ProjectMeta) => p.year ?? (p.startDate ? String(new Date(p.startDate).getFullYear()) : "")

export function getProjectBySlug(slug: string): ProjectMeta | undefined {
  return allProjects.find((p) => p.slug === slug)
}
