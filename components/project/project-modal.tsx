"use client"

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, type ReactNode } from "react"
import Link from "next/link"
import * as Dialog from "@radix-ui/react-dialog"
import { ArrowLeft, ArrowRight, ExternalLink, X } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { projectYear } from "@/content/projects"
import { ForkNote, ProjectButtons, ProjectMetaLine, accentStyle, categoryLabel } from "./project-ui"
import { LoopVideo, ProjectMedia, isVideo } from "./project-media"

type Props = {
  p: ProjectMeta | null
  /** the README (or write-up), already rendered on the server */
  details?: ReactNode
  onClose: () => void
  onPrev: () => void
  onNext: () => void
  position: string
}

export function ProjectModal({ p, details, onClose, onPrev, onNext, position }: Props) {
  // ← → move between projects while the popup is open
  useEffect(() => {
    if (!p) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea")) return
      if (e.key === "ArrowLeft") onPrev()
      if (e.key === "ArrowRight") onNext()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [p, onPrev, onNext])

  // each project opens at the top
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (p) scroller.current?.scrollTo({ top: 0 })
  }, [p])

  const facts = p
    ? ([
        ["Category", categoryLabel(p)],
        ["Year", projectYear(p)],
        ["Role", p.role],
        ["Client", p.client],
        ["Team", p.teamSize ? (p.teamSize === 1 ? "Solo" : `${p.teamSize} people`) : undefined],
        ["Source", p.githubUrl ? (p.repoPrivate ? "Private repo" : "Open source") : undefined],
      ].filter((f) => Boolean(f[1])) as [string, string][])
    : []

  return (
    <Dialog.Root open={Boolean(p)} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content
          ref={scroller}
          aria-describedby={undefined}
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain p-0 outline-none sm:px-6 sm:py-8 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4"
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          {p && (
            <div
              key={p.slug}
              style={accentStyle(p)}
              className="relative mx-auto max-w-[62rem] overflow-hidden bg-background shadow-2xl sm:rounded-2xl sm:border"
            >
              {/* top bar */}
              <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b bg-background/85 px-3 py-2 backdrop-blur-xl sm:px-5">
                <div className="flex min-w-0 items-center gap-1">
                  <button type="button" onClick={onPrev} className="rounded-full p-2 hover:bg-muted" aria-label="Previous project">
                    <ArrowLeft className="size-4" />
                  </button>
                  <button type="button" onClick={onNext} className="rounded-full p-2 hover:bg-muted" aria-label="Next project">
                    <ArrowRight className="size-4" />
                  </button>
                  <span className="ml-1 hidden font-mono text-[11px] tracking-[0.18em] text-muted-foreground sm:inline">{position}</span>
                  <span className="ml-3 truncate font-display text-lg sm:ml-4">{p.title}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Link
                    href={`/projects/${p.slug}`}
                    className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground sm:inline-flex"
                  >
                    Full page <ExternalLink className="size-3.5" />
                  </Link>
                  <Dialog.Close className="rounded-full p-2 hover:bg-muted" aria-label="Close">
                    <X className="size-5" />
                  </Dialog.Close>
                </div>
              </div>

              <div className="px-5 pb-10 pt-7 sm:px-10 sm:pt-10">
                {/* header */}
                <header className="grid gap-8 md:grid-cols-[1fr_13rem]">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <ProjectMetaLine p={p} />
                      <ForkNote p={p} />
                    </div>
                    <Dialog.Title className="mt-3 font-display text-5xl leading-[0.95] sm:text-6xl">{p.title}</Dialog.Title>
                    <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">{p.description}</p>
                    <div className="mt-6">
                      <ProjectButtons p={p} />
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-3 self-end text-sm md:grid-cols-1 md:border-l md:pl-6">
                    {facts.map(([k, v]) => (
                      <div key={k}>
                        <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{k}</dt>
                        <dd className="mt-0.5">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </header>

                {/* the demo */}
                <div className="mt-9 overflow-hidden rounded-xl border">
                  <ProjectMedia p={p} eager aspect="aspect-[16/9]" />
                </div>

                <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{p.technologies.join("  ·  ")}</p>

                {p.highlights && p.highlights.length > 0 && (
                  <section aria-label="At a glance" className="mt-10">
                    <h3 className="mb-4 font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">At a glance</h3>
                    <ol className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                      {p.highlights.map((h, i) => (
                        <li key={h} className="flex gap-3 border-t pt-4 leading-relaxed">
                          <span className="font-mono text-xs text-[var(--accent-project)]">{String(i + 1).padStart(2, "0")}</span>
                          <span>{h}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {details && <div className="mt-12">{details}</div>}

                {p.galleryUrls && p.galleryUrls.length > 0 && (
                  <section aria-label="Gallery" className="mt-12">
                    <h3 className="mb-4 font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">More from {p.title}</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {p.galleryUrls.map((url, j) =>
                        isVideo(url) ? (
                          <LoopVideo key={url} src={url} className="aspect-video w-full rounded-xl border bg-black object-cover" />
                        ) : (
                          <img key={url} src={url} alt={`${p.title}, screenshot ${j + 1}`} loading="lazy" className="w-full rounded-xl border bg-muted" />
                        )
                      )}
                    </div>
                  </section>
                )}

                <div className="mt-14 flex items-center justify-between border-t pt-6">
                  <button type="button" onClick={onPrev} className="group inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                    <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" /> Previous
                  </button>
                  <button type="button" onClick={onNext} className="group inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                    Next <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
