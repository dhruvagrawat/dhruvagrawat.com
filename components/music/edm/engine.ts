/**
 * A small DJ engine on the Web Audio API.
 * Two decks share one clock (always beat-matched). A deck plays either a generated
 * track (see presets.ts) with mutable stems, or an audio file the visitor loads.
 * Each deck: 3-band EQ → high-pass + low-pass filter → channel fader → crossfader.
 * Master: echo + reverb sends, beat-repeat gate, glue compressor, analyser.
 */
import { PRESETS, STEMS, presetById, type Preset, type Stem } from "./presets"

export type DeckId = "A" | "B"
export type EngineEvent = { time: number; type: "kick" | "beat" | "bar" | "drop" | "cheer" | "horn" | "laser"; deck?: DeckId }

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const dbToGain = (db: number) => Math.pow(10, db / 20)

class Deck {
  id: DeckId
  preset: Preset
  playing = false
  /** a loaded audio file replaces the generated track */
  file: { name: string; buffer: AudioBuffer } | null = null
  fileSource: AudioBufferSourceNode | null = null
  filePitch = 1
  stems: Record<Stem, GainNode>
  muted: Record<Stem, boolean> = { kick: false, clap: false, hats: false, bass: false, lead: false, chords: false }
  pump: GainNode
  input: GainNode
  low: BiquadFilterNode
  mid: BiquadFilterNode
  high: BiquadFilterNode
  hp: BiquadFilterNode
  lp: BiquadFilterNode
  fader: GainNode
  xf: GainNode
  analyser: AnalyserNode

  constructor(private ctx: AudioContext, id: DeckId, out: AudioNode, presetId: string) {
    this.id = id
    this.preset = presetById(presetId)
    const g = () => ctx.createGain()
    this.input = g()
    this.pump = g()
    this.pump.connect(this.input)
    this.stems = Object.fromEntries(
      STEMS.map((s) => {
        const n = g()
        n.connect(s === "bass" || s === "chords" || s === "lead" ? this.pump : this.input)
        return [s, n]
      })
    ) as Record<Stem, GainNode>
    this.low = Object.assign(ctx.createBiquadFilter(), { type: "lowshelf" }) as BiquadFilterNode
    this.low.frequency.value = 220
    this.mid = Object.assign(ctx.createBiquadFilter(), { type: "peaking" }) as BiquadFilterNode
    this.mid.frequency.value = 1100
    this.mid.Q.value = 0.8
    this.high = Object.assign(ctx.createBiquadFilter(), { type: "highshelf" }) as BiquadFilterNode
    this.high.frequency.value = 4200
    this.hp = Object.assign(ctx.createBiquadFilter(), { type: "highpass" }) as BiquadFilterNode
    this.hp.frequency.value = 10
    this.hp.Q.value = 0.9
    this.lp = Object.assign(ctx.createBiquadFilter(), { type: "lowpass" }) as BiquadFilterNode
    this.lp.frequency.value = 20000
    this.lp.Q.value = 0.9
    this.fader = g()
    this.fader.gain.value = 0.85
    this.xf = g()
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 512
    this.input.connect(this.low).connect(this.mid).connect(this.high).connect(this.hp).connect(this.lp).connect(this.fader)
    this.fader.connect(this.analyser)
    this.fader.connect(this.xf).connect(out)
  }

  setEq(band: "low" | "mid" | "high", db: number) {
    this[band].gain.setTargetAtTime(db, this.ctx.currentTime, 0.02)
  }

  /** -1 … 0 … 1: low-pass to the left, high-pass to the right */
  setFilter(v: number) {
    const t = this.ctx.currentTime
    const lp = v < -0.02 ? 20000 * Math.pow(150 / 20000, -v) : 20000
    const hp = v > 0.02 ? 10 * Math.pow(3500 / 10, v) : 10
    this.lp.frequency.setTargetAtTime(lp, t, 0.03)
    this.hp.frequency.setTargetAtTime(hp, t, 0.03)
    const q = Math.abs(v) > 0.02 ? 4 : 0.9
    this.lp.Q.setTargetAtTime(q, t, 0.05)
    this.hp.Q.setTargetAtTime(q, t, 0.05)
  }

