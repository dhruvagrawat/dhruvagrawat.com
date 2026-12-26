"use client"

import { useRef } from "react"
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion"
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { DATA } from "@/data/resume"
import { TOOLS } from "@/lib/tools"
import { KIT, KIT_CATS } from "@/lib/kit/catalog"
import { TOOL_COUNT_ROUND } from "@/lib/toolcount"
import { Rise } from "./motion"

/* ============ The trail: pinned section that glides sideways ============ */
const SHOTS = [
  { k: "g1", alt: "Snow slope and a jagged peak under drifting clouds", cap: "Above the snowline" },
  { k: "g4", alt: "Steep snowfield rising to a ridge under grey cloud", cap: "Whiteout on the ridge" },
  { k: "g3", alt: "Sunlight breaking through clouds over a misty valley", cap: "Sun through the clouds" },
  { k: "g2", alt: "The Ganga flowing past rocks and ghats with hills behind", cap: "By the river" },
  { k: "g7", alt: "Alpine valley full of boulders and green grass below misty peaks", cap: "Boulder valley" },
  { k: "g8", alt: "Grey storm clouds rolling over a forested mountain valley", cap: "Storm coming in" },
  { k: "g6", alt: "Rocky forest trail disappearing into the fog between pine trees", cap: "Into the fog" },
]

