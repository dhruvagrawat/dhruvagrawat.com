"use client"

/* eslint-disable @next/next/no-img-element */
import { useEffect, type ReactNode } from "react"
import Link from "next/link"
import * as Dialog from "@radix-ui/react-dialog"
import { ArrowLeft, ArrowRight, ExternalLink, X } from "lucide-react"
import type { ProjectMeta } from "@/content/types"
import { projectYear } from "@/content/projects"
import { ForkNote, ProjectButtons, ProjectMetaLine, TechList, accentStyle, categoryLabel } from "./project-ui"
import { LoopVideo, ProjectMedia, isVideo } from "./project-media"

type Props = {
  p: ProjectMeta | null
  /** the write-up, already rendered from Markdown on the server */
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
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain p-0 outline-none sm:p-6 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4"
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          {p && (
            <div
              key={p.slug}
              style={accentStyle(p)}
              className="relative mx-auto max-w-5xl overflow-hidden bg-background shadow-2xl sm:rounded-[2rem] sm:border"
            >
              {/* top bar */}
              <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b bg-background/85 px-4 py-2.5 backdrop-blur-xl sm:px-6">
                <div className="flex items-center gap-1">
                  <button type="button" onClick={onPrev} className="rounded-full p-2 hover:bg-muted" aria-label="Previous project">
                    <ArrowLeft className="size-4" />
                  </button>
                  <button type="button" onClick={onNext} className="rounded-full p-2 hover:bg-muted" aria-label="Next project">
                    <ArrowRight className="size-4" />
                  </button>
                  <span className="ml-1 font-mono text-[11px] tracking-[0.18em] text-muted-foreground">{position}</span>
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

              {/* hero media */}
              <ProjectMedia p={p} eager className="border-b" />

              <div className="p-6 sm:p-10">
                <header>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <ProjectMetaLine p={p} />
                    <ForkNote p={p} />
                  </div>
                  <Dialog.Title className="mt-3 font-display text-5xl leading-[0.95] sm:text-6xl">{p.title}</Dialog.Title>
                  <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted-foreground sm:text-xl">{p.description}</p>
                  <div className="mt-7">
                    <ProjectButtons p={p} />
                  </div>
                </header>

                <div className="mt-12 grid gap-12 md:grid-cols-[1fr_14rem]">
                  <div className="min-w-0 space-y-10">
                    {p.highlights && p.highlights.length > 0 && (
                      <section aria-label="Highlights">
                        <h3 className="mb-5 font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">Highlights</h3>
                        <ul className="grid gap-3 sm:grid-cols-2">
                          {p.highlights.map((h) => (
                            <li key={h} className="flex gap-3 rounded-2xl border bg-card p-4 leading-relaxed">
                              <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-[var(--accent-project)]" />
                              {h}
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {details}

                    {!p.highlights?.length && !details && (
                      <p className="text-muted-foreground">A longer write-up for this one is coming soon.</p>
                    )}
                  </div>

                  <aside className="space-y-8 md:border-l md:pl-8">
                    <dl className="space-y-4 text-sm">
                      {facts.map(([k, v]) => (
                        <div key={k}>
                          <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{k}</dt>
                          <dd className="mt-1">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <div>
                      <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Built with</p>
                      <TechList items={p.technologies} />
                    </div>
                  </aside>
                </div>

                {p.galleryUrls && p.galleryUrls.length > 0 && (
                  <section aria-label="Gallery" className="mt-14">
                    <h3 className="mb-5 font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">Gallery</h3>
                    <div className="columns-2 gap-4 sm:columns-3 [&>*]:mb-4">
                      {p.galleryUrls.map((url, j) =>
                        isVideo(url) ? (
                          <LoopVideo key={url} src={url} className="w-full break-inside-avoid rounded-2xl border bg-black" />
                        ) : (
                          <img
                            key={url}
                            src={url}
                            alt={`${p.title}, screenshot ${j + 1}`}
                            loading="lazy"
                            className="w-full break-inside-avoid rounded-2xl border bg-muted"
                          />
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
