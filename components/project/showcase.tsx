/* eslint-disable @next/next/no-img-element */
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { projectYear } from "@/content/projects"
import { accentStyle, categoryLabel } from "./project-ui"
import { LoopVideo } from "./project-media"

/**
 * Home-page showcase: every featured project as a tile with its demo playing behind the caption.
 * The first is the large lead tile; the next two stack beside it; the rest run in threes.
 * The caption sits on a darkened, slightly blurred band so it stays readable over bright screenshots.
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
              className={`group relative block h-full overflow-hidden rounded-2xl border bg-black ${lead ? "aspect-[16/11] md:aspect-auto md:min-h-[28rem]" : "aspect-[16/11]"}`}
            >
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

              {/* darkening: a soft blur band under the caption plus a deep gradient */}
              <div
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-[70%] backdrop-blur-[3px]"
                style={{ maskImage: "linear-gradient(to top, #000 45%, transparent)", WebkitMaskImage: "linear-gradient(to top, #000 45%, transparent)" }}
              />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black from-[18%] via-black/80 via-[45%] to-transparent to-[80%]" />

              <div className={`absolute inset-x-0 bottom-0 text-white [text-shadow:0_1px_14px_rgba(0,0,0,0.9)] ${lead ? "p-6 sm:p-8" : "p-5"}`}>
                <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/80">
                  <span className="text-[var(--accent-project)] [filter:brightness(1.3)]">{String(i + 1).padStart(2, "0")}</span>
                  <span>{categoryLabel(p)}</span>
                  <span className="opacity-60">/</span>
                  <span>{projectYear(p)}</span>
                </p>
                <h3 className={`mt-1.5 flex items-center gap-2 font-display leading-none ${lead ? "text-5xl sm:text-6xl" : "text-[1.9rem]"}`}>
                  {p.title}
                  <ArrowUpRight className="size-5 -translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
                </h3>
                <p className={`mt-2 leading-relaxed text-white/90 ${lead ? "max-w-xl text-base sm:text-lg" : "line-clamp-2 text-sm"}`}>{p.description}</p>
              </div>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
