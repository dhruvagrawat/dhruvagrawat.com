"use client"

import { useEffect, useRef } from "react"
import type { ProjectMeta } from "@/content/types"
import { ProjectCover } from "./project-ui"

export const isVideo = (url: string) => /\.(mp4|webm)$/i.test(url)

const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches

/** Play a muted clip while it's on screen and pause it when it isn't. Returns a cleanup. */
export function autoplayWhenVisible(v: HTMLVideoElement, threshold = 0.25) {
  if (reducedMotion()) return () => {}
  // autoplay is only allowed for muted video, and React doesn't always reflect `muted` before play()
  v.muted = true
  v.defaultMuted = true
  v.playsInline = true
  const io = new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) {
        if (v.preload === "none") v.preload = "auto"
        v.play().catch(() => {})
      } else v.pause()
    },
    { threshold }
  )
  io.observe(v)
  return () => io.disconnect()
}

/** A silent looping clip that only plays while it's on screen, and stays on its poster for reduced-motion users. */
export function LoopVideo({ src, poster, className = "" }: { src: string; poster?: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => (ref.current ? autoplayWhenVisible(ref.current) : undefined), [src])
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      // nothing downloads until the clip scrolls into view (autoplayWhenVisible switches it to "auto");
      // without a poster, fetch just enough for the first frame so the box isn't empty.
      preload={poster ? "none" : "metadata"}
      aria-hidden
      className={className}
    />
  )
}

/** The project's demo clip when it has one, otherwise its screenshot or generated poster. */
export function ProjectMedia({
  p,
  className = "",
  eager = false,
  aspect = "aspect-[16/10]",
}: {
  p: ProjectMeta
  className?: string
  eager?: boolean
  aspect?: string
}) {
  if (!p.video) return <ProjectCover p={p} className={`${aspect} ${className}`} eager={eager} />
  return (
    <div className={`relative overflow-hidden bg-muted ${aspect} ${className}`}>
      <LoopVideo
        src={p.video}
        poster={p.coverImage}
        className="size-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.025]"
      />
    </div>
  )
}
