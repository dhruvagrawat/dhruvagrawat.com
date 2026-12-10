/* eslint-disable @next/next/no-img-element */
import { ArrowUpRight, GitFork, Lock } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { PROJECT_CATEGORIES } from "@/content/types"
import { projectYear } from "@/content/projects"
import { Icons } from "@/components/icons"

/** Accent colour for a project, as a CSS variable (falls back to the site's primary colour). */
export const accentStyle = (p: ProjectMeta) =>
  ({ "--accent-project": p.accent ?? "var(--primary)" }) as React.CSSProperties

export const categoryLabel = (p: ProjectMeta) => PROJECT_CATEGORIES.find((c) => c.id === p.category)?.label ?? ""

const isLive = (status?: string) => ["active", "in development"].includes(status?.toLowerCase() ?? "")
const isBuilding = (status?: string) => status?.toLowerCase() === "in development"

export function ProjectMetaLine({ p }: { p: ProjectMeta }) {
  const year = projectYear(p)
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
      {year && <span>{year}</span>}
      {p.status && (
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={`size-1.5 rounded-full ${
              p.status.toLowerCase() === "active"
                ? "bg-emerald-500"
                : p.status.toLowerCase() === "in development"
                  ? "bg-amber-500"
                  : "bg-muted-foreground/50"
            }`}
          />
          {p.status}
        </span>
      )}
    </p>
  )
}

export function TechList({ items, max }: { items: string[]; max?: number }) {
  const shown = max ? items.slice(0, max) : items
  const rest = items.length - shown.length
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Built with">
      {shown.map((t) => (
        <li key={t} className="rounded-full border px-3 py-1 font-mono text-[11px] text-muted-foreground">
          {t}
        </li>
      ))}
      {rest > 0 && (
        <li className="rounded-full px-2 py-1 font-mono text-[11px] text-muted-foreground" title={items.slice(shown.length).join(", ")}>
          +{rest}
        </li>
      )}
    </ul>
  )
}

export type ProjectLink = { label: string; href: string; kind: "live" | "github" | "other"; private?: boolean }

/** All outbound links for a project, in one list: live site, source, then any extras. */
export function projectLinks(p: ProjectMeta): ProjectLink[] {
  return [
    ...(p.liveUrl ? [{ label: "Live site", href: p.liveUrl, kind: "live" as const }] : []),
    ...(p.githubUrl
      ? [{ label: p.repoPrivate ? "GitHub · private" : "GitHub", href: p.githubUrl, kind: "github" as const, private: p.repoPrivate }]
      : []),
    ...(p.links ?? []).map((l) => ({
      ...l,
      kind: l.href.includes("github.com") ? ("github" as const) : ("other" as const),
      private: /private/i.test(l.label),
    })),
  ]
}

/** Pill buttons for a project's links. `size="sm"` for cards. */
export function ProjectButtons({ p, size = "md" }: { p: ProjectMeta; size?: "sm" | "md" }) {
  const links = projectLinks(p)
  if (links.length === 0) return null
  const pad = size === "sm" ? "px-3.5 py-1.5 text-xs" : "px-5 py-2.5 text-sm"
  const icon = size === "sm" ? "size-3.5" : "size-4"
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((l) => (
        <a
          key={l.href}
          href={l.href}
          {...(l.href.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })}
          title={l.private ? "Private repository: ask me for access" : undefined}
          className={`group/btn relative z-10 inline-flex items-center gap-1.5 rounded-full font-medium transition-colors ${pad} ${
            l.kind === "live" ? "bg-[var(--accent-project)] text-white hover:opacity-90" : "border bg-background/60 hover:bg-muted"
          }`}
        >
          {l.kind === "github" && <Icons.github className={`${icon} fill-current`} />}
          {l.label.replace(/ · private| \(private\)/i, "")}
          {l.private ? (
            <Lock className={`${icon} opacity-60`} aria-label="private" />
          ) : (
            <ArrowUpRight className={`${icon} transition-transform group-hover/btn:-translate-y-0.5 group-hover/btn:translate-x-0.5`} />
          )}
        </a>
      ))}
    </div>
  )
}

export function ForkNote({ p }: { p: ProjectMeta }) {
  if (!p.forkOf) return null
  return (
    <span className="relative z-10 inline-flex items-center gap-1 text-xs text-muted-foreground">
      <GitFork className="size-3.5" /> Fork of{" "}
      <a href={p.forkOf.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
        {p.forkOf.name}
      </a>
    </span>
  )
}

/** Status pill shown over a project's media (pulses while active or in development). */
export function StatusBadge({ p }: { p: ProjectMeta }) {
  if (!p.status) return null
  return (
    <span className="absolute left-3 top-3 z-[1] inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white backdrop-blur">
      {isLive(p.status) && (
        <span className="relative flex size-1.5">
          <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-75 ${isBuilding(p.status) ? "bg-amber-400" : "bg-emerald-400"}`} />
          <span className={`relative inline-flex size-1.5 rounded-full ${isBuilding(p.status) ? "bg-amber-400" : "bg-emerald-400"}`} />
        </span>
      )}
      {p.status}
    </span>
  )
}

/** Screenshot, or a typeset poster in the project's accent colour when there isn't one. */
export function ProjectCover({ p, className = "", eager = false }: { p: ProjectMeta; className?: string; eager?: boolean }) {
  if (p.coverImage) {
    return (
      <div className={`relative overflow-hidden bg-muted ${className}`}>
        <img
          src={p.coverImage}
          alt={`Screenshot of ${p.title}`}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="size-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.025]"
        />
      </div>
    )
  }

  return (
    <div
      aria-hidden
      className={`relative flex flex-col justify-between overflow-hidden p-5 sm:p-7 ${className}`}
      style={{ background: "color-mix(in oklch, var(--accent-project) 14%, oklch(0.16 0.015 258))" }}
    >
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.22em] text-white/55">
        <span>{categoryLabel(p)}</span>
        <span>{projectYear(p)}</span>
      </div>
      <p className="font-display text-4xl leading-[0.95] text-white transition-transform duration-700 group-hover:translate-x-1 sm:text-5xl">
        {p.title}
        <span className="text-[var(--accent-project)]">.</span>
      </p>
      <div className="flex items-end justify-between gap-4">
        <p className="line-clamp-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/45">{p.technologies.slice(0, 4).join("  ·  ")}</p>
        <span className="h-px w-16 shrink-0 bg-[var(--accent-project)]" />
      </div>
    </div>
  )
}