  setMute(stem: Stem, muted: boolean) {
    this.muted[stem] = muted
    this.stems[stem].gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.01)
  }

  startFile() {
    if (!this.file) return
    this.stopFile()
    const src = this.ctx.createBufferSource()
    src.buffer = this.file.buffer
    src.loop = true
    src.playbackRate.value = this.filePitch
    src.connect(this.input)
    src.start()
    this.fileSource = src
  }
  stopFile() {
    try {
      this.fileSource?.stop()
    } catch {
      /* already stopped */
    }
    this.fileSource?.disconnect()
    this.fileSource = null
  }
}

export class DJEngine {
  ctx: AudioContext
  decks: Record<DeckId, Deck>
  bpm = 126
  private master: GainNode
  private bus: GainNode
  private gate: GainNode
  private echoSend: GainNode
  private verbSend: GainNode
  private delay: DelayNode
  private noise: AudioBuffer
  analyser: AnalyserNode
  private step = 0
  private nextTime = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private events: EngineEvent[] = []
  private barStarts: number[] = []
  private freq: Uint8Array

  constructor() {
    const ctx = new AudioContext({ latencyHint: "interactive" })
    this.ctx = ctx
    this.bus = ctx.createGain()
    this.gate = ctx.createGain()
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    comp.attack.value = 0.005
    comp.release.value = 0.15
    this.master = ctx.createGain()
    this.master.gain.value = 0.8
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.analyser.smoothingTimeConstant = 0.7
    this.freq = new Uint8Array(this.analyser.frequencyBinCount)
    this.bus.connect(this.gate).connect(comp).connect(this.master).connect(this.analyser).connect(ctx.destination)

    // echo (synced to 3/16) and reverb sends from the bus
    this.echoSend = ctx.createGain()
    this.echoSend.gain.value = 0
    this.delay = ctx.createDelay(2)
    const fb = ctx.createGain()
    fb.gain.value = 0.42
    const echoTone = Object.assign(ctx.createBiquadFilter(), { type: "bandpass" }) as BiquadFilterNode
    echoTone.frequency.value = 1800
    echoTone.Q.value = 0.5
    this.bus.connect(this.echoSend).connect(this.delay).connect(echoTone).connect(fb).connect(this.delay)
    echoTone.connect(comp)
    this.verbSend = ctx.createGain()
    this.verbSend.gain.value = 0
    const verb = ctx.createConvolver()
    verb.buffer = this.impulse(2.8)
    this.bus.connect(this.verbSend).connect(verb).connect(comp)

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

    this.decks = { A: new Deck(ctx, "A", this.bus, PRESETS[0].id), B: new Deck(ctx, "B", this.bus, PRESETS[1].id) }
    this.setCrossfader(0.5)
    this.setDelayTime()
  }

