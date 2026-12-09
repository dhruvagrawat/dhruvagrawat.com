"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  Briefcase,
  Code2,
  Database,
  FileText,
  FolderArchive,
  Image as ImageIcon,
  Music,
  Palette,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Type,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

export type ExplorerItem = { s: string; n: string; d: string; c: string; a: string[]; h?: string }
export type Featured = { href: string; name: string; desc: string; group: string }
type Cat = { name: string; info: string; count: number }

const ICONS: Record<string, LucideIcon> = {
  Images: ImageIcon,
  PDF: FileText,
  Data: Database,
  Developer: Code2,
  Text: Type,
  Design: Palette,
  Files: FolderArchive,
  Utilities: Wrench,
  Business: Briefcase,
  Social: Share2,
  Security: ShieldCheck,
  Media: Music,
}
const href = (t: ExplorerItem) => t.h ?? `/tools/${t.s}`
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ")

function score(t: ExplorerItem, words: string[]) {
  const name = norm(t.n)
  const hay = `${name} ${norm(t.d)} ${t.s.replace(/-/g, " ")} ${t.c.toLowerCase()} ${t.a.join(" ").toLowerCase()}`
  let s = 0
  for (const w of words) {
    if (!hay.includes(w)) return 0
    s += name.startsWith(w) ? 6 : new RegExp(`\\b${w}`).test(name) ? 4 : name.includes(w) ? 3 : 1
  }
  return s
}

