import { DATA } from "@/data/resume"
import { Rise } from "./motion"

/* ── dates ─────────────────────────────────────────────────────────────── */

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
const NOW = new Date()
/** "April 2026" → months since year 0; "Present" → this month. */
function toMonth(s: string) {
  if (/present/i.test(s)) return NOW.getFullYear() * 12 + NOW.getMonth()
  const [m, y] = s.trim().split(/\s+/)
  return +y * 12 + Math.max(0, MONTHS.indexOf(m.toLowerCase()))
}
function span(months: number) {
  const y = Math.floor(months / 12)
  const m = months % 12
  return [y && `${y} yr`, m && `${m} mo`].filter(Boolean).join(" ") || "1 mo"
}
const shortDate = (s: string) => (/present/i.test(s) ? "Now" : s.replace(/^(\w{3})\w*/, "$1"))
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")

function kind(title: string, badges: readonly string[]) {
  const t = `${title} ${badges.join(" ")}`.toLowerCase()
  if (/founder/.test(t)) return "Founder"
  if (/intern/.test(t)) return "Internship"
  if (/freelance|self-employed/.test(t)) return "Freelance"
  return "Full-time"
}
const KIND_STYLE: Record<string, string> = {
  Founder: "bg-primary",
  "Full-time": "bg-foreground/75",
  Freelance: "bg-amber-500",
  Internship: "bg-foreground/35",
}

const ROLES = DATA.work.map((w) => {
  const from = toMonth(w.start)
  const to = toMonth(w.end) + 1
  return { ...w, id: `work-${slug(w.company)}`, from, to, months: to - from, now: /present/i.test(w.end), kind: kind(w.title, w.badges) }
})

const COUNTRIES = new Set(
  ROLES.map((r) => r.location.replace(/^Remote\s*\(?|\)$/g, "").split(",").pop()!.trim()).filter(Boolean),
).size

/* ── section ───────────────────────────────────────────────────────────── */

export function WorkTrail() {
  const first = Math.min(...ROLES.map((r) => r.from))
  const lastYear = NOW.getFullYear() + 1
  const startYear = Math.floor(first / 12)
  const lo = startYear * 12
  const hi = lastYear * 12
  const pct = (m: number) => ((m - lo) / (hi - lo)) * 100
  const years = Array.from({ length: lastYear - startYear + 1 }, (_, i) => startYear + i)
  const running = ROLES.filter((r) => r.now).length
  const totalYears = Math.floor((toMonth("Present") - first) / 12)

  // Current roles lead, then everything else newest first.
  const cards = [...ROLES].sort((a, b) => Number(b.now) - Number(a.now) || b.from - a.from)

  return (
    <div className="space-y-4">
      {/* numbers */}
      <Rise>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border bg-border sm:grid-cols-4">
          {[
            [`${totalYears}+`, "years building"],
            [ROLES.length, "roles"],
            [running, "running right now"],
            [COUNTRIES, "countries worked with"],
          ].map(([n, label]) => (
            <div key={label} className="bg-card px-5 py-6 sm:px-7">
              <dt className="sr-only">{label}</dt>
              <dd className="font-display text-4xl leading-none sm:text-5xl">{n}</dd>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
            </div>
          ))}
        </dl>
      </Rise>

      {/* career map: every role on one time axis, so overlaps are obvious */}
      <Rise>
        <figure className="rounded-3xl border bg-card p-5 sm:p-7">
          <figcaption className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">Career map</span>
            <span className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              {Object.entries(KIND_STYLE).map(([k, c]) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={`size-2.5 rounded-full ${c}`} /> {k}
                </span>
              ))}
            </span>
          </figcaption>

          <div className="grid grid-cols-[6.5rem_1fr] gap-x-3 sm:grid-cols-[10rem_1fr]">
            {/* year ruler */}
            <span />
            <div className="relative mb-2 h-4">
              {years.map((y) => (
                <span key={y} className="absolute -translate-x-1/2 font-mono text-[10px] text-muted-foreground" style={{ left: `${pct(y * 12)}%` }}>
                  {y}
                </span>
              ))}
            </div>

            {ROLES.map((r) => (
              <a key={r.id} href={`#${r.id}`} className="group contents">
                <span className="truncate py-1.5 text-right text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground sm:text-sm">
                  {r.company}
                </span>
                <span className="relative block py-1.5">
                  {/* year gridlines */}
                  {years.map((y) => (
                    <span key={y} aria-hidden className="absolute inset-y-0 w-px bg-border/70" style={{ left: `${pct(y * 12)}%` }} />
                  ))}
                  <span
                    className={`work-bar relative block h-4 rounded-full transition-[filter,transform] group-hover:scale-y-125 group-hover:brightness-110 ${KIND_STYLE[r.kind]}`}
                    style={{ marginLeft: `${pct(r.from)}%`, width: `max(10px, ${pct(r.to) - pct(r.from)}%)` }}
                    title={`${r.company}: ${r.start} – ${r.end} (${span(r.months)})`}
                  >
                    {r.now && <span className="absolute -right-1 top-1/2 size-3 -translate-y-1/2 animate-ping rounded-full bg-emerald-500/70" />}
                  </span>
                </span>
              </a>
            ))}
          </div>
        </figure>
      </Rise>

      {/* the roles */}
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((r, i) => (
          <li
            key={r.id}
            id={r.id}
            className={`scroll-mt-24 ${i === 0 ? "sm:col-span-2" : ""} ${i === cards.length - 1 && cards.length % 3 === 0 ? "sm:col-span-2 lg:col-span-3" : ""}`}
          >
            <Rise delay={(i % 3) * 0.05} className="h-full">
              <article
                className={`flex h-full flex-col rounded-3xl border p-6 transition-shadow hover:shadow-[0_24px_50px_-30px_rgba(0,0,0,0.35)] ${
                  r.now ? "border-primary/30 bg-[color-mix(in_oklab,var(--primary)_7%,var(--card))]" : "bg-card"
                } ${i === 0 ? "sm:p-8" : ""}`}
              >
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                  <span className={`size-2 rounded-full ${KIND_STYLE[r.kind]}`} />
                  {r.kind}
                  <span className="text-border">/</span>
                  {span(r.months)}
                  {r.now && (
                    <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-500/10 px-2 py-0.5 font-sans text-[11px] font-medium normal-case tracking-normal text-emerald-700 dark:text-emerald-400">
                      <span className="size-1.5 rounded-full bg-emerald-500" /> Now
                    </span>
                  )}
                </div>
                <h3 className={`mt-4 font-display leading-tight ${i === 0 ? "text-4xl sm:text-5xl" : "text-2xl sm:text-3xl"}`}>{r.company}</h3>
                <p className="mt-1 text-sm font-medium">{r.title}</p>
                <p className={`mt-3 flex-1 leading-relaxed text-muted-foreground ${i === 0 ? "max-w-2xl text-base" : "text-[15px]"}`}>{r.description}</p>
                <p className="mt-5 flex items-center justify-between gap-3 border-t pt-4 font-mono text-[11px] text-muted-foreground">
                  <span>
                    <time>{shortDate(r.start)}</time> – <time>{shortDate(r.end)}</time>
                  </span>
                  <span className="truncate">{r.location}</span>
                </p>
              </article>
            </Rise>
          </li>
        ))}
      </ol>
    </div>
  )
}
