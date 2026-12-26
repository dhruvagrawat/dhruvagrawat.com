"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronDown, Search, X } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { ProjectCard } from "./project-card"
import { ProjectModal } from "./project-modal"

type Group = { id: string; label: string; blurb: string; projects: ProjectMeta[] }

/** sections with a wide lead project and two columns; every other section is a denser three-column index */
const FEATURE_SECTIONS = new Set(["products", "research"])
/** sections folded away behind a toggle when everything is listed */
const FOLDED_SECTIONS = new Set(["portfolios"])

/** Category chips + search over every project. With no filter it shows each category as its own section. */
export function ProjectsExplorer({ groups, details }: { groups: Group[]; details: Record<string, ReactNode> }) {
  const [active, setActive] = useState<string>("all")
  const [query, setQuery] = useState("")
  const top = useRef<HTMLDivElement>(null)
  /** pick a category; if the list is scrolled past, bring its start back into view */
  const pick = (id: string) => {
    setActive(id)
    const el = top.current
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const all = useMemo(() => groups.flatMap((g) => g.projects), [groups])

  /* the open popup lives in the URL (?p=<slug>) so it can be shared and linked to */
  const [openSlug, setOpenSlug] = useState<string | null>(null)
  useEffect(() => {
    const read = () => setOpenSlug(new URLSearchParams(location.search).get("p"))
    read()
    addEventListener("popstate", read)
    return () => removeEventListener("popstate", read)
  }, [])
  const open = useCallback((slug: string | null) => {
    setOpenSlug(slug)
    const url = new URL(location.href)
    if (slug) url.searchParams.set("p", slug)
    else url.searchParams.delete("p")
    history.replaceState(history.state, "", url)
  }, [])

  const q = query.trim().toLowerCase()
  const matches = (p: ProjectMeta) =>
    !q || [p.title, p.description, p.category, p.status ?? "", ...p.technologies].join(" ").toLowerCase().includes(q)

  const sections =
    active === "all" && !q
      ? groups
      : [
          {
            id: "results",
            label: active === "all" ? "Results" : (groups.find((g) => g.id === active)?.label ?? ""),
            blurb: active === "all" ? "" : (groups.find((g) => g.id === active)?.blurb ?? ""),
            projects: (active === "all" ? all : (groups.find((g) => g.id === active)?.projects ?? [])).filter(matches),
          },
        ]

  const order = sections.flatMap((s) => s.projects).length ? sections.flatMap((s) => s.projects) : all
  const idx = order.findIndex((p) => p.slug === openSlug)
  const current = idx >= 0 ? order[idx] : (all.find((p) => p.slug === openSlug) ?? null)
  const step = (d: number) => {
    const list = idx >= 0 ? order : all
    const i = list.findIndex((p) => p.slug === openSlug)
    open(list[(i + d + list.length) % list.length].slug)
  }

  const chip = (id: string, label: string, count: number) => (
    <button
      key={id}
      type="button"
      onClick={() => pick(id)}
      aria-pressed={active === id}
      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ${
        active === id ? "border-foreground bg-foreground text-background" : "bg-background/70 hover:bg-muted"
      }`}
    >
      {label}
      <span className={`font-mono text-[11px] ${active === id ? "opacity-70" : "text-muted-foreground"}`}>{count}</span>
    </button>
  )

  return (
    <div ref={top} className="scroll-mt-4">
      <div className="sticky top-2 z-20 -mx-2 mb-12 rounded-3xl border bg-background/80 p-2 backdrop-blur-xl">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:pb-0" role="toolbar" aria-label="Filter projects">
            {chip("all", "All", all.length)}
            {groups.map((g) => chip(g.id, g.label, g.projects.length))}
          </div>
          <label className="relative flex items-center lg:ml-auto lg:w-60">
            <Search className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
            <span className="sr-only">Search projects</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search: “Supabase”, “WebGL”…"
              className="w-full rounded-full border bg-background py-2 pl-10 pr-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground/40 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="absolute right-3 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                <X className="size-4" />
              </button>
            )}
          </label>
        </div>
      </div>

      <div className="space-y-24">
        {sections.map((s, si) => {
          const feature = FEATURE_SECTIONS.has(s.id) && s.projects.length > 2
          // wide cards: the first, and the last too when it would otherwise sit alone on its row
          const wide = (i: number) => feature && (i === 0 || (i === s.projects.length - 1 && (s.projects.length - 1) % 2 === 1))
          const dense = !FEATURE_SECTIONS.has(s.id) && s.id !== "results"
          const grid =
            s.projects.length === 0 ? (
              <p className="text-muted-foreground">Nothing matches “{query}”. Try a technology like “Next.js” or “Python”.</p>
            ) : (
              <ul className={`grid grid-cols-1 gap-x-8 gap-y-14 md:grid-cols-2 ${dense ? "lg:grid-cols-3" : ""}`}>
                {s.projects.map((p, i) => (
                  <li key={p.slug} className={wide(i) ? "md:col-span-2" : ""}>
                    <ProjectCard
                      p={p}
                      index={i}
                      size={wide(i) ? "lead" : dense ? "sm" : "md"}
                      eager={si === 0 && i < 3}
                      onOpen={() => open(p.slug)}
                    />
                  </li>
                ))}
              </ul>
            )
          const header = (
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <div>
                <h2 id={`cat-${s.id}`} className="font-display text-4xl leading-none sm:text-5xl">
                  {s.label}
                </h2>
                {s.blurb && <p className="mt-3 text-muted-foreground">{s.blurb}</p>}
              </div>
              <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
                {String(s.projects.length).padStart(2, "0")} {s.projects.length === 1 ? "project" : "projects"}
              </span>
            </div>
          )

          if (active === "all" && !q && FOLDED_SECTIONS.has(s.id))
            return (
              <section key={s.id} aria-labelledby={`cat-${s.id}`}>
                <details className="group/fold rounded-2xl border">
                  <summary className="flex cursor-pointer list-none items-center gap-6 p-6 sm:p-8 [&::-webkit-details-marker]:hidden">
                    <div className="flex-1">{header}</div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs text-muted-foreground transition-colors group-hover/fold:text-foreground">
                      <span className="group-open/fold:hidden">Show</span>
                      <span className="hidden group-open/fold:inline">Hide</span>
                      <ChevronDown className="size-3.5 transition-transform group-open/fold:rotate-180" />
                    </span>
                  </summary>
                  <div className="border-t p-6 sm:p-8">{grid}</div>
                </details>
              </section>
            )

          return (
            <section key={s.id} aria-labelledby={`cat-${s.id}`}>
              <header className="mb-10 border-b pb-5">{header}</header>
              {grid}
            </section>
          )
        })}
      </div>
      <ProjectModal
        p={current}
        details={current ? details[current.slug] : undefined}
        onClose={() => open(null)}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        position={current ? `${String((idx >= 0 ? idx : all.indexOf(current)) + 1).padStart(2, "0")} / ${String((idx >= 0 ? order : all).length).padStart(2, "0")}` : ""}
      />
    </div>
  )
}
