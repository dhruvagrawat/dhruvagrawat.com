"use client"

import { useEffect, useRef } from "react"
import { autoplayWhenVisible } from "./project-media"

/** Placed inside a README panel: its clips (GIFs on GitHub) play while they're on screen. */
export function ReadmeAutoplay() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const root = ref.current?.parentElement
    if (!root) return
    const stops = [...root.querySelectorAll<HTMLVideoElement>(".readme video")].map((v) => autoplayWhenVisible(v, 0.2))
    return () => stops.forEach((s) => s())
  }, [])
  return <span ref={ref} hidden />
}