  private impulse(seconds: number) {
    const len = Math.floor(this.ctx.sampleRate * seconds)
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const ch = buf.getChannelData(c)
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
    }
    return buf
  }

  /* ── transport ─────────────────────────────────────────────────────────── */

  async resume() {
    if (this.ctx.state !== "running") await this.ctx.resume()
    if (!this.timer) {
      this.nextTime = this.ctx.currentTime + 0.06
      this.timer = setInterval(() => this.schedule(), 25)
    }
  }

  dispose() {
    if (this.timer) clearInterval(this.timer)
    Object.values(this.decks).forEach((d) => d.stopFile())
    this.ctx.close().catch(() => {})
  }

  get stepDur() {
    return 60 / this.bpm / 4
  }

  setBpm(bpm: number) {
    this.bpm = Math.max(90, Math.min(160, bpm))
    this.setDelayTime()
  }
  private setDelayTime() {
    this.delay.delayTime.setTargetAtTime(this.stepDur * 3, this.ctx.currentTime, 0.05)
  }

  setPlaying(id: DeckId, playing: boolean) {
    const d = this.decks[id]
    d.playing = playing
    if (d.file) {
      if (playing) d.startFile()
      else d.stopFile()
    }
  }

  setPreset(id: DeckId, presetId: string) {
    const d = this.decks[id]
    d.stopFile()
    d.file = null
    d.preset = presetById(presetId)
  }

  async loadFile(id: DeckId, file: File | { name: string; url: string }) {
    const bytes = file instanceof File ? await file.arrayBuffer() : await (await fetch(file.url)).arrayBuffer()
    const buffer = await this.ctx.decodeAudioData(bytes)
    const d = this.decks[id]
    d.stopFile()
    d.file = { name: file.name, buffer }
    if (d.playing) d.startFile()
  }

  setFilePitch(id: DeckId, rate: number) {
    const d = this.decks[id]
    d.filePitch = rate
    d.fileSource?.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.02)
  }

  /** jog wheel: briefly push the playback (files) or the filter (generated) */
  nudge(id: DeckId, amount: number) {
    const d = this.decks[id]
    if (d.fileSource) {
      const t = this.ctx.currentTime
      d.fileSource.playbackRate.cancelScheduledValues(t)
      d.fileSource.playbackRate.setValueAtTime(Math.max(0.1, d.filePitch + amount), t)
      d.fileSource.playbackRate.setTargetAtTime(d.filePitch, t + 0.08, 0.08)
    }
  }

  setCrossfader(x: number) {
    const t = this.ctx.currentTime
    this.decks.A.xf.gain.setTargetAtTime(Math.cos((x * Math.PI) / 2), t, 0.01)
    this.decks.B.xf.gain.setTargetAtTime(Math.sin((x * Math.PI) / 2), t, 0.01)
  }
  setFader(id: DeckId, v: number) {
    this.decks[id].fader.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.01)
  }
  setMaster(v: number) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02)
  }
  setEcho(v: number) {
    this.echoSend.gain.setTargetAtTime(v * 0.7, this.ctx.currentTime, 0.03)
  }
  setReverb(v: number) {
    this.verbSend.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.03)
  }

  /* ── visuals ───────────────────────────────────────────────────────────── */

  /** events whose time has come (for lights and the crowd), oldest first */
  drain(): EngineEvent[] {
    const now = this.ctx.currentTime
    const due = this.events.filter((e) => e.time <= now)
    this.events = this.events.filter((e) => e.time > now)
    return due
  }
  private emit(e: EngineEvent) {
    this.events.push(e)
    if (this.events.length > 400) this.events.splice(0, 100)
  }

  /** 0..1 energy in the low, mid and high bands right now */
  levels() {
    this.analyser.getByteFrequencyData(this.freq)
    const avg = (a: number, b: number) => {
      let s = 0
      for (let i = a; i < b; i++) s += this.freq[i]
      return s / (b - a) / 255
    }
    return { low: avg(1, 8), mid: avg(8, 60), high: avg(60, 220), spectrum: this.freq }
  }
  deckLevel(id: DeckId) {
    const a = this.decks[id].analyser
    const buf = new Uint8Array(a.fftSize)
    a.getByteTimeDomainData(buf)
    let peak = 0
    for (const v of buf) peak = Math.max(peak, Math.abs(v - 128) / 128)
    return peak
  }
  /** 0..1 position inside the current bar, for the beat lights */
  barPhase() {
    const now = this.ctx.currentTime
    const start = [...this.barStarts].reverse().find((b) => b <= now)
    if (start === undefined) return 0
    return Math.min(1, (now - start) / (this.stepDur * 16))
  }

  /* ── sequencer ─────────────────────────────────────────────────────────── */

  private schedule() {
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime)
      this.nextTime += this.stepDur
      this.step++
    }
  }

  private playStep(step: number, t: number) {
    const s16 = step % 16
    const s64 = step % 64
    if (s16 % 4 === 0) this.emit({ time: t, type: s16 === 0 ? "bar" : "beat" })
    if (s16 === 0) this.barStarts = [...this.barStarts.slice(-3), t]
    for (const d of Object.values(this.decks)) {
      if (!d.playing || d.file) continue
      const p = d.preset
      const st = d.stems
      if (p.kick[s16]) {
        this.kick(st.kick, t, p.kick[s16])
        if (!d.muted.kick) {
          this.emit({ time: t, type: "kick", deck: d.id })
          if (p.pump) {
            d.pump.gain.cancelScheduledValues(t)
            d.pump.gain.setValueAtTime(1 - p.pump, t)
            d.pump.gain.linearRampToValueAtTime(1, t + this.stepDur * 2.6)
          }
        }
      }
      if (p.clap[s16]) this.clap(st.clap, t, p.clap[s16])
      const h = p.hats[s16]
      if (h) this.hat(st.hats, t, h > 1 ? h - 1 : h, h > 1)
      const b = p.bass[s64]
      if (b) this.bass(st.bass, t, b.n, b.len * this.stepDur, p.bassKind, s16 % 4 === 0)
      const l = p.lead[s64]
      if (l) this.lead(st.lead, t, l.n, l.len * this.stepDur, p.leadKind)
      const c = p.chords[s64]
      if (c) this.chord(st.chords, t, c, p.chordLen * this.stepDur, p.leadKind === "pluck")
    }
  }

  /* ── instruments ───────────────────────────────────────────────────────── */

  private env(dest: AudioNode, t: number, peak: number, attack: number, hold: number, release: number) {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.setValueAtTime(peak, t + attack + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release)
    g.connect(dest)
    return g
  }
  private osc(type: OscillatorType, freq: number, dest: AudioNode, t: number, stop: number, detune = 0) {
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    o.detune.value = detune
    o.connect(dest)
    o.start(t)
    o.stop(stop)
    return o
  }
  private noiseSrc(dest: AudioNode, t: number, dur: number) {
    const n = this.ctx.createBufferSource()
    n.buffer = this.noise
    n.loop = true
    n.connect(dest)
    n.start(t, Math.random() * 0.5)
    n.stop(t + dur)
    return n
  }
  private filter(type: BiquadFilterType, freq: number, q = 1) {
    const f = this.ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    return f
  }

  kick(dest: AudioNode, t: number, vel = 1) {
    const g = this.env(dest, t, 1.1 * vel, 0.002, 0.03, 0.32)
    const o = this.osc("sine", 160, g, t, t + 0.45)
    o.frequency.exponentialRampToValueAtTime(46, t + 0.11)
    const hp = this.filter("highpass", 3000)
    hp.connect(this.env(dest, t, 0.25 * vel, 0.001, 0, 0.012))
    this.noiseSrc(hp, t, 0.02)
  }
  clap(dest: AudioNode, t: number, vel = 1) {
    const bp = this.filter("bandpass", 1450, 0.9)
    bp.connect(dest)
    ;[0, 0.012, 0.024].forEach((o) => this.noiseSrc(this.env(bp, t + o, 0.55 * vel, 0.001, 0.004, 0.02), t + o, 0.04))
    this.noiseSrc(this.env(bp, t + 0.03, 0.5 * vel, 0.001, 0.01, 0.18), t + 0.03, 0.25)
  }
  hat(dest: AudioNode, t: number, vel: number, open: boolean) {
    const hp = this.filter("highpass", 7200)
    hp.connect(dest)
    this.noiseSrc(this.env(hp, t, 0.28 * vel, 0.001, 0.005, open ? 0.22 : 0.045), t, open ? 0.3 : 0.08)
  }
  bass(dest: AudioNode, t: number, note: number, dur: number, kind: Preset["bassKind"], accent: boolean) {
    const f = mtof(note)
    const end = t + dur + 0.08
    if (kind === "sub") {
      const g = this.env(dest, t, 0.7, 0.01, dur * 0.8, 0.12)
      this.osc("sine", f, g, t, end + 0.1)
      this.osc("triangle", f * 2, this.env(g, t, 0.15, 0.01, dur * 0.6, 0.1), t, end)
      return
    }
    if (kind === "acid") {
      const lp = this.filter("lowpass", 300, 14)
      const peak = accent ? 3600 : 2000
      lp.frequency.setValueAtTime(260, t)
      lp.frequency.exponentialRampToValueAtTime(peak, t + 0.02)
      lp.frequency.exponentialRampToValueAtTime(280, t + 0.2)
      const g = this.env(dest, t, accent ? 0.42 : 0.3, 0.003, dur * 0.5, 0.06)
      lp.connect(g)
      this.osc("sawtooth", f, lp, t, end)
      return
    }
    const lp = this.filter("lowpass", kind === "reese" ? 700 : 900, 2)
    lp.frequency.setValueAtTime(kind === "reese" ? 500 : 1600, t)
    lp.frequency.exponentialRampToValueAtTime(kind === "reese" ? 900 : 380, t + dur)
    const g = this.env(dest, t, 0.32, 0.004, dur * 0.7, 0.06)
    lp.connect(g)
    this.osc("sawtooth", f, lp, t, end, -7)
    this.osc("sawtooth", f, lp, t, end, 7)
    if (kind === "reese") this.osc("sawtooth", f * 0.5, lp, t, end, 12)
    this.osc("sine", f / 2, this.env(dest, t, 0.25, 0.004, dur * 0.7, 0.06), t, end)
  }
  lead(dest: AudioNode, t: number, note: number, dur: number, kind: Preset["leadKind"]) {
    const f = mtof(note)
    if (kind === "pluck") {
      const lp = this.filter("lowpass", 5000, 3)
      lp.frequency.setValueAtTime(5000, t)
      lp.frequency.exponentialRampToValueAtTime(600, t + 0.25)
      lp.connect(this.env(dest, t, 0.22, 0.002, 0.02, 0.35))
      this.osc("square", f, lp, t, t + 0.5, -5)
      this.osc("sawtooth", f * 2, lp, t, t + 0.5, 6)
      return
    }
    if (kind === "arp") {
      const lp = this.filter("lowpass", 3200, 4)
      lp.connect(this.env(dest, t, 0.13, 0.002, 0.02, 0.16))
      this.osc("sawtooth", f, lp, t, t + 0.25)
      this.osc("square", f * 2, lp, t, t + 0.25, 4)
      return
    }
    const lp = this.filter("lowpass", 5200, 0.7)
    lp.connect(this.env(dest, t, 0.12, 0.006, Math.max(0.02, dur - 0.04), 0.16))
    for (const dt of [-18, -9, 0, 9, 18]) this.osc("sawtooth", f, lp, t, t + dur + 0.3, dt)
    this.osc("sawtooth", f / 2, lp, t, t + dur + 0.3, 3)
  }
  chord(dest: AudioNode, t: number, notes: number[], dur: number, stab: boolean) {
    const lp = this.filter("lowpass", stab ? 4200 : 2400, 0.8)
    lp.connect(this.env(dest, t, stab ? 0.07 : 0.05, stab ? 0.004 : 0.04, Math.max(0.02, dur - (stab ? 0.05 : 0.2)), stab ? 0.12 : 0.4))
    for (const n of notes) for (const dt of stab ? [-14, 0, 14] : [-10, 10]) this.osc("sawtooth", mtof(n), lp, t, t + dur + 0.5, dt)
  }

  /* ── performance pads ──────────────────────────────────────────────────── */

  /** the next 16th on the shared grid, so pads land in time */
  private q(steps = 1) {
    const now = this.ctx.currentTime
    let t = this.nextTime
    while (t < now + 0.01) t += this.stepDur
    if (steps > 1) {
      const idx = this.step + Math.round((t - this.nextTime) / this.stepDur)
      const rem = (steps - (idx % steps)) % steps
      t += rem * this.stepDur
    }
    return t
  }

  pad(name: string) {
    const ctx = this.ctx
    const now = ctx.currentTime + 0.01
    switch (name) {
      case "horn": {
        const t = now
        const blasts: [number, number][] = [
          [0, 0.13],
          [0.18, 0.13],
          [0.36, 0.13],
          [0.54, 0.55],
        ]
        for (const [o, d] of blasts) {
          const lp = this.filter("lowpass", 3200, 1)
          lp.connect(this.env(this.bus, t + o, 0.16, 0.006, d, 0.06))
          for (const [f, dt] of [
            [466, 0],
            [469, 8],
            [622, -6],
            [932, 4],
          ])
            this.osc("sawtooth", f, lp, t + o, t + o + d + 0.1, dt).frequency.setValueAtTime(f * 0.94, t + o + d - 0.03)
        }
        this.emit({ time: t, type: "horn" })
        break
      }
      case "riser": {
        const t = now
        const dur = this.stepDur * 32
        const bp = this.filter("bandpass", 400, 2)
        bp.frequency.setValueAtTime(400, t)
        bp.frequency.exponentialRampToValueAtTime(9000, t + dur)
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.001, t)
        g.gain.exponentialRampToValueAtTime(0.5, t + dur)
        g.gain.linearRampToValueAtTime(0, t + dur + 0.05)
        g.connect(this.bus)
        bp.connect(g)
        this.noiseSrc(bp, t, dur + 0.1)
        const sg = ctx.createGain()
        sg.gain.setValueAtTime(0.001, t)
        sg.gain.exponentialRampToValueAtTime(0.09, t + dur)
        sg.gain.linearRampToValueAtTime(0, t + dur + 0.05)
        sg.connect(this.bus)
        const o = this.osc("sawtooth", 180, sg, t, t + dur + 0.1)
        o.frequency.exponentialRampToValueAtTime(1500, t + dur)
        this.emit({ time: t + dur, type: "drop" })
        break
      }
      case "impact": {
        const t = this.q(4)
        const g = this.env(this.bus, t, 0.9, 0.003, 0.05, 1.6)
        const o = this.osc("sine", 90, g, t, t + 1.8)
        o.frequency.exponentialRampToValueAtTime(28, t + 1.2)
        const hp = this.filter("highpass", 2500)
        hp.connect(this.env(this.bus, t, 0.35, 0.002, 0.05, 2.2))
        this.noiseSrc(hp, t, 2.4)
        this.emit({ time: t, type: "drop" })
        break
      }
      case "laser": {
        for (let i = 0; i < 3; i++) {
          const t = now + i * this.stepDur * 2
          const o = this.osc("square", 2600, this.env(this.bus, t, 0.08, 0.002, 0.02, 0.2), t, t + 0.3)
          o.frequency.exponentialRampToValueAtTime(120, t + 0.25)
        }
        this.emit({ time: now, type: "laser" })
        break
      }
      case "roll": {
        // 8ths for half a bar, 16ths for a quarter, 32nds for the last quarter, then the drop
        const t0 = this.q(16)
        const sd = this.stepDur
        const hits: number[] = []
        for (let i = 0; i < 4; i++) hits.push(t0 + i * sd * 2)
        for (let i = 0; i < 4; i++) hits.push(t0 + 8 * sd + i * sd)
        for (let i = 0; i < 8; i++) hits.push(t0 + 12 * sd + i * sd * 0.5)
        hits.forEach((t, i) => {
          const bp = this.filter("bandpass", 1500 + i * 120, 0.8)
          bp.connect(this.env(this.bus, t, 0.12 + i * 0.015, 0.001, 0.01, 0.09))
          this.noiseSrc(bp, t, 0.12)
          this.osc("triangle", 190 + i * 6, this.env(this.bus, t, 0.08, 0.001, 0.01, 0.06), t, t + 0.1)
        })
        this.emit({ time: t0 + 16 * sd, type: "drop" })
        break
      }
      case "siren": {
        const t = now
        const lp = this.filter("lowpass", 2500)
        lp.connect(this.env(this.bus, t, 0.1, 0.05, 1.8, 0.3))
        const o = this.osc("sawtooth", 700, lp, t, t + 2.3)
        const depth = ctx.createGain()
        depth.gain.value = 350
        depth.connect(o.frequency)
        this.osc("sine", 3, depth, t, t + 2.3)
        break
      }
      case "stutter": {
        const t0 = this.q(4)
        const n = 16
        for (let i = 0; i < n; i++) {
          const t = t0 + i * this.stepDur * 0.5
          this.gate.gain.setValueAtTime(i % 2 ? 0.05 : 1, t)
        }
        this.gate.gain.setValueAtTime(1, t0 + n * this.stepDur * 0.5)
        break
      }
      case "cheer": {
        const t = now
        const bp = this.filter("bandpass", 1600, 0.6)
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.001, t)
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.25)
        g.gain.exponentialRampToValueAtTime(0.001, t + 2.4)
        bp.connect(g).connect(this.bus)
        this.noiseSrc(bp, t, 2.5)
        for (let i = 0; i < 6; i++) {
          const s = t + Math.random() * 0.6
          const o = this.osc("sine", 700 + Math.random() * 500, this.env(this.bus, s, 0.025, 0.05, 0.2, 0.4), s, s + 0.8)
          o.frequency.exponentialRampToValueAtTime(1300 + Math.random() * 600, s + 0.35)
        }
        this.emit({ time: t, type: "cheer" })
        break
      }
    }
  }
}

export { PRESETS, STEMS, dbToGain }
