import type { CSSProperties } from "react"
import { BRAND_ICONS } from "@/data/brand-icons"
import { STACK, type StackTool } from "@/data/stack"
import { allProjects } from "@/content/projects"
import { Java } from "@/components/ui/svgs/java"
import { Rise } from "@/components/summit/motion"

/* ── usage counts from the projects on this site ───────────────────────── */

const techs = allProjects.map((p) => p.technologies.map((t) => t.toLowerCase()))
const matches = (t: string, m: string) => (m.startsWith("=") ? t === m.slice(1) || new RegExp(`^${m.slice(1).replace(/[.+]/g, "\\$&")} \\d`).test(t) : t.includes(m))
export function usage(tool: StackTool) {
  if (!tool.match) return 0
  return techs.filter((list) => list.some((t) => tool.match!.some((m) => matches(t, m)))).length
}

/* ── logos ─────────────────────────────────────────────────────────────── */

// Marks Simple Icons doesn't carry, drawn simply in brand colours.
function Custom({ id, className }: { id: string; className?: string }) {
  switch (id) {
    case "java":
      return <Java className={className} />
    case "reactnative":
      return <Logo id="react" className={className} />
    case "slack":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="9" y="2" width="3.4" height="9" rx="1.7" fill="#36C5F0" />
          <rect x="2" y="11.6" width="9" height="3.4" rx="1.7" fill="#E01E5A" />
          <rect x="11.6" y="13" width="3.4" height="9" rx="1.7" fill="#ECB22E" />
          <rect x="13" y="9" width="9" height="3.4" rx="1.7" fill="#2EB67D" />
        </svg>
      )
    case "aws":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <text x="12" y="13" textAnchor="middle" fontSize="9.5" fontWeight="800" fontFamily="Arial, sans-serif" fill="currentColor">
            aws
          </text>
          <path d="M4 16.2c4.6 2.6 11 2.8 16 .2" stroke="#FF9900" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d="M18.2 15.2l2.3 1.1-1.2 2.1" stroke="#FF9900" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case "vscode":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <path d="M17.5 2.5 21 4.2v15.6l-3.5 1.7L8.3 13l-4 3.1L2.5 15V9l1.8-1.1 4 3.1z" fill="#007ACC" />
          <path d="M17.5 7.6 12 12l5.5 4.4z" fill="#fff" />
        </svg>
      )
    case "yolo":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="#00FFFF" strokeWidth="1.8" />
          <rect x="3" y="2.4" width="9" height="3.4" rx="1" fill="#00FFFF" />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" />
        </svg>
      )
  }
  return null
}

export function Logo({ id, className = "size-5" }: { id: string; className?: string }) {
  const b = BRAND_ICONS[id]
  if (!b) return <Custom id={id} className={className} />
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill={b.mono ? "currentColor" : b.hex}>
      <path d={b.path} />
    </svg>
  )
}

const tint = (id: string) => (BRAND_ICONS[id] && !BRAND_ICONS[id].mono ? BRAND_ICONS[id].hex : "currentColor")

/* ── section ───────────────────────────────────────────────────────────── */

export function StackSection() {
  const all = STACK.flatMap((g) => g.tools)
  const top = [...all]
    .map((t) => ({ t, n: usage(t) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 8)
  const max = top[0]?.n ?? 1

  return (
    <div className="mx-auto max-w-6xl px-6">
      {/* headline numbers */}
      <Rise>
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-3xl border bg-border">
          {[
            [all.length, "tools I work with"],
            [STACK.length, "areas, front to back"],
            [allProjects.length, "projects shipped with them"],
          ].map(([n, label]) => (
            <div key={label} className="bg-card px-4 py-6 sm:px-8 sm:py-8">
              <dt className="sr-only">{label}</dt>
              <dd className="font-display text-4xl leading-none sm:text-6xl">{n}</dd>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:text-[11px]">{label}</p>
            </div>
          ))}
        </dl>
      </Rise>

      <div className="mt-4 grid gap-4 lg:grid-cols-4">
        {/* most used, as bars */}
        <Rise className="lg:col-span-2">
          <div className="flex h-full flex-col rounded-3xl border bg-card p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">What I reach for most</p>
            <p className="mt-1 text-sm text-muted-foreground">Counted across the {allProjects.length} projects on this site.</p>
            <ol className="mt-6 space-y-3">
              {top.map(({ t, n }, i) => (
                <li key={t.name} className="grid grid-cols-[1.75rem_7.5rem_1fr_auto] items-center gap-3">
                  <Logo id={t.icon} className="size-6" />
                  <span className="truncate text-sm font-medium">{t.name}</span>
                  <span className="relative h-2.5 overflow-hidden rounded-full bg-muted">
                    <span
                      className="stack-bar absolute inset-y-0 left-0 rounded-full"
                      style={{ width: `${(n / max) * 100}%`, background: tint(t.icon), animationDelay: `${i * 70}ms` } as CSSProperties}
                    />
                  </span>
                  <span className="w-8 text-right font-mono text-xs tabular-nums text-muted-foreground">{n}</span>
                </li>
              ))}
            </ol>
          </div>
        </Rise>

        {STACK.map((g, gi) => (
          <Rise key={g.id} delay={(gi % 4) * 0.05} className={g.wide ? "lg:col-span-2" : ""}>
            <section aria-labelledby={`stack-${g.id}`} className="group/card flex h-full flex-col rounded-3xl border bg-card p-6 transition-shadow hover:shadow-[0_24px_50px_-30px_rgba(0,0,0,0.35)]">
              <header className="flex items-baseline justify-between gap-3">
                <h3 id={`stack-${g.id}`} className="font-display text-2xl leading-tight">
                  {g.title}
                </h3>
                <span className="font-mono text-[11px] text-muted-foreground">{String(gi + 1).padStart(2, "0")}</span>
              </header>
              <p className="mt-1 text-sm text-muted-foreground">{g.blurb}</p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {g.tools.map((t) => {
                  const n = usage(t)
                  return (
                    <li
                      key={t.name}
                      className="stack-chip inline-flex items-center gap-2 rounded-xl border bg-background/60 py-1.5 pl-2 pr-3 text-sm"
                      style={{ ["--brand" as string]: tint(t.icon) }}
                      title={n ? `Used in ${n} project${n > 1 ? "s" : ""} on this site` : t.work ? "Used at work" : undefined}
                    >
                      <Logo id={t.icon} className="size-[18px] shrink-0" />
                      {t.name}
                      {n > 0 && <span className="font-mono text-[10px] text-muted-foreground">×{n}</span>}
                      {t.work && <span className="rounded bg-muted px-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">work</span>}
                    </li>
                  )
                })}
              </ul>
            </section>
          </Rise>
        ))}
      </div>
    </div>
  )
}

/** Big logos gliding past, two rows in opposite directions. */
export function StackMarquee() {
  const ids = STACK.flatMap((g) => g.tools.map((t) => ({ id: t.icon, name: t.name })))
  const half = Math.ceil(ids.length / 2)
  const rows = [ids.slice(0, half), ids.slice(half)]
  return (
    <div className="pause-on-hover space-y-3 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]" aria-hidden>
      {rows.map((row, r) => (
        <div key={r} className={`flex w-max gap-3 ${r ? "animate-marquee-reverse" : "animate-marquee"}`}>
          {[...row, ...row].map((t, i) => (
            <span key={i} className="flex size-16 items-center justify-center rounded-2xl border bg-card sm:size-20" title={t.name}>
              <Logo id={t.id} className="size-8 sm:size-9" />
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}
