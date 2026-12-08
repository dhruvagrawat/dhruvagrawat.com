import Link from "next/link"
import { ArrowRight } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { projectYear } from "@/content/projects"
import { ForkNote, ProjectButtons, ProjectCover, TechList, accentStyle, categoryLabel } from "./project-ui"

/** A project as a card: cover, title, summary, stack and its live / GitHub buttons.
    The whole card opens /projects/<slug>; the buttons sit above that link. */
export function ProjectCard({ p, eager = false }: { p: ProjectMeta; eager?: boolean }) {
  return (
    <article
      style={accentStyle(p)}
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border bg-card transition-all duration-500 hover:-translate-y-1 hover:border-[var(--accent-project)]/50 hover:shadow-[0_30px_70px_-35px_color-mix(in_oklch,var(--accent-project)_55%,transparent)]"
    >
      <ProjectCover p={p} eager={eager} className="border-b" />

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            {projectYear(p)} <span className="mx-1.5 opacity-50">/</span> {categoryLabel(p)}
          </p>
          <ForkNote p={p} />
        </div>

        <h3 className="mt-3 font-display text-3xl leading-tight transition-colors group-hover:text-[var(--accent-project)]">
          <Link href={`/projects/${p.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {p.title}
          </Link>
        </h3>
        <p className="mt-3 leading-relaxed text-muted-foreground">{p.description}</p>

        <div className="mt-5">
          <TechList items={p.technologies} max={5} />
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
          <ProjectButtons p={p} size="sm" />
          <span className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors group-hover:text-[var(--accent-project)]">
            Details <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
      </div>
    </article>
  )
}
