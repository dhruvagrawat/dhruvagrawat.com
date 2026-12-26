"use client"

import { useEffect, useRef, useState } from "react"
import { Pause, Play, Upload } from "lucide-react"
import type { DJEngine, DeckId } from "./engine"
import { PRESETS, STEMS, presetById, type Stem } from "./presets"
import { Fader, Knob, Meter } from "./controls"

type DeckUI = {
  preset: string
  playing: boolean
  file: string | null
  muted: Record<Stem, boolean>
  eq: { high: number; mid: number; low: number }
  filter: number
  fader: number
  pitch: number
}

const freshDeck = (preset: string): DeckUI => ({
  preset,
  playing: false,
  file: null,
  muted: { kick: false, clap: false, hats: false, bass: false, lead: false, chords: false },
  eq: { high: 0, mid: 0, low: 0 },
  filter: 0,
  fader: 0.85,
  pitch: 1,
})

export const PADS = [
  { id: "horn", label: "Air horn", key: "1", color: "#ff2bd6" },
  { id: "riser", label: "Riser → drop", key: "2", color: "#22d3ee" },
  { id: "impact", label: "Impact", key: "3", color: "#facc15" },
  { id: "laser", label: "Laser", key: "4", color: "#a3e635" },
  { id: "roll", label: "Snare roll", key: "5", color: "#f97316" },
  { id: "stutter", label: "Stutter", key: "6", color: "#a78bfa" },
  { id: "siren", label: "Siren", key: "7", color: "#f43f5e" },
  { id: "cheer", label: "Crowd", key: "8", color: "#34d399" },
]

/** A meter that reads its own level every frame, so the booth doesn't re-render 60 times a second. */
function LiveMeter({ read }: { read: () => number }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    let raf = 0
    let shown = 0
    const tick = () => {
      const x = read()
      shown = x > shown ? x : shown * 0.9
      setV(shown)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [read])
  return <Meter level={Math.min(1, v * 1.25)} />
}