export function ToolExplorer({ items, cats, featured }: { items: ExplorerItem[]; cats: Cat[]; featured: Featured[] }) {
  const [q, setQ] = useState("")
  const [cat, setCat] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  // ?c=PDF and ?q=merge deep links (read after mount so the server HTML lists every tool)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const c = p.get("c")
    if (c && cats.some((x) => x.name === c)) setCat(c)
    if (p.get("q")) setQ(p.get("q")!)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !/input|textarea|select/i.test((e.target as HTMLElement).tagName)) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [cats])

  useEffect(() => {
    const p = new URLSearchParams()
    if (cat) p.set("c", cat)
    if (q.trim()) p.set("q", q.trim())
    const s = p.toString()
    window.history.replaceState(null, "", s ? `/tools?${s}` : "/tools")
  }, [cat, q])

  const words = norm(q).split(/\s+/).filter(Boolean)
  const results = useMemo(() => {
    const pool = cat ? items.filter((t) => t.c === cat || t.a.includes(cat)) : items
    if (!words.length) return pool
    return pool
      .map((t) => [t, score(t, words)] as const)
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, cat, q])

  const grouped = !words.length && !cat
  const current = cats.find((c) => c.name === cat)

  return (
    <div>
      {/* search + filters */}
      <div className="sticky top-0 z-20 -mx-1 mb-8 bg-background/85 px-1 pb-4 pt-3 backdrop-blur-md sm:-mx-4 sm:px-4">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              // a fresh search looks everywhere; pick a chip afterwards to narrow it
              if (!q.trim() && e.target.value.trim()) setCat(null)
              setQ(e.target.value)
            }}
            placeholder={`Search ${items.length} tools: “merge pdf”, “remove background”, “json to csv”…`}
            aria-label="Search tools"
            className="w-full rounded-2xl border bg-card py-3.5 pl-12 pr-24 text-base shadow-sm outline-none transition focus:border-primary/60 focus:ring-4 focus:ring-primary/10"
          />
          {q ? (
            <button type="button" onClick={() => setQ("")} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground hover:bg-muted" aria-label="Clear search">
              <X className="size-4" />
            </button>
          ) : (
            <kbd className="absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border bg-background px-2 py-0.5 font-mono text-xs text-muted-foreground sm:block">/</kbd>
          )}
        </label>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Categories">
          <Chip on={!cat} onClick={() => setCat(null)} label="All" count={items.length} />
          {cats.map((c) => (
            <Chip key={c.name} on={cat === c.name} onClick={() => setCat(cat === c.name ? null : c.name)} label={c.name} count={c.count} Icon={ICONS[c.name]} />
          ))}
        </div>
      </div>

      {grouped ? (
        <>
          {/* category overview */}
          <section aria-label="Categories" className="mb-16 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {cats.map((c) => {
              const I = ICONS[c.name] ?? Sparkles
              return (
                <a
                  key={c.name}
                  href={`#${c.name.toLowerCase()}`}
                  className="group flex flex-col gap-2 rounded-2xl border bg-card p-3 transition sm:gap-3 sm:p-4 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm"
                >
                  <span className="flex items-center justify-between">
                    <span className="flex size-8 items-center justify-center rounded-xl bg-muted sm:size-10 text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                      <I className="size-5" aria-hidden />
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">{c.count}</span>
                  </span>
                  <span>
                    <span className="block font-display text-xl leading-tight sm:text-2xl">{c.name}</span>
                    <span className="mt-1 line-clamp-2 hidden text-xs sm:block leading-relaxed text-muted-foreground">{c.info}</span>
                  </span>
                </a>
              )
            })}
          </section>

          {featured.length > 0 && (
            <section className="mb-16" aria-labelledby="live">
              <SectionHead id="live" title="Live & extras" sub="Standalone tools that fetch live data or run a service" />
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {featured.map((f) => (
                  <li key={f.href}>
                    <Link href={f.href} className="group flex h-full items-start justify-between gap-3 rounded-2xl border bg-card p-4 transition hover:border-primary/40">
                      <span className="min-w-0">
                        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{f.group}</span>
                        <span className="mt-1 block font-medium group-hover:text-primary">{f.name}</span>
                        <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{f.desc}</span>
                      </span>
                      <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {cats.map((c) => (
            <section key={c.name} id={c.name.toLowerCase()} className="mb-16 scroll-mt-40" aria-labelledby={`h-${c.name}`}>
              <SectionHead id={`h-${c.name}`} title={c.name} sub={c.info} count={c.count} Icon={ICONS[c.name]} onAll={() => (setCat(c.name), window.scrollTo({ top: 0, behavior: "smooth" }))} />
              <ToolGrid tools={items.filter((t) => t.c === c.name)} />
            </section>
          ))}
        </>
      ) : (
        <section aria-live="polite">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b pb-3">
            <h2 className="font-display text-3xl">
              {current ? current.name : "Results"}
              {words.length > 0 && <span className="text-muted-foreground"> for “{q.trim()}”</span>}
            </h2>
            <span className="font-mono text-xs text-muted-foreground">
              {results.length} {results.length === 1 ? "tool" : "tools"}
            </span>
          </div>
          {current && !words.length && <p className="-mt-2 mb-6 text-muted-foreground">{current.info}</p>}
          {results.length ? (
            <ToolGrid tools={results} showCat={!cat} />
          ) : (
            <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
              <p>No tool matches that yet.</p>
              {cat && (
                <button type="button" onClick={() => setCat(null)} className="mt-3 text-sm font-medium text-primary">
                  Search every category instead
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function Chip({ on, onClick, label, count, Icon }: { on: boolean; onClick: () => void; label: string; count: number; Icon?: LucideIcon }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition",
        on ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
      )}
    >
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {label}
      <span className={cn("font-mono text-[11px]", on ? "opacity-70" : "opacity-60")}>{count}</span>
    </button>
  )
}

function SectionHead({ id, title, sub, count, Icon, onAll }: { id: string; title: string; sub: string; count?: number; Icon?: LucideIcon; onAll?: () => void }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b pb-4">
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="flex size-10 items-center justify-center rounded-xl border bg-card text-primary">
            <Icon className="size-5" aria-hidden />
          </span>
        )}
        <div>
          <h2 id={id} className="font-display text-3xl leading-none">
            {title}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{sub}</p>
        </div>
      </div>
      {onAll && (
        <button type="button" onClick={onAll} className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground hover:text-primary">
          {count} tools · filter →
        </button>
      )}
    </div>
  )
}

function ToolGrid({ tools, showCat }: { tools: ExplorerItem[]; showCat?: boolean }) {
  return (
    <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((t) => (
        <li key={t.s}>
          <Link href={href(t)} className="group -mx-2 flex h-full flex-col rounded-xl px-2 py-2.5 transition-colors hover:bg-card">
            <span className="flex items-center gap-2">
              <span className="font-medium leading-snug group-hover:text-primary">{t.n}</span>
              {showCat && <span className="rounded-full border px-1.5 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{t.c}</span>}
            </span>
            <span className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{t.d}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
