"use client"

import { ArrowUpRight, Lock } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { projectYear } from "@/content/projects"
import { accentStyle } from "./project-ui"
import { ProjectMedia } from "./project-media"

const statusDot = (s?: string) =>
  s?.toLowerCase() === "active" ? "bg-emerald-400" : s?.toLowerCase() === "in development" ? "bg-amber-400" : ""

/**
 * The face of a project, laid out like an index entry: the moving demo, then title, one line and links.
 * The whole card opens the README popup (onOpen); the Live / Code links go straight out.
 * `size`: "lead" is the wide first entry of a section, "sm" is for the denser three-column sections.
 */
export function ProjectCard({
  p,
  onOpen,
  index,
  eager = false,
  size = "md",
}: {
  p: ProjectMeta
  onOpen: () => void
  index?: number
  eager?: boolean
  size?: "lead" | "md" | "sm"
}) {
  const lead = size === "lead"
  const dot = statusDot(p.status)
  return (
    <article style={accentStyle(p)} className={`group relative ${lead ? "grid grid-cols-1 gap-6 md:grid-cols-[1.45fr_1fr] md:items-end md:gap-10" : "flex flex-col"}`}>
      <div className="relative overflow-hidden rounded-xl border bg-muted transition-[border-color] duration-500 group-hover:border-[var(--accent-project)]/60">
        <ProjectMedia p={p} eager={eager} aspect={lead ? "aspect-[16/10]" : "aspect-[16/10]"} />
        <span className="pointer-events-none absolute bottom-3 left-3 translate-y-1 rounded-md bg-black/70 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white opacity-0 backdrop-blur transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          Read more
        </span>
      </div>

      <div className={lead ? "md:pb-2" : "pt-4"}>
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          {index !== undefined && <span className="text-[var(--accent-project)]">{String(index + 1).padStart(2, "0")}</span>}
          <span>{projectYear(p)}</span>
          {dot && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
              {p.status}
            </span>
          )}
        </p>
        <h3 className={`mt-2 font-display leading-[1.02] ${lead ? "text-4xl sm:text-5xl" : size === "sm" ? "text-[1.7rem]" : "text-[2rem]"}`}>
          {/* the whole card is this button (stretched over it) */}
          <button
            type="button"
            onClick={onOpen}
            aria-haspopup="dialog"
            className="text-left decoration-[var(--accent-project)] decoration-1 underline-offset-[6px] after:absolute after:inset-0 group-hover:underline focus-visible:outline-none focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-[var(--accent-project)]"
          >
            {p.title}
          </button>
        </h3>
        <p className={`mt-2 text-muted-foreground ${lead ? "text-lg leading-relaxed" : "line-clamp-2 text-[15px] leading-relaxed"}`}>{p.description}</p>

        <div className="mt-4 flex items-center justify-between gap-4 border-t pt-3 font-mono text-[11px] uppercase tracking-[0.14em]">
          <span className="min-w-0 truncate text-muted-foreground">{p.technologies.slice(0, lead ? 5 : 3).join(" · ")}</span>
          <span className="flex shrink-0 items-center gap-4">
            {p.liveUrl && (
              <a
                href={p.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${p.title}: live site`}
                className="relative z-10 inline-flex items-center gap-0.5 text-foreground transition-colors hover:text-[var(--accent-project)]"
              >
                Live <ArrowUpRight className="size-3.5" />
              </a>
            )}
            {p.githubUrl && (
              <a
                href={p.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${p.title}: source on GitHub${p.repoPrivate ? " (private)" : ""}`}
                title={p.repoPrivate ? "Private repository: ask me for access" : "Source on GitHub"}
                className="relative z-10 inline-flex items-center gap-0.5 text-foreground transition-colors hover:text-[var(--accent-project)]"
              >
                Code {p.repoPrivate ? <Lock className="size-3 opacity-60" /> : <ArrowUpRight className="size-3.5" />}
              </a>
            )}
          </span>
        </div>
      </div>
    </article>
  )
}
