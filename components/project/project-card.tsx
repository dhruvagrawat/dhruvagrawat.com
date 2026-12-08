"use client"

import { ArrowUpRight, Globe, Lock, Maximize2 } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { projectYear } from "@/content/projects"
import { Icons } from "@/components/icons"
import { accentStyle, categoryLabel } from "./project-ui"
import { ProjectMedia } from "./project-media"

/** The face of a project: demo clip, title, one-line pitch and quick links.
    Clicking the card opens the full overview (onOpen); the small link icons go straight out. */
export function ProjectCard({ p, onOpen, eager = false }: { p: ProjectMeta; onOpen: () => void; eager?: boolean }) {
  return (
    <article
      style={accentStyle(p)}
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border bg-card transition-all duration-500 hover:-translate-y-1 hover:border-[var(--accent-project)]/50 hover:shadow-[0_30px_70px_-35px_color-mix(in_oklch,var(--accent-project)_60%,transparent)]"
    >
      <ProjectMedia p={p} eager={eager} className="border-b" />

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          {projectYear(p)} <span className="mx-1.5 opacity-50">/</span> {categoryLabel(p)}
        </p>
        <h3 className="mt-2 font-display text-3xl leading-tight transition-colors group-hover:text-[var(--accent-project)]">
          {/* the whole card is this button (stretched over it) */}
          <button
            type="button"
            onClick={onOpen}
            aria-haspopup="dialog"
            className="text-left after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[var(--accent-project)]"
          >
            {p.title}
          </button>
        </h3>
        <p className="mt-2 line-clamp-2 text-muted-foreground">{p.description}</p>

        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <div className="flex items-center gap-1.5">
            {p.liveUrl && (
              <a
                href={p.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${p.title}: live site`}
                title="Live site"
                className="relative z-10 inline-flex items-center gap-1 rounded-full bg-[var(--accent-project)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
              >
                <Globe className="size-3.5" /> Live
              </a>
            )}
            {p.githubUrl && (
              <a
                href={p.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${p.title}: GitHub${p.repoPrivate ? " (private)" : ""}`}
                title={p.repoPrivate ? "Private repository: ask me for access" : "Source on GitHub"}
                className="relative z-10 inline-flex items-center gap-1 rounded-full border bg-background/60 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
              >
                <Icons.github className="size-3.5 fill-current" />
                {p.repoPrivate ? <Lock className="size-3 opacity-60" /> : <ArrowUpRight className="size-3" />}
              </a>
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors group-hover:text-[var(--accent-project)]">
            Overview <Maximize2 className="size-3.5 transition-transform group-hover:scale-110" />
          </span>
        </div>
      </div>
    </article>
  )
}