export function TrailGallery() {
  return (
    <section id="trail" aria-labelledby="trail-title" className="mx-auto w-full max-w-5xl scroll-mt-8 px-6 py-24 sm:py-32">
      <p className="mb-4 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
        <svg viewBox="0 0 12 10" className="size-3 text-primary" aria-hidden><path d="M6 0 12 10H0z" fill="currentColor" /></svg>
        Camp II <span className="h-px w-8 bg-border" /> The trail
      </p>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <h2 id="trail-title" className="font-display text-4xl leading-none sm:text-6xl">
          When I&apos;m not <span className="italic">shipping</span>, I&apos;m walking uphill.
        </h2>
        <div className="flex flex-wrap gap-5">
          <Link href="/travel" className="group inline-flex items-center gap-1.5 text-sm font-medium text-primary">
            Travel journal &amp; globe <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
          <Link href="/photography" className="group inline-flex items-center gap-1.5 text-sm font-medium text-primary">
            All photographs <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>

      {/* one big frame, four small, two wide: a simple photo wall */}
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {SHOTS.map((s, i) => (
          <li key={s.k} className={i === 0 ? "col-span-2 row-span-2" : i >= 5 ? "col-span-2" : ""}>
            <Rise delay={(i % 4) * 0.04} y={20} className="h-full">
              <figure className="group relative h-full overflow-hidden rounded-2xl bg-muted">
                <img
                  src={`/summit/${s.k}-800.webp`}
                  srcSet={`/summit/${s.k}-800.webp 800w, /summit/${s.k}-1600.webp 1600w`}
                  sizes={i === 0 || i >= 5 ? "(max-width: 768px) 100vw, 50vw" : "(max-width: 768px) 50vw, 25vw"}
                  alt={s.alt}
                  loading="lazy"
                  decoding="async"
                  className={`h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] ${
                    i === 0 ? "aspect-square" : i >= 5 ? "aspect-[2/1]" : "aspect-square"
                  }`}
                  style={{ filter: "var(--photo-filter)" }}
                />
                <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/60 to-transparent p-3 pt-10 font-mono text-[10px] uppercase tracking-[0.2em] text-white/90 opacity-0 transition-opacity duration-300 group-hover:opacity-100 sm:text-[11px]">
                  <span>{s.cap}</span>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                </figcaption>
              </figure>
            </Rise>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ============ Summit: contact, with the view from the top ============ */
export function SummitContact() {
  const ref = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] })
  const scale = useTransform(scrollYProgress, [0, 1], reduce ? [1, 1] : [1.3, 1])
  const y = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["-10%", "0%"])
  const radius = useTransform(scrollYProgress, [0, 0.8], reduce ? ["0px", "0px"] : ["48px", "0px"])
  const socials = Object.values(DATA.contact.social).filter((s) => s.navbar)

  return (
    <section ref={ref} id="contact" aria-labelledby="contact-title" className="relative">
      <motion.div className="relative min-h-svh overflow-hidden" style={{ borderTopLeftRadius: radius, borderTopRightRadius: radius }}>
        <motion.div className="absolute inset-0 will-change-transform" style={{ scale, y }}>
          <picture>
            <source media="(max-width: 900px)" srcSet="/summit/peak-1280.webp" />
            <img
              src="/summit/peak-2400.webp"
              alt="Snow summit under a deep blue sky, with ranges and clouds stretching to the horizon"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </picture>
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10" />

        <div className="relative mx-auto flex min-h-svh max-w-5xl flex-col justify-end px-6 pb-36 pt-32 text-white">
          <p className="mb-5 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.28em] text-white/70">
            <svg viewBox="0 0 12 10" className="size-3 text-white" aria-hidden><path d="M6 0 12 10H0z" fill="currentColor" /></svg>
            Summit <span className="h-px w-8 bg-white/30" /> Contact
          </p>
          <Rise>
            <h2 id="contact-title" className="font-display text-5xl leading-[0.95] sm:text-7xl md:text-8xl">
              Let&apos;s build something <span className="italic">worth the climb.</span>
            </h2>
          </Rise>
          <Rise delay={0.1}>
            <p className="mt-6 max-w-xl text-lg text-white/80">
              I&apos;m open to freelance projects and interesting full-time roles. Tell me what you&apos;re building —
              I reply to every real message.
            </p>
          </Rise>
          <Rise delay={0.2} className="mt-10 flex flex-wrap items-center gap-3">
            <a
              href={`mailto:${DATA.contact.email}`}
              className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-black transition-transform hover:-translate-y-0.5"
            >
              {DATA.contact.email}
              <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
            {socials.map((s) => (
              <a
                key={s.name}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-3.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/10"
              >
                <s.icon className="size-4" />
                {s.name}
              </a>
            ))}
          </Rise>
          <p className="mt-12 text-xs text-white/50">
            © {new Date().getFullYear()} {DATA.name} · <a href="/privacy" className="underline-offset-4 hover:text-white hover:underline">Privacy</a> ·{" "}
            <a href="/llms.txt" className="underline-offset-4 hover:text-white hover:underline">llms.txt</a> ·{" "}
            <a href="/blogs/rss.xml" className="underline-offset-4 hover:text-white hover:underline">RSS</a>
          </p>
        </div>
      </motion.div>
    </section>
  )
}

/* ============ Tools teaser (also great internal linking for SEO) ============ */
const CAT_LOOK: Record<string, { icon: string; tint: string }> = {
  Calculators: { icon: "＋", tint: "from-sky-500/15" },
  Developer: { icon: "{ }", tint: "from-violet-500/15" },
  Utilities: { icon: "✦", tint: "from-amber-500/15" },
  "Live Data": { icon: "◉", tint: "from-emerald-500/15" },
}

/**
 * Home-page tool shelf: a search-style entry, the seasonal pick, one card per
 * category and the browser toolkit, all plain links. The full list lives on /tools.
 */
export function ToolsShelf() {
  const order = ["Calculators", "Developer", "Utilities", "Live Data"] as const
  const PER_CATEGORY = 5
  const kitCount = KIT.filter((t) => !t.href).length
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {/* looks like search, goes to the hub */}
      <Rise className="md:col-span-2 lg:col-span-3">
        <Link
          href="/tools"
          className="group flex items-center gap-4 rounded-2xl border bg-card px-5 py-4 shadow-[0_18px_40px_-32px_rgba(0,0,0,0.5)] transition-colors hover:border-primary/40"
        >
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="flex-1 truncate text-muted-foreground">
            Search {TOOL_COUNT_ROUND} tools: compress a PDF, make an invoice, format JSON…
          </span>
          <span className="hidden items-center gap-1 rounded-full bg-foreground px-4 py-1.5 text-sm font-medium text-background sm:inline-flex">
            Open tools <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
        </Link>
      </Rise>

      {/* seasonal pick */}
      <Rise>
        <a
          href="/secret-santa"
          className="group relative flex h-full min-h-64 flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-red-600 via-red-700 to-emerald-800 p-6 text-white shadow-[0_24px_60px_-30px_rgba(185,28,28,0.7)] transition-transform hover:-translate-y-0.5"
        >
          <span aria-hidden className="pointer-events-none absolute -bottom-6 -right-4 select-none text-[8rem] leading-none opacity-25 transition-transform duration-500 group-hover:rotate-12">
            🎁
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.28em] text-red-100">New · for the holidays</span>
          <span className="relative">
            <span className="block font-display text-3xl leading-tight">Secret Santa generator</span>
            <span className="mt-2 block text-sm text-red-50/90">Add your group, hit draw, and everyone gets a private email with their giftee.</span>
            <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-red-700">
              Start a draw <ArrowUpRight className="size-4" />
            </span>
          </span>
        </a>
      </Rise>

      {order.map((cat, ci) => {
        const tools = TOOLS.filter((t) => t.category === cat)
        const look = CAT_LOOK[cat]
        return (
          <Rise key={cat} delay={(ci + 1) * 0.05}>
            <section className={`h-full rounded-3xl border bg-gradient-to-br ${look.tint} to-transparent to-60% bg-card p-5`}>
              <h3 className="mb-3 flex items-center gap-3">
                <span aria-hidden className="flex size-9 items-center justify-center rounded-xl border bg-background font-mono text-sm">
                  {look.icon}
                </span>
                <span className="font-display text-2xl leading-none">{cat}</span>
                <span className="ml-auto rounded-full border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{tools.length}</span>
              </h3>
              <ul className="-mx-1">
                {tools.slice(0, PER_CATEGORY).map((t) => {
                  const Icon = t.icon
                  return (
                    <li key={t.slug}>
                      <a href={`/${t.slug}`} className="group flex items-center gap-3 rounded-xl px-1 py-1.5 transition-colors hover:bg-background/80">
                        <Icon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden />
                        <span className="truncate text-[15px] leading-tight">{t.label}</span>
                        <ArrowUpRight className="ml-auto size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                      </a>
                    </li>
                  )
                })}
              </ul>
              {tools.length > PER_CATEGORY && (
                <Link href="/tools" className="mt-2 inline-block text-sm text-muted-foreground hover:text-primary">
                  +{tools.length - PER_CATEGORY} more
                </Link>
              )}
            </section>
          </Rise>
        )
      })}

      {/* the browser toolkit */}
      <Rise delay={0.25} className="md:col-span-2 lg:col-span-1">
        <section className="h-full rounded-3xl bg-foreground p-5 text-background">
          <h3 className="flex items-baseline justify-between">
            <span className="font-display text-2xl leading-none">The browser toolkit</span>
            <span className="font-mono text-[11px] opacity-60">{kitCount}</span>
          </h3>
          <p className="mt-2 text-sm opacity-70">Everything runs on your device. Pick a shelf:</p>
          <ul className="mt-4 grid grid-cols-2 gap-1.5">
            {KIT_CATS.map((c) => (
              <li key={c}>
                <a
                  href={`/tools?c=${encodeURIComponent(c)}`}
                  className="flex items-center justify-between rounded-lg bg-background/10 px-3 py-1.5 text-sm transition-colors hover:bg-background/20"
                >
                  {c}
                  <span className="font-mono text-[10px] opacity-60">{KIT.filter((t) => t.cat === c).length}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </Rise>
    </div>
  )
}
