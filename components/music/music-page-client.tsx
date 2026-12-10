"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Disc3, Headphones, Pause, Play, Power } from "lucide-react"
import type { MusicMeta } from "@/content/types"
import type { DJEngine } from "./edm/engine"
import { DJBooth, type DeckLoad } from "./edm/dj-booth"
import { Crowd } from "./edm/crowd"
import { MusicPlayer } from "./music-player"

export function MusicPageClient({ tracks }: { tracks: MusicMeta[] }) {
  const engineRef = useRef<DJEngine | null>(null)
  const [powered, setPowered] = useState(false)
  const [booting, setBooting] = useState(false)
  const [currentTrack, setCurrentTrack] = useState<MusicMeta | null>(null)
  const [autoPlay, setAutoPlay] = useState(false)
  const [deckLoad, setDeckLoad] = useState<DeckLoad | null>(null)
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

  const toDeck = async (t: MusicMeta, deck: "A" | "B") => {
    if (!t.audioUrl) return
    if (!engineRef.current) await powerOn()
    setDeckLoad({ deck, name: t.title, url: t.audioUrl, n: Date.now() })
    document.querySelector('[aria-label="DJ booth"]')?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const fmt = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "")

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
        <DJBooth engine={getEngine} load={deckLoad} />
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
          <p className="max-w-sm text-sm text-white/60">UK garage, house and breaks with chopped-up vocal hooks. Play them here, or throw them on a deck and mix them.</p>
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
          <ol className="mt-8 grid gap-4 lg:grid-cols-3">
            {tracks.map((t, i) => {
              const playing = currentTrack?.slug === t.slug
              return (
                <li key={t.slug} className="edm-panel group flex flex-col overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentTrack(playing ? null : t)
                      setAutoPlay(!playing)
                    }}
                    className="relative block aspect-square overflow-hidden text-left"
                    aria-label={`${playing ? "Stop" : "Play"} ${t.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.coverImage} alt="" className="size-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" loading={i ? "lazy" : "eager"} />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30">
                      <span
                        className={`flex size-16 items-center justify-center rounded-full text-black transition-all ${playing ? "scale-100 opacity-100" : "scale-90 opacity-0 group-hover:scale-100 group-hover:opacity-100"}`}
                        style={{ background: "linear-gradient(90deg,#ff2bd6,#22d3ee)", boxShadow: "0 0 30px rgba(255,43,214,.6)" }}
                      >
                        {playing ? <Pause className="size-6 fill-current" /> : <Play className="ml-1 size-6 fill-current" />}
                      </span>
                    </span>
                    <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white backdrop-blur">
                      {String(i + 1).padStart(2, "0")} · {fmt(t.duration)}
                    </span>
                  </button>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-2xl font-black italic leading-tight tracking-tight text-white">{t.title}</h3>
                    <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#22d3ee]">
                      {[t.bpm && `${t.bpm} BPM`, t.musicalKey, t.tags[0]].filter(Boolean).join(" · ")}
                    </p>
                    {t.blurb && <p className="mt-3 flex-1 text-sm leading-relaxed text-white/65">{t.blurb}</p>}
                    <div className="mt-5 flex items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">Mix it</span>
                      {(["A", "B"] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toDeck(t, d)}
                          className="rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-white/10"
                          style={{ borderColor: d === "A" ? "#ff2bd6" : "#22d3ee" }}
                        >
                          Deck {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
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
