/* eslint-disable @next/next/no-img-element */
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { projectYear } from "@/content/projects"
import { accentStyle, categoryLabel } from "./project-ui"
import { LoopVideo } from "./project-media"

/**
 * Home-page showcase: every featured project as a tile with its demo playing above a solid caption.
 * The first is the large lead tile; the next two stack beside it; the rest run in threes.
 * Each tile opens the project's README popup on /projects.
 */
export function ProjectShowcase({ projects }: { projects: ProjectMeta[] }) {
  return (
    <ol className="grid gap-4 md:grid-cols-6 md:gap-5">
      {projects.map((p, i) => {
        const lead = i === 0
        return (
          <li key={p.slug} style={accentStyle(p)} className={lead ? "md:col-span-4 md:row-span-2" : "md:col-span-2"}>
            <Link
              href={`/projects?p=${p.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-colors duration-500 hover:border-[var(--accent-project)]/60"
            >
              <div className={`relative overflow-hidden bg-black ${lead ? "aspect-[16/10] md:aspect-auto md:min-h-[20rem] md:flex-1" : "aspect-[16/10]"}`}>
                {p.video ? (
                  <LoopVideo
                    src={p.video}
                    poster={p.coverImage}
                    eager={i < 3}
                    className="absolute inset-0 size-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                ) : p.coverImage ? (
                  <img src={p.coverImage} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-top" />
                ) : null}
              </div>

              <div className={`border-t ${lead ? "p-6 sm:p-7" : "p-5"}`}>
                <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  <span className="text-[var(--accent-project)]">{String(i + 1).padStart(2, "0")}</span>
                  <span>{categoryLabel(p)}</span>
                  <span className="opacity-50">/</span>
                  <span>{projectYear(p)}</span>
                </p>
                <h3 className={`mt-1.5 flex items-center gap-2 font-display leading-none ${lead ? "text-5xl" : "text-3xl"}`}>
                  {p.title}
                  <ArrowUpRight className="size-5 -translate-x-1 text-[var(--accent-project)] opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
                </h3>
                <p className={`mt-2 leading-relaxed text-foreground/80 ${lead ? "max-w-2xl text-[17px]" : "line-clamp-2 text-[15px]"}`}>{p.description}</p>
              </div>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
