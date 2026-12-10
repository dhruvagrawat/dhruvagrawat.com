"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Disc3, Headphones, Power } from "lucide-react"
import type { MusicMeta } from "@/content/types"
import type { DJEngine } from "./edm/engine"
import { DJBooth } from "./edm/dj-booth"
import { Crowd } from "./edm/crowd"
import { MusicCard } from "./music-card"
import { MusicPlayer } from "./music-player"

export function MusicPageClient({ tracks }: { tracks: MusicMeta[] }) {
  const engineRef = useRef<DJEngine | null>(null)
  const [powered, setPowered] = useState(false)
  const [booting, setBooting] = useState(false)
  const [currentTrack, setCurrentTrack] = useState<MusicMeta | null>(null)
  const [autoPlay, setAutoPlay] = useState(false)
  const getEngine = useCallback(() => engineRef.current, [])

  // The whole site switches to club mode while you're on this page.
  useEffect(() => {
    const html = document.documentElement
    html.classList.add("edm")
    return () => {
      html.classList.remove("edm")
      engineRef.current?.dispose()
      engineRef.current = null
    }
  }, [])

  const powerOn = async () => {
    if (engineRef.current || booting) return
    setBooting(true)
    const { DJEngine } = await import("./edm/engine")
    const eng = new DJEngine()
    await eng.resume()
    engineRef.current = eng
    setPowered(true)
    setBooting(false)
  }

  return (
    <div className="relative -mx-6 px-4 sm:px-6">
      {/* club backdrop */}
      <div aria-hidden className="edm-backdrop pointer-events-none fixed inset-0 -z-10" />

      <header className="relative mx-auto max-w-6xl pt-4 text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.5em] text-white/60">Dhruv Agrawat · live from the browser</p>
        <h1 className="edm-title mt-4 text-[clamp(3.2rem,12vw,9rem)] font-black italic leading-[0.85] tracking-tighter">
          After<span className="block">Hours</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-balance text-white/70">
          A two-deck mixer that runs entirely in your browser. Five original loops, stems you can kill, EQs, filters, FX and
          pads. Load your own tracks if you like. The crowd dances to whatever you play.
        </p>
        {!powered && (
          <button
            type="button"
            onClick={powerOn}
            disabled={booting}
            className="edm-power mt-8 inline-flex items-center gap-3 rounded-full px-8 py-4 text-sm font-black uppercase tracking-[0.25em] text-black"
          >
            <Power className="size-5" /> {booting ? "Warming up…" : "Power on the decks"}
          </button>
        )}
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.3em] text-white/40">
          <Headphones className="mr-1 inline size-3" /> Headphones recommended · Q / P play decks · 1–8 fire pads
        </p>
      </header>

      <section aria-label="DJ booth" className={`relative mx-auto mt-12 max-w-6xl transition-opacity ${powered ? "" : "pointer-events-none opacity-40 blur-[1px]"}`}>
        <DJBooth engine={getEngine} />
      </section>

      <section aria-label="Crowd" className="relative mx-auto mt-6 max-w-6xl">
        <Crowd engine={getEngine} running={powered} />
      </section>

      <section id="releases" className="relative mx-auto mt-24 max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-[#22d3ee]">Original productions</p>
            <h2 className="edm-title mt-2 text-5xl font-black italic tracking-tighter sm:text-6xl">Releases</h2>
          </div>
          <p className="max-w-sm text-sm text-white/60">EDM I make in the studio: big room, future bass, melodic techno. New drops land here first.</p>
        </div>

        {tracks.length === 0 ? (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {["Drop 01", "Drop 02", "Drop 03", "Drop 04"].map((name, i) => (
              <div key={name} className="edm-panel group relative overflow-hidden p-4 sm:p-5">
                <div className="relative mx-auto aspect-square w-3/4">
                  <Disc3
                    className="size-full text-white/10 transition-colors group-hover:text-white/25"
                    style={{ animation: `edm-spin ${6 + i}s linear infinite` }}
                    strokeWidth={0.6}
                  />
                </div>
                <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.3em] text-white/40">{name}</p>
                <p className="mt-1 text-sm font-black uppercase italic sm:text-lg tracking-tight text-white/80">In the studio</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="music-grid mt-8">
            {tracks.map((t) => (
              <MusicCard
                key={t.slug}
                music={t}
                isPlaying={currentTrack?.slug === t.slug}
                onClick={() => {
                  setCurrentTrack(t)
                  setAutoPlay(true)
                }}
              />
            ))}
          </div>
        )}
      </section>

      {tracks.length > 0 && (
        <MusicPlayer
          currentTrack={currentTrack}
          playlist={tracks}
          autoPlay={autoPlay}
          onTrackChange={(t) => {
            setCurrentTrack(t)
            setAutoPlay(true)
          }}
        />
      )}
    </div>
  )
}