/** The deck's drum pattern as a 16-step grid with a moving playhead. */
function StepGrid({ ui, color, engine }: { ui: DeckUI; color: string; engine: () => DJEngine | null }) {
  const preset = presetById(ui.preset)
  const [step, setStep] = useState(-1)
  useEffect(() => {
    if (!ui.playing) {
      setStep(-1)
      return
    }
    let raf = 0
    const tick = () => {
      const eng = engine()
      setStep(eng ? Math.floor(eng.barPhase() * 16) % 16 : -1)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ui.playing, engine])
  const rows: [Stem, number[]][] = [
    ["kick", preset.kick],
    ["clap", preset.clap],
    ["hats", preset.hats],
  ]
  return (
    <div className="mt-auto space-y-1.5" aria-hidden>
      {rows.map(([name, pat]) => (
        <div key={name} className="flex items-center gap-2">
          <span className="w-9 font-mono text-[9px] uppercase tracking-wider text-white/40">{name}</span>
          <div className="grid flex-1 gap-[3px]" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
            {pat.map((v, i) => {
              const hit = v > 0 && !ui.muted[name]
              const now = i === step
              return (
                <span
                  key={i}
                  className="h-3 rounded-[3px]"
                  style={{
                    background: hit ? (now ? "#fff" : color) : now ? "rgba(255,255,255,.35)" : i % 4 === 0 ? "rgba(255,255,255,.1)" : "rgba(255,255,255,.05)",
                    opacity: hit ? Math.min(1, 0.35 + Math.min(v, 1) * 0.65) : 1,
                    boxShadow: hit && now ? `0 0 10px ${color}` : "none",
                  }}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function Platter({ ui, color, onNudge }: { ui: DeckUI; color: string; onNudge: (amount: number) => void }) {
  const preset = presetById(ui.preset)
  const disc = useRef<HTMLDivElement>(null)
  const drag = useRef<{ a: number } | null>(null)
  const angle = (e: React.PointerEvent) => {
    const r = disc.current!.getBoundingClientRect()
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2))
  }
  return (
    <div
      ref={disc}
      className="relative mx-auto aspect-square w-full max-w-[15rem] cursor-grab touch-none rounded-full active:cursor-grabbing"
      onPointerDown={(e) => {
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        drag.current = { a: angle(e) }
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        const a = angle(e)
        let d = a - drag.current.a
        if (d > Math.PI) d -= Math.PI * 2
        if (d < -Math.PI) d += Math.PI * 2
        drag.current.a = a
        onNudge(d * 4)
      }}
      onPointerUp={() => (drag.current = null)}
      style={{ boxShadow: ui.playing ? `0 0 50px -10px ${color}` : "none" }}
      title="Drag to nudge (loaded tracks)"
    >
      <div
        className="absolute inset-0 rounded-full border border-white/10"
        style={{
          background: "repeating-radial-gradient(circle at 50% 50%, #0b0910 0 2px, #15121c 2px 3px)",
          animation: "edm-spin 1.8s linear infinite",
          animationPlayState: ui.playing ? "running" : "paused",
        }}
      >
        <div
          className="absolute inset-[30%] flex flex-col items-center justify-center rounded-full text-center"
          style={{ background: `radial-gradient(circle, ${ui.file ? "#334155" : preset.color} 0 55%, #0b0910 56%)` }}
        >
          <span className="max-w-[80%] truncate text-[10px] font-black uppercase leading-tight tracking-tight text-black">{ui.file ?? preset.name}</span>
        </div>
        <span className="absolute left-1/2 top-[4%] h-[14%] w-[3px] -translate-x-1/2 rounded bg-white/70" />
      </div>
    </div>
  )
}

function DeckPanel({
  id,
  ui,
  color,
  engine,
  update,
}: {
  id: DeckId
  ui: DeckUI
  color: string
  engine: () => DJEngine | null
  update: (patch: Partial<DeckUI>) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const preset = presetById(ui.preset)
  return (
    <section aria-label={`Deck ${id}`} className="edm-panel flex flex-col gap-4 p-4 sm:p-5">
      <header className="flex items-center justify-between gap-2">
        <span className="text-3xl font-black italic tracking-tight" style={{ color, textShadow: `0 0 18px ${color}` }}>
          {id}
        </span>
        <div className="flex min-w-0 items-center gap-2">
          <select
            value={ui.file ? "__file" : ui.preset}
            onChange={(e) => {
              if (e.target.value === "__file") return
              engine()?.setPreset(id, e.target.value)
              update({ preset: e.target.value, file: null })
            }}
            aria-label={`Track on deck ${id}`}
            className="min-w-0 rounded-lg border border-white/15 bg-black/60 px-2 py-1.5 font-mono text-xs uppercase tracking-wider text-white outline-none focus:border-white/40"
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.style}
              </option>
            ))}
            {ui.file && <option value="__file">{ui.file}</option>}
          </select>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white/80 hover:border-white/40 hover:text-white"
            title="Load an audio file from your device onto this deck (it never leaves your browser)"
          >
            <Upload className="size-3" /> {loading ? "…" : "Load"}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="audio/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              const eng = engine()
              if (!f || !eng) return
              setLoading(true)
              try {
                await eng.loadFile(id, f)
                update({ file: f.name.replace(/\.[^.]+$/, "") })
              } catch {
                alert("That file couldn't be decoded. Try an MP3, WAV, OGG or M4A.")
              } finally {
                setLoading(false)
                e.target.value = ""
              }
            }}
          />
        </div>
      </header>

      <Platter ui={ui} color={color} onNudge={(a) => engine()?.nudge(id, a)} />

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            engine()?.setPlaying(id, !ui.playing)
            update({ playing: !ui.playing })
          }}
          className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-black uppercase tracking-wider text-black transition-transform active:scale-95"
          style={{ background: color, boxShadow: ui.playing ? `0 0 24px ${color}` : "none" }}
          aria-pressed={ui.playing}
        >
          {ui.playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
          {ui.playing ? "Pause" : "Play"}
          <kbd className="ml-1 rounded bg-black/20 px-1 font-mono text-[10px]">{id === "A" ? "Q" : "P"}</kbd>
        </button>
        <p className="text-right font-mono text-[10px] uppercase leading-relaxed tracking-wider text-white/50">
          {ui.file ? (
            "Your track · looped"
          ) : (
            <>
              {preset.style}
              <br />
              synced
            </>
          )}
        </p>
      </div>

      {ui.file ? (
        <label className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-wider text-white/60">
          Pitch
          <input
            type="range"
            min={0.92}
            max={1.08}
            step={0.001}
            value={ui.pitch}
            onChange={(e) => {
              engine()?.setFilePitch(id, +e.target.value)
              update({ pitch: +e.target.value })
            }}
            className="edm-range flex-1"
            style={{ ["--c" as string]: color }}
          />
          <span className="w-12 text-right text-white">{((ui.pitch - 1) * 100).toFixed(1)}%</span>
        </label>
      ) : (
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Stems">
          {STEMS.map((s) => {
            const on = !ui.muted[s]
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  engine()?.decks[id].setMute(s, on)
                  update({ muted: { ...ui.muted, [s]: on } })
                }}
                className="rounded-lg border py-2 font-mono text-[10px] font-bold uppercase tracking-wider transition-all"
                style={{
                  borderColor: on ? color : "rgba(255,255,255,.12)",
                  color: on ? "#fff" : "rgba(255,255,255,.35)",
                  background: on ? `${color}22` : "transparent",
                  boxShadow: on ? `inset 0 0 12px ${color}44` : "none",
                }}
              >
                {s}
              </button>
            )
          })}
        </div>
      )}

      {!ui.file && <StepGrid ui={ui} color={color} engine={engine} />}
    </section>
  )
}

