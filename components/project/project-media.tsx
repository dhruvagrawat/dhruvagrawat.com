"use client"

import { useEffect, useRef } from "react"
import type { ProjectMeta } from "@/content/types"
import { ProjectCover, StatusBadge } from "./project-ui"

export const isVideo = (url: string) => /\.(mp4|webm)$/i.test(url)

/** A silent looping clip that only plays while it's on screen, and stays on its poster for reduced-motion users. */
export function LoopVideo({ src, poster, className = "", eager = false }: { src: string; poster?: string; className?: string; eager?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {})
        else v.pause()
      },
      { threshold: 0.35 }
    )
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload={eager ? "auto" : "none"}
      aria-hidden
      className={className}
    />
  )
}

/** The project's demo clip when it has one, otherwise its screenshot or generated poster. */
export function ProjectMedia({ p, className = "", eager = false }: { p: ProjectMeta; className?: string; eager?: boolean }) {
  if (!p.video) return <ProjectCover p={p} className={className} eager={eager} />
  return (
    <div className={`relative aspect-[16/9] overflow-hidden bg-muted ${className}`}>
      <LoopVideo
        src={p.video}
        poster={p.coverImage}
        eager={eager}
        className="size-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      />
      <StatusBadge p={p} />
    </div>
  )
}