export type DeckLoad = { deck: DeckId; name: string; url: string; n: number }

export function DJBooth({ engine, onPad, load }: { engine: () => DJEngine | null; onPad?: (id: string) => void; load?: DeckLoad | null }) {
  const [a, setA] = useState<DeckUI>(() => freshDeck(PRESETS[0].id))
  const [b, setB] = useState<DeckUI>(() => freshDeck(PRESETS[1].id))
  const [xf, setXf] = useState(0.5)
  const [bpm, setBpm] = useState(126)
  const [fx, setFx] = useState({ echo: 0, verb: 0.15, master: 0.8 })
  const [lit, setLit] = useState<string | null>(null)

  const deck = { A: a, B: b }
  const setDeck = (id: DeckId) => (patch: Partial<DeckUI>) => (id === "A" ? setA((d) => ({ ...d, ...patch })) : setB((d) => ({ ...d, ...patch })))

  useEffect(() => {
    engine()?.setReverb(fx.verb)
  }, [engine, fx.verb])

  // a release loaded from the list below the booth
  useEffect(() => {
    const eng = engine()
    if (!load || !eng) return
    let cancelled = false
    eng
      .loadFile(load.deck, { name: load.name, url: load.url })
      .then(() => {
        if (cancelled) return
        ;(load.deck === "A" ? setA : setB)((d) => ({ ...d, file: load.name, pitch: 1 }))
      })
      .catch(() => alert("Couldn't load that track."))
    return () => {
      cancelled = true
    }
  }, [engine, load])

  const hit = (id: string) => {
    engine()?.pad(id)
    onPad?.(id)
    setLit(id)
    setTimeout(() => setLit((l) => (l === id ? null : l)), 180)
  }

  // keyboard: Q / P play decks, 1–8 pads
  const stateRef = useRef({ a, b })
  stateRef.current = { a, b }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest("input, textarea, select, [contenteditable]")) return
      const eng = engine()
      if (!eng) return
      const k = e.key.toLowerCase()
      if (k === "q" || k === "p") {
        const id: DeckId = k === "q" ? "A" : "B"
        const cur = id === "A" ? stateRef.current.a : stateRef.current.b
        eng.setPlaying(id, !cur.playing)
        ;(id === "A" ? setA : setB)((d) => ({ ...d, playing: !cur.playing }))
        return
      }
      const pad = PADS.find((p) => p.key === k)
      if (pad) {
        e.preventDefault()
        hit(pad.id)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine])

  const readA = useRef(() => engine()?.deckLevel("A") ?? 0).current
  const readB = useRef(() => engine()?.deckLevel("B") ?? 0).current

  const channel = (id: DeckId, color: string, read: () => number) => {
    const ui = deck[id]
    const set = setDeck(id)
    const eq = (band: "high" | "mid" | "low", v: number) => {
      engine()?.decks[id].setEq(band, v)
      set({ eq: { ...ui.eq, [band]: v } })
    }
    return (
      <div className="flex flex-col items-center gap-2">
        {(["high", "mid", "low"] as const).map((band) => (
          <Knob
            key={band}
            label={band === "high" ? "Hi" : band === "mid" ? "Mid" : "Low"}
            value={ui.eq[band]}
            min={-26}
            max={6}
            reset={0}
            bipolar
            color={color}
            onChange={(v) => eq(band, v)}
            format={(v) => (Math.abs(v) < 0.5 ? (band === "high" ? "Hi" : band === "mid" ? "Mid" : "Low") : `${v > 0 ? "+" : ""}${v.toFixed(0)}dB`)}
          />
        ))}
        <Knob
          label="Filter"
          value={ui.filter}
          bipolar
          color="#facc15"
          onChange={(v) => {
            engine()?.decks[id].setFilter(v)
            set({ filter: v })
          }}
          format={(v) => (Math.abs(v) < 0.03 ? "Filter" : v < 0 ? "LPF" : "HPF")}
        />
        <div className="mt-1 flex items-end gap-2">
          <LiveMeter read={read} />
          <Fader
            label={id}
            value={ui.fader}
            color={color}
            onChange={(v) => {
              engine()?.setFader(id, v)
              set({ fader: v })
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <DeckPanel id="A" ui={a} color="#ff2bd6" engine={engine} update={setDeck("A")} />

        <section aria-label="Mixer" className="edm-panel flex flex-col items-center gap-4 p-4 sm:p-5">
          <div className="text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/50">Master tempo</p>
            <div className="mt-1 flex items-center justify-center gap-2">
              <button type="button" className="edm-mini" onClick={() => { const v = bpm - 1; setBpm(v); engine()?.setBpm(v) }} aria-label="Slower">−</button>
              <span className="w-24 font-mono text-4xl font-bold tabular-nums text-white" style={{ textShadow: "0 0 16px #22d3ee" }}>{bpm}</span>
              <button type="button" className="edm-mini" onClick={() => { const v = bpm + 1; setBpm(v); engine()?.setBpm(v) }} aria-label="Faster">+</button>
            </div>
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/50">BPM · both decks synced</p>
          </div>

          <div className="flex gap-6 sm:gap-8">
            {channel("A", "#ff2bd6", readA)}
            {channel("B", "#22d3ee", readB)}
          </div>

          <label className="w-full">
            <span className="mb-1 flex justify-between font-mono text-[10px] uppercase tracking-[0.3em] text-white/50">
              <span>A</span>Crossfader<span>B</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={xf}
              onChange={(e) => {
                setXf(+e.target.value)
                engine()?.setCrossfader(+e.target.value)
              }}
              onDoubleClick={() => {
                setXf(0.5)
                engine()?.setCrossfader(0.5)
              }}
              className="edm-range edm-xfader w-full"
              aria-label="Crossfader"
            />
          </label>

          <div className="flex gap-4">
            <Knob label="Echo" value={fx.echo} min={0} max={1} reset={0} color="#a78bfa" onChange={(v) => { setFx((f) => ({ ...f, echo: v })); engine()?.setEcho(v) }} />
            <Knob label="Reverb" value={fx.verb} min={0} max={1} reset={0.15} color="#34d399" onChange={(v) => setFx((f) => ({ ...f, verb: v }))} />
            <Knob label="Master" value={fx.master} min={0} max={1} reset={0.8} color="#ffffff" onChange={(v) => { setFx((f) => ({ ...f, master: v })); engine()?.setMaster(v) }} />
          </div>
        </section>

        <DeckPanel id="B" ui={b} color="#22d3ee" engine={engine} update={setDeck("B")} />
      </div>

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8" role="group" aria-label="Performance pads">
        {PADS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => hit(p.id)}
            className="group relative aspect-[5/4] rounded-xl border p-2 text-left transition-all active:scale-95"
            style={{
              borderColor: `${p.color}88`,
              background: lit === p.id ? p.color : `linear-gradient(160deg, ${p.color}26, #0a0812 70%)`,
              boxShadow: lit === p.id ? `0 0 30px ${p.color}` : `inset 0 0 18px ${p.color}22`,
              color: lit === p.id ? "#000" : "#fff",
            }}
          >
            <span className="font-mono text-[10px] opacity-60">{p.key}</span>
            <span className="absolute inset-x-2 bottom-2 text-xs font-black uppercase leading-tight tracking-tight sm:text-sm">{p.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
