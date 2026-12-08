"use client"

import { useEffect, useRef, useState } from "react"
import { Camera, Circle, Mic, Monitor, Pause, Play, Square, Trash2 } from "lucide-react"
import type { Opt, Result, SpecMap, Vals } from "../types"
import { Btn, DownloadBtn, MediaPreview, Options, Panel, Stats, defaults, fmtBytes, kicker, save } from "@/components/kit/ui"
import { chans, db, decode, fmtTime, makeBuffer, peak, resample, respeed, rms, spectrogram, stretch, wav } from "../audio"
import { encodeGif } from "../gif"
import { cn } from "@/lib/utils"

/* =========================================================================
   Media: audio DSP → WAV, Web Audio generators, recorders, and video
   processing through <canvas> + MediaRecorder. Nothing leaves the browser.
   ========================================================================= */

const AUDIO = "audio/*,video/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus,.webm"
const VIDEO = "video/*,.mp4,.webm,.mov,.mkv,.m4v"
const base = (n: string) => n.replace(/\.[^.]+$/, "")
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/* ── audio ops ───────────────────────────────────────────────────────────── */
type Out = { channels: Float32Array[]; rate: number }
const bitsOpt: Opt = { key: "bits", label: "WAV quality", type: "select", def: "16", choices: [["16", "16-bit (CD)"], ["24", "24-bit"], ["32", "32-bit float"], ["8", "8-bit (small)"]] }

function summary(b: Out, label = "Result") {
  const d = b.channels[0].length / b.rate
  return [
    { label: `${label} length`, value: fmtTime(d), big: true },
    { label: "Channels", value: b.channels.length === 1 ? "Mono" : b.channels.length === 2 ? "Stereo" : b.channels.length },
    { label: "Sample rate", value: `${(b.rate / 1000).toFixed(1)} kHz` },
    { label: "Peak", value: `${db(peak(b.channels)).toFixed(1)} dBFS` },
  ]
}

/** Decode each file, transform, encode WAV. */
function audioOp(fn: (b: AudioBuffer, o: Vals) => Out | Promise<Out>, extra: { opts?: Opt[]; note?: string; button?: string; suffix?: string } = {}) {
  return {
    type: "file" as const,
    accept: AUDIO,
    multi: true,
    button: extra.button ?? "Process",
    note: extra.note,
    opts: [...(extra.opts ?? []), bitsOpt],
    run: async (files: File[], o: Vals, progress: (p: number, m?: string) => void): Promise<Result> => {
      const downloads = []
      let stats
      for (const [i, f] of files.entries()) {
        progress(i / files.length, `Decoding ${f.name}`)
        const b = await decode(f)
        progress((i + 0.4) / files.length, `Processing ${f.name}`)
        await new Promise((r) => setTimeout(r, 20))
        const out = await fn(b, o)
        stats ??= [{ label: "Original length", value: fmtTime(b.duration) }, ...summary(out)]
        downloads.push({ blob: wav(out, +o.bits as 16), name: `${base(f.name)}${extra.suffix ?? ""}.wav` })
      }
      return { stats, downloads }
    },
  }
}
const keep = (b: AudioBuffer): Out => ({ channels: chans(b), rate: b.sampleRate })
const mapCh = (b: AudioBuffer, f: (c: Float32Array) => Float32Array): Out => ({ channels: chans(b).map(f), rate: b.sampleRate })

function trim(b: AudioBuffer, o: Vals): Out {
  const s = Math.floor(clamp(+o.start || 0, 0, b.duration) * b.sampleRate)
  const endSec = +o.end > 0 ? Math.min(+o.end, b.duration) : b.duration
  const e = Math.floor(endSec * b.sampleRate)
  if (e - s < 10) throw new Error(`Pick an end time after the start. The file is ${b.duration.toFixed(2)} s long.`)
  const out = mapCh(b, (c) => c.slice(s, e))
  return fade(out, +o.fin || 0, +o.fout || 0, "linear")
}
function fade(b: Out, fin: number, fout: number, curve: string) {
  const shape = (t: number) => (curve === "exp" ? t * t : curve === "log" ? Math.sqrt(t) : curve === "s" ? 0.5 - 0.5 * Math.cos(Math.PI * t) : t)
  for (const c of b.channels) {
    const a = Math.min(c.length, Math.floor(fin * b.rate))
    const z = Math.min(c.length, Math.floor(fout * b.rate))
    for (let i = 0; i < a; i++) c[i] *= shape(i / a)
    for (let i = 0; i < z; i++) c[c.length - 1 - i] *= shape(i / z)
  }
  return b
}
const gain = (b: Out, g: number) => (b.channels.forEach((c) => { for (let i = 0; i < c.length; i++) c[i] *= g }), b)
function pitchShift(c: Float32Array, semis: number) {
  const r = Math.pow(2, semis / 12)
  return respeed(stretch(c, 1 / r), r)
}
function silenceCut(b: AudioBuffer, o: Vals): Out {
  const ch = chans(b)
  const win = Math.floor(b.sampleRate * 0.01)
  const thr = Math.pow(10, +o.thresh / 20)
  const n = Math.ceil(ch[0].length / win)
  const loud = new Uint8Array(n)
  for (let w = 0; w < n; w++) {
    let s = 0
    let k = 0
    for (const c of ch) for (let i = w * win; i < Math.min(c.length, (w + 1) * win); i++) (s += c[i] * c[i]), k++
    loud[w] = Math.sqrt(s / (k || 1)) > thr ? 1 : 0
  }
  const minW = Math.max(1, Math.round(+o.min / 10))
  const pad = Math.round(+o.pad / 10)
  const keepW = new Uint8Array(n)
  for (let w = 0; w < n; ) {
    if (loud[w]) { keepW[w++] = 1; continue }
    let e = w
    while (e < n && !loud[e]) e++
    const len = e - w
    const edge = w === 0 || e === n
    if (len < minW && !edge) for (let k = w; k < e; k++) keepW[k] = 1
    else if (!(edge && o.edges)) for (let k = 0; k < len; k++) if (k < pad || k >= len - pad) keepW[w + k] = 1
    else if (edge && o.edges) {
      if (w > 0) for (let k = 0; k < Math.min(pad, len); k++) keepW[w + k] = 1
      if (e < n) for (let k = Math.max(0, len - pad); k < len; k++) keepW[w + k] = 1
    }
    w = e
  }
  if (o.edges) {
    // only trim leading/trailing silence
    let a = 0
    let z = n
    while (a < n && !loud[a]) a++
    while (z > a && !loud[z - 1]) z--
    keepW.fill(0)
    for (let w = Math.max(0, a - pad); w < Math.min(n, z + pad); w++) keepW[w] = 1
  }
  const count = keepW.reduce((s, x) => s + x, 0)
  const out = ch.map(() => new Float32Array(count * win))
  let o2 = 0
  for (let w = 0; w < n; w++)
    if (keepW[w]) {
      ch.forEach((c, i) => out[i].set(c.subarray(w * win, Math.min(c.length, (w + 1) * win)), o2))
      o2 += win
    }
  return { channels: out.map((c) => c.subarray(0, Math.min(o2, c.length))), rate: b.sampleRate }
}

/* ── drawing ─────────────────────────────────────────────────────────────── */
function drawWave(ch: Float32Array[], o: Vals) {
  const W = +o.width
  const H = +o.height
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  const x = c.getContext("2d")!
  if (!o.transparent) (x.fillStyle = o.bg), x.fillRect(0, 0, W, H)
  const mono = new Float32Array(ch[0].length)
  ch.forEach((c2) => { for (let i = 0; i < mono.length; i++) mono[i] += c2[i] / ch.length })
  const step = mono.length / W
  const bar = o.style === "bars" ? Math.max(2, +o.bar) : 1
  const gapPx = o.style === "bars" ? Math.max(1, Math.round(bar / 2)) : 0
  let max = 0
  for (const v of mono) if (Math.abs(v) > max) max = Math.abs(v)
  const scale = max > 0 ? 1 / max : 1
  const g = x.createLinearGradient(0, 0, W, 0)
  g.addColorStop(0, o.color)
  g.addColorStop(1, o.color2 || o.color)
  x.fillStyle = g
  x.strokeStyle = g
  if (o.style === "line") {
    x.beginPath()
    x.lineWidth = 2
    for (let px = 0; px < W; px++) {
      let s = 0
      const a = Math.floor(px * step)
      const z = Math.floor((px + 1) * step)
      for (let i = a; i < z; i++) s += mono[i] * mono[i]
      const v = Math.sqrt(s / Math.max(1, z - a)) * scale
      x.lineTo(px, H / 2 - v * H * 0.45)
    }
    x.stroke()
    return c
  }
  for (let px = 0; px < W; px += bar + gapPx) {
    let lo = 0
    let hi = 0
    const a = Math.floor(px * step)
    const z = Math.min(mono.length, Math.floor((px + bar) * step))
    for (let i = a; i < z; i++) (lo = Math.min(lo, mono[i])), (hi = Math.max(hi, mono[i]))
    lo *= scale
    hi *= scale
    if (o.style === "bars") {
      const h = Math.max(2, (hi - lo) * H * 0.45)
      const r = Math.min(bar / 2, h / 2)
      x.beginPath()
      x.roundRect(px, H / 2 - h / 2, bar, h, r)
      x.fill()
    } else x.fillRect(px, H / 2 - hi * H * 0.48, 1, Math.max(1, (hi - lo) * H * 0.48))
  }
  return c
}
const MAPS: Record<string, [number, number, number][]> = {
  inferno: [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]],
  viridis: [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]],
  gray: [[0, 0, 0], [255, 255, 255]],
  ocean: [[3, 7, 30], [10, 60, 120], [30, 150, 200], [180, 240, 255]],
}
function cmap(name: string, t: number) {
  const s = MAPS[name] ?? MAPS.inferno
  const x = clamp(t, 0, 1) * (s.length - 1)
  const i = Math.min(s.length - 2, Math.floor(x))
  const f = x - i
  return s[i].map((v, k) => Math.round(v + (s[i + 1][k] - v) * f))
}

/* ── video helpers ───────────────────────────────────────────────────────── */
async function openVideo(file: File) {
  const v = document.createElement("video")
  v.preload = "auto"
  v.playsInline = true
  v.crossOrigin = "anonymous"
  v.src = URL.createObjectURL(file)
  await new Promise<void>((res, rej) => {
    v.onloadeddata = () => res()
    v.onerror = () => rej(new Error("Your browser can't play this video. MP4 (H.264) and WebM work everywhere; MOV/MKV/HEVC depend on your browser."))
  })
  if (!isFinite(v.duration)) {
    // some recorded WebM files report Infinity until you seek to the end
    v.currentTime = 1e9
    await new Promise((r) => (v.ontimeupdate = r))
    v.ontimeupdate = null
  }
  return v
}
const seek = (v: HTMLVideoElement, t: number) =>
  new Promise<void>((res) => {
    if (Math.abs(v.currentTime - t) < 1e-3 && v.readyState >= 2) return res()
    v.onseeked = () => ((v.onseeked = null), res())
    v.currentTime = t
  })
const done = (v: HTMLVideoElement) => URL.revokeObjectURL(v.src)
function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas")
  c.width = Math.max(2, Math.round(w / 2) * 2)
  c.height = Math.max(2, Math.round(h / 2) * 2)
  return c
}
function pickMime(kind: "video" | "audio", pref = "auto") {
  if (typeof MediaRecorder === "undefined") return ""
  const v = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
  const m = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4"]
  const a = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"]
  const list = kind === "audio" ? (pref === "mp4" ? ["audio/mp4", ...a] : a) : pref === "mp4" ? [...m, ...v] : pref === "webm" ? [...v, ...m] : [...m, ...v]
  return list.find((t) => MediaRecorder.isTypeSupported(t)) ?? ""
}
const extOf = (mime: string) => (mime.includes("mp4") ? (mime.startsWith("audio") ? "m4a" : "mp4") : mime.includes("ogg") ? "ogg" : "webm")
const plain = (mime: string, kind: string) => mime.split(";")[0] || `${kind}/webm`

type Render = {
  w: number
  h: number
  start?: number
  end?: number
  rate?: number
  audio?: boolean
  fps?: number
  kbps?: number
  format?: string
  draw?: (x: CanvasRenderingContext2D, v: HTMLVideoElement, w: number, h: number) => void
}
/** Play the video into a canvas and record it. Runs in real time (or faster with rate > 1). */
async function renderVideo(file: File, cfg: Render | ((v: HTMLVideoElement) => Render), progress: (p: number, m?: string) => void) {
  if (typeof MediaRecorder === "undefined") throw new Error("This browser can't record video (no MediaRecorder).")
  const v = await openVideo(file)
  const c0 = typeof cfg === "function" ? cfg(v) : cfg
  const start = clamp(c0.start ?? 0, 0, v.duration)
  const end = c0.end && c0.end > 0 ? Math.min(c0.end, v.duration) : v.duration
  if (end - start < 0.05) throw new Error(`Pick an end time after the start. The video is ${v.duration.toFixed(2)} s long.`)
  const c = canvasOf(c0.w, c0.h)
  const x = c.getContext("2d")!
  const draw = c0.draw ?? ((x2, v2, w, h) => x2.drawImage(v2, 0, 0, w, h))
  const stream = c.captureStream(c0.fps ?? 30)
  let actx: AudioContext | null = null
  if (c0.audio !== false) {
    try {
      actx = new AudioContext()
      const src = actx.createMediaElementSource(v)
      const dest = actx.createMediaStreamDestination()
      src.connect(dest)
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t))
    } catch {
      actx = null
    }
  } else v.muted = true
  const mime = pickMime("video", c0.format)
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: (c0.kbps ?? 4000) * 1000, audioBitsPerSecond: 128000 })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  await seek(v, start)
  v.playbackRate = c0.rate ?? 1
  draw(x, v, c.width, c.height)
  await actx?.resume()
  rec.start(500)
  const total = (end - start) / (c0.rate ?? 1)
  await new Promise<void>((res, rej) => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      v.pause()
      res()
    }
    const tick = () => {
      if (finished) return
      draw(x, v, c.width, c.height)
      progress((v.currentTime - start) / (end - start), `Recording · about ${Math.max(0, Math.ceil(total - (v.currentTime - start) / (c0.rate ?? 1)))} s left. Keep this tab open.`)
      if (v.currentTime >= end - 0.01 || v.ended) finish()
      else frame()
    }
    const frame = () => ("requestVideoFrameCallback" in v ? (v as any).requestVideoFrameCallback(tick) : requestAnimationFrame(tick))
    v.onended = finish
    v.ontimeupdate = () => v.currentTime >= end - 0.01 && finish()
    v.onerror = () => rej(new Error("Playback failed while rendering."))
    v.play().then(frame, rej)
  })
  await new Promise<void>((r) => {
    rec.onstop = () => r()
    rec.stop()
  })
  stream.getTracks().forEach((t) => t.stop())
  actx?.close()
  done(v)
  const blob = new Blob(chunks, { type: plain(mime, "video") })
  return { blob, ext: extOf(mime), w: c.width, h: c.height, dur: end - start }
}
const videoOpts = (more: Opt[] = []): Opt[] => [
  ...more,
  { key: "format", label: "Output", type: "select", def: "auto", choices: [["auto", "Auto (MP4 when supported)"], ["mp4", "MP4"], ["webm", "WebM"]] },
  { key: "kbps", label: "Video bitrate", type: "number", def: 4000, min: 200, max: 40000, step: 100, suffix: "kbps" },
]
const VNOTE = "Processing plays the video in a hidden player and records it, so it takes about as long as the clip. Keep this tab in front while it works."
function videoOp(make: (v: HTMLVideoElement, o: Vals) => Render, extra: { opts?: Opt[]; button?: string; suffix?: string; note?: string } = {}) {
  return {
    type: "file" as const,
    accept: VIDEO,
    button: extra.button ?? "Process video",
    note: extra.note ?? VNOTE,
    opts: videoOpts(extra.opts),
    run: async ([f]: File[], o: Vals, progress: (p: number, m?: string) => void): Promise<Result> => {
      const r = await renderVideo(f, (v) => ({ format: o.format, kbps: +o.kbps, ...make(v, o) }), progress)
      return {
        stats: [{ label: "Output", value: `${r.w}×${r.h}`, big: true }, { label: "Clip length", value: fmtTime(r.dur) }, { label: "Size", value: `${fmtBytes(f.size)} → ${fmtBytes(r.blob.size)}` }],
        downloads: [{ blob: r.blob, name: `${base(f.name)}${extra.suffix ?? ""}.${r.ext}` }],
      }
    },
  }
}
const fitW = (v: HTMLVideoElement, w: number) => (w > 0 && w < v.videoWidth ? [w, (v.videoHeight * w) / v.videoWidth] : [v.videoWidth, v.videoHeight])
async function grab(v: HTMLVideoElement, t: number, w: number, h: number) {
  await seek(v, clamp(t, 0, Math.max(0, v.duration - 0.01)))
  const c = canvasOf(w, h)
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height)
  return c
}
const toBlob = (c: HTMLCanvasElement, type = "image/png", q = 0.9) => new Promise<Blob>((r) => c.toBlob((b) => r(b!), type, q))

/* ── generators (one graph, played live or rendered offline) ─────────────── */
type Synth = {
  opts: Opt[]
  dur: (o: Vals) => number
  build: (ctx: BaseAudioContext, o: Vals, out: AudioNode, dur: number, live: boolean) => void
  stereo?: boolean
  presets?: { label: string; vals: Vals }[]
  hint?: string
}
function noiseBuffer(ctx: BaseAudioContext, kind: string, seconds: number) {
  const n = Math.floor(ctx.sampleRate * seconds)
  const b = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = b.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1
    if (kind === "pink") {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
      b6 = w * 0.115926
    } else if (kind === "brown") {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    } else if (kind === "blue") {
      d[i] = (w - last) * 0.5
      last = w
    } else d[i] = w * 0.5
  }
  return b
}
const wave = (o: string) => o as OscillatorType
const SYNTHS: Record<string, Synth> = {
  tone: {
    opts: [
      { key: "freq", label: "Frequency", type: "number", def: 440, min: 1, max: 22000, step: 1, suffix: "Hz" },
      { key: "wave", label: "Waveform", type: "select", def: "sine", choices: ["sine", "square", "sawtooth", "triangle"] },
      { key: "vol", label: "Volume", type: "range", def: 30, min: 0, max: 100, suffix: "%" },
      { key: "pan", label: "Balance (L ↔ R)", type: "range", def: 0, min: -100, max: 100 },
      { key: "dur", label: "Length for download", type: "number", def: 5, min: 0.1, max: 600, step: 0.1, suffix: "s" },
    ],
    presets: [
      { label: "A4 · 440", vals: { freq: 440 } },
      { label: "Middle C · 261.6", vals: { freq: 261.63 } },
      { label: "1 kHz test", vals: { freq: 1000 } },
      { label: "50 Hz hum", vals: { freq: 50 } },
      { label: "Mosquito · 17.4k", vals: { freq: 17400 } },
    ],
    dur: (o) => +o.dur,
    build: (ctx, o, out, dur, live) => {
      const osc = ctx.createOscillator()
      osc.type = wave(o.wave)
      osc.frequency.value = +o.freq
      const g = ctx.createGain()
      const v = (+o.vol / 100) ** 2
      g.gain.setValueAtTime(0, 0)
      g.gain.linearRampToValueAtTime(v, 0.02)
      if (!live) g.gain.setValueAtTime(v, Math.max(0.02, dur - 0.02)), g.gain.linearRampToValueAtTime(0, dur)
      const p = ctx.createStereoPanner()
      p.pan.value = +o.pan / 100
      osc.connect(g).connect(p).connect(out)
      osc.start()
    },
    stereo: true,
    hint: "Start quietly. High tones and square waves get loud fast.",
  },
  noise: {
    opts: [
      { key: "kind", label: "Colour", type: "select", def: "pink", choices: [["white", "White · bright hiss"], ["pink", "Pink · balanced, rain-like"], ["brown", "Brown · deep rumble"], ["blue", "Blue · sharp, airy"]] },
      { key: "vol", label: "Volume", type: "range", def: 40, min: 0, max: 100, suffix: "%" },
      { key: "lp", label: "Soften (low-pass)", type: "range", def: 20000, min: 200, max: 20000, step: 100, suffix: "Hz" },
      { key: "dur", label: "Length for download", type: "number", def: 60, min: 1, max: 1800, suffix: "s" },
    ],
    dur: (o) => +o.dur,
    build: (ctx, o, out, dur, live) => {
      const s = ctx.createBufferSource()
      s.buffer = noiseBuffer(ctx, o.kind, live ? 8 : dur)
      s.loop = live
      const f = ctx.createBiquadFilter()
      f.type = "lowpass"
      f.frequency.value = +o.lp
      const g = ctx.createGain()
      g.gain.value = (+o.vol / 100) ** 2
      s.connect(f).connect(g).connect(out)
      s.start()
    },
    hint: "Good for focus, sleep or masking background chatter.",
  },
  binaural: {
    opts: [
      { key: "carrier", label: "Base tone", type: "number", def: 200, min: 40, max: 1000, suffix: "Hz" },
      { key: "beat", label: "Beat frequency", type: "number", def: 10, min: 0.5, max: 45, step: 0.5, suffix: "Hz" },
      { key: "vol", label: "Volume", type: "range", def: 25, min: 0, max: 100, suffix: "%" },
      { key: "noise", label: "Pink noise bed", type: "range", def: 0, min: 0, max: 100, suffix: "%" },
      { key: "dur", label: "Length for download", type: "number", def: 300, min: 5, max: 3600, suffix: "s" },
    ],
    presets: [
      { label: "Delta · 2 Hz", vals: { beat: 2 } },
      { label: "Theta · 6 Hz", vals: { beat: 6 } },
      { label: "Alpha · 10 Hz", vals: { beat: 10 } },
      { label: "Beta · 18 Hz", vals: { beat: 18 } },
      { label: "Gamma · 40 Hz", vals: { beat: 40 } },
    ],
    stereo: true,
    dur: (o) => +o.dur,
    build: (ctx, o, out, dur, live) => {
      const m = ctx.createChannelMerger(2)
      ;[+o.carrier - +o.beat / 2, +o.carrier + +o.beat / 2].forEach((f, i) => {
        const osc = ctx.createOscillator()
        osc.frequency.value = f
        const gg = ctx.createGain()
        gg.gain.value = (+o.vol / 100) ** 2
        osc.connect(gg).connect(m, 0, i)
        osc.start()
      })
      if (+o.noise > 0) {
        const s = ctx.createBufferSource()
        s.buffer = noiseBuffer(ctx, "pink", live ? 8 : dur)
        s.loop = live
        const ng = ctx.createGain()
        ng.gain.value = (+o.noise / 100) ** 2 * 0.5
        s.connect(ng).connect(out)
        s.start()
      }
      m.connect(out)
    },
    hint: "Use headphones: each ear gets a slightly different tone and your brain hears the difference as a pulse.",
  },
  sweep: {
    opts: [
      { key: "from", label: "Start", type: "number", def: 20, min: 1, max: 22000, suffix: "Hz" },
      { key: "to", label: "End", type: "number", def: 20000, min: 1, max: 22000, suffix: "Hz" },
      { key: "dur", label: "Duration", type: "number", def: 10, min: 0.5, max: 300, step: 0.5, suffix: "s" },
      { key: "curve", label: "Sweep", type: "select", def: "log", choices: [["log", "Logarithmic (even per octave)"], ["lin", "Linear"]] },
      { key: "wave", label: "Waveform", type: "select", def: "sine", choices: ["sine", "square", "sawtooth", "triangle"] },
      { key: "vol", label: "Volume", type: "range", def: 30, min: 0, max: 100, suffix: "%" },
    ],
    dur: (o) => +o.dur,
    build: (ctx, o, out, dur) => {
      const osc = ctx.createOscillator()
      osc.type = wave(o.wave)
      const t0 = ctx.currentTime
      osc.frequency.setValueAtTime(+o.from, t0)
      if (o.curve === "log") osc.frequency.exponentialRampToValueAtTime(+o.to, t0 + dur)
      else osc.frequency.linearRampToValueAtTime(+o.to, t0 + dur)
      const g = ctx.createGain()
      const v = (+o.vol / 100) ** 2
      g.gain.setValueAtTime(0, t0)
      g.gain.linearRampToValueAtTime(v, t0 + 0.02)
      g.gain.setValueAtTime(v, t0 + dur - 0.03)
      g.gain.linearRampToValueAtTime(0, t0 + dur)
      osc.connect(g).connect(out)
      osc.start(t0)
      osc.stop(t0 + dur)
    },
    hint: "Test speakers and headphones, or find the highest pitch you can still hear.",
  },
}
function SynthTool({ id }: { id: string }) {
  const s = SYNTHS[id]
  const [vals, setVals] = useState<Vals>(() => defaults(s.opts))
  const set = (k: string, v: any) => setVals((p) => ({ ...p, [k]: v }))
  const ctxRef = useRef<AudioContext | null>(null)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState<Blob | null>(null)
  const anal = useRef<AnalyserNode | null>(null)
  const scope = useRef<HTMLCanvasElement>(null)

  function stop() {
    ctxRef.current?.close()
    ctxRef.current = null
    setPlaying(false)
  }
  function start(v = vals) {
    ctxRef.current?.close()
    const ctx = new AudioContext()
    ctxRef.current = ctx
    const a = ctx.createAnalyser()
    a.fftSize = 2048
    a.connect(ctx.destination)
    anal.current = a
    s.build(ctx, v, a, s.dur(v), id !== "sweep")
    setPlaying(true)
    if (id === "sweep") setTimeout(() => ctxRef.current === ctx && stop(), s.dur(v) * 1000 + 100)
  }
  useEffect(() => {
    if (playing && id !== "sweep") start(vals)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vals])
  useEffect(() => () => void ctxRef.current?.close(), [])
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const draw = () => {
      const c = scope.current
      const a = anal.current
      if (c && a) {
        const d = new Float32Array(a.fftSize)
        a.getFloatTimeDomainData(d)
        const x = c.getContext("2d")!
        x.clearRect(0, 0, c.width, c.height)
        x.strokeStyle = getComputedStyle(c).color
        x.lineWidth = 2
        x.beginPath()
        for (let i = 0; i < d.length; i++) x.lineTo((i / d.length) * c.width, c.height / 2 - d[i] * c.height * 0.45)
        x.stroke()
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [playing])

  async function render() {
    setBusy(true)
    try {
      const dur = s.dur(vals)
      const off = new OfflineAudioContext(s.stereo || id === "binaural" ? 2 : 1, Math.ceil(dur * 44100), 44100)
      s.build(off, vals, off.destination, dur, false)
      setFile(wav(await off.startRendering()))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-4">
      {s.presets && (
        <div className="flex flex-wrap gap-2">
          {s.presets.map((p) => (
            <button key={p.label} type="button" onClick={() => setVals((v) => ({ ...v, ...p.vals }))} className="rounded-full border bg-background px-3 py-1 text-xs hover:border-primary/50 hover:text-primary">
              {p.label}
            </button>
          ))}
        </div>
      )}
      <Panel title="Settings">
        <Options opts={s.opts} vals={vals} set={set} cols={2} />
      </Panel>
      <div className="flex flex-wrap items-center gap-2">
        {playing ? (
          <Btn onClick={stop} className="px-6 py-2.5">
            <Square className="size-4" /> Stop
          </Btn>
        ) : (
          <Btn onClick={() => start()} className="px-6 py-2.5">
            <Play className="size-4" /> Play
          </Btn>
        )}
        <Btn variant="ghost" onClick={render} disabled={busy}>
          {busy ? "Rendering…" : `Make WAV (${s.dur(vals)} s)`}
        </Btn>
        {file && <DownloadBtn blob={file} name={`${id}.wav`} label={`Download · ${fmtBytes(file.size)}`} />}
      </div>
      <canvas ref={scope} width={800} height={120} className={cn("h-28 w-full rounded-2xl border bg-card text-primary", !playing && "opacity-40")} />
      {file && <MediaPreview blob={file} />}
      {s.hint && <p className="text-sm text-muted-foreground">{s.hint}</p>}
    </div>
  )
}

/* ── metronome ───────────────────────────────────────────────────────────── */
function click(ctx: BaseAudioContext, t: number, accent: boolean, sound: string, out: AudioNode, vol: number) {
  const g = ctx.createGain()
  g.connect(out)
  if (sound === "wood") {
    const s = ctx.createBufferSource()
    s.buffer = noiseBuffer(ctx, "white", 0.05)
    const f = ctx.createBiquadFilter()
    f.type = "bandpass"
    f.frequency.value = accent ? 2500 : 1800
    f.Q.value = 8
    s.connect(f).connect(g)
    g.gain.setValueAtTime(vol * 4, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05)
    s.start(t)
    return
  }
  const o = ctx.createOscillator()
  o.type = sound === "beep" ? "square" : "sine"
  o.frequency.value = accent ? (sound === "beep" ? 1760 : 1500) : sound === "beep" ? 880 : 1000
  o.connect(g)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + (sound === "beep" ? 0.08 : 0.04))
  o.start(t)
  o.stop(t + 0.1)
}
function Metronome() {
  const [bpm, setBpm] = useState(100)
  const [beats, setBeats] = useState(4)
  const [sub, setSub] = useState(1)
  const [sound, setSound] = useState("click")
  const [vol, setVol] = useState(70)
  const [on, setOn] = useState(false)
  const [beat, setBeat] = useState(-1)
  const taps = useRef<number[]>([])
  const st = useRef({ bpm, beats, sub, sound, vol })
  st.current = { bpm, beats, sub, sound, vol }
  useEffect(() => {
    if (!on) return
    const ctx = new AudioContext()
    let next = ctx.currentTime + 0.1
    let n = 0
    const timers: number[] = []
    const id = window.setInterval(() => {
      const s = st.current
      while (next < ctx.currentTime + 0.12) {
        const step = n % (s.beats * s.sub)
        const main = step % s.sub === 0
        click(ctx, next, step === 0, s.sound, ctx.destination, (s.vol / 100) * (main ? 0.9 : 0.35))
        if (main) {
          const b = step / s.sub
          timers.push(window.setTimeout(() => setBeat(b), (next - ctx.currentTime) * 1000))
        }
        next += 60 / s.bpm / s.sub
        n++
      }
    }, 25)
    return () => {
      clearInterval(id)
      timers.forEach(clearTimeout)
      ctx.close()
      setBeat(-1)
    }
  }, [on])
  function tap() {
    const now = performance.now()
    taps.current = [...taps.current.filter((t) => now - t < 3000), now]
    if (taps.current.length > 1) {
      const d = (taps.current[taps.current.length - 1] - taps.current[0]) / (taps.current.length - 1)
      setBpm(Math.round(60000 / d))
    }
  }
  async function exportWav() {
    const bars = 8
    const dur = (60 / bpm) * beats * bars
    const off = new OfflineAudioContext(1, Math.ceil(dur * 44100), 44100)
    for (let i = 0; i < beats * sub * bars; i++) {
      const step = i % (beats * sub)
      click(off, (i * 60) / bpm / sub, step === 0, sound, off.destination, (vol / 100) * (step % sub === 0 ? 0.9 : 0.35))
    }
    save(wav(await off.startRendering()), `metronome-${bpm}bpm.wav`)
  }
  const tempo = bpm < 60 ? "Largo" : bpm < 76 ? "Adagio" : bpm < 108 ? "Andante" : bpm < 120 ? "Moderato" : bpm < 156 ? "Allegro" : bpm < 176 ? "Vivace" : "Presto"
  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-col items-center gap-5 py-4">
          <div className="text-center">
            <p className="font-display text-7xl tabular-nums">{bpm}</p>
            <p className={kicker}>BPM · {tempo}</p>
          </div>
          <div className="flex gap-2">
            {Array.from({ length: beats }, (_, i) => (
              <span key={i} className={cn("size-5 rounded-full border-2 transition", beat === i ? (i === 0 ? "scale-125 border-primary bg-primary" : "scale-110 border-foreground bg-foreground") : "border-border")} />
            ))}
          </div>
          <input type="range" min={20} max={300} value={bpm} onChange={(e) => setBpm(+e.target.value)} className="w-full max-w-md accent-[var(--primary)]" />
          <div className="flex flex-wrap justify-center gap-2">
            {[-5, -1, 1, 5].map((d) => (
              <Btn key={d} variant="ghost" onClick={() => setBpm((b) => clamp(b + d, 20, 300))}>
                {d > 0 ? `+${d}` : d}
              </Btn>
            ))}
            <Btn variant="soft" onClick={tap}>
              Tap tempo
            </Btn>
          </div>
          <Btn onClick={() => setOn(!on)} className="px-8 py-3 text-base">
            {on ? <Pause className="size-4" /> : <Play className="size-4" />} {on ? "Stop" : "Start"}
          </Btn>
        </div>
      </Panel>
      <Panel title="Settings">
        <Options
          cols={2}
          opts={[
            { key: "beats", label: "Beats per bar", type: "select", def: "4", choices: ["1", "2", "3", "4", "5", "6", "7", "9", "12"] },
            { key: "sub", label: "Subdivision", type: "select", def: "1", choices: [["1", "Quarter notes"], ["2", "Eighths"], ["3", "Triplets"], ["4", "Sixteenths"]] },
            { key: "sound", label: "Sound", type: "select", def: "click", choices: [["click", "Click"], ["beep", "Beep"], ["wood", "Woodblock"]] },
            { key: "vol", label: "Volume", type: "range", def: 70, min: 0, max: 100, suffix: "%" },
          ]}
          vals={{ beats: String(beats), sub: String(sub), sound, vol }}
          set={(k, v) => (k === "beats" ? setBeats(+v) : k === "sub" ? setSub(+v) : k === "sound" ? setSound(v) : setVol(+v))}
        />
        <div className="mt-3">
          <Btn variant="ghost" onClick={exportWav}>
            Download 8 bars as WAV
          </Btn>
        </div>
      </Panel>
    </div>
  )
}

/* ── DTMF ────────────────────────────────────────────────────────────────── */
const DTMF: Record<string, [number, number]> = {}
"123A456B789C*0#D".split("").forEach((k, i) => (DTMF[k] = [[697, 770, 852, 941][Math.floor(i / 4)], [1209, 1336, 1477, 1633][i % 4]]))
function dtmfTone(ctx: BaseAudioContext, k: string, t: number, len: number, out: AudioNode) {
  const f = DTMF[k.toUpperCase()]
  if (!f) return
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.25, t + 0.005)
  g.gain.setValueAtTime(0.25, t + len - 0.005)
  g.gain.linearRampToValueAtTime(0, t + len)
  g.connect(out)
  f.forEach((hz) => {
    const o = ctx.createOscillator()
    o.frequency.value = hz
    o.connect(g)
    o.start(t)
    o.stop(t + len)
  })
}
function Dtmf() {
  const [seq, setSeq] = useState("")
  const [len, setLen] = useState(120)
  const [gap, setGap] = useState(80)
  const ctx = useRef<AudioContext | null>(null)
  const live = () => (ctx.current ??= new AudioContext())
  const keys = seq.toUpperCase().split("").filter((k) => DTMF[k] || k === "," || k === " ")
  function play() {
    const c = live()
    let t = c.currentTime + 0.05
    for (const k of keys) {
      if (k === "," || k === " ") t += 0.5
      else dtmfTone(c, k, t, len / 1000, c.destination), (t += (len + gap) / 1000)
    }
  }
  async function download() {
    const dur = keys.reduce((s, k) => s + (DTMF[k] ? (len + gap) / 1000 : 0.5), 0.1)
    const off = new OfflineAudioContext(1, Math.ceil(dur * 44100), 44100)
    let t = 0.05
    for (const k of keys) {
      if (!DTMF[k]) t += 0.5
      else dtmfTone(off, k, t, len / 1000, off.destination), (t += (len + gap) / 1000)
    }
    save(wav(await off.startRendering()), `dtmf-${seq.replace(/[^0-9A-D*#]/gi, "") || "tones"}.wav`)
  }
  return (
    <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
      <Panel title="Keypad">
        <div className="grid grid-cols-4 gap-2">
          {"123A456B789C*0#D".split("").map((k) => (
            <button
              key={k}
              type="button"
              onPointerDown={() => {
                const c = live()
                dtmfTone(c, k, c.currentTime, 0.18, c.destination)
                setSeq((s) => s + k)
              }}
              className={cn("aspect-square rounded-2xl border bg-background font-display text-2xl transition active:scale-95 active:bg-primary active:text-primary-foreground", /[A-D]/.test(k) && "text-muted-foreground")}
            >
              {k}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Sequence">
        <input value={seq} onChange={(e) => setSeq(e.target.value)} placeholder="Type digits, e.g. 555-0123 (comma = pause)" className="w-full rounded-xl border bg-background px-3 py-2 font-mono text-lg outline-none focus:border-primary/60" />
        <div className="mt-3">
          <Options
            cols={2}
            opts={[
              { key: "len", label: "Tone length", type: "range", def: 120, min: 40, max: 500, suffix: "ms" },
              { key: "gap", label: "Gap", type: "range", def: 80, min: 20, max: 500, suffix: "ms" },
            ]}
            vals={{ len, gap }}
            set={(k, v) => (k === "len" ? setLen(+v) : setGap(+v))}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn onClick={play} disabled={!keys.length}>
            <Play className="size-4" /> Play
          </Btn>
          <Btn variant="ghost" onClick={download} disabled={!keys.length}>
            Download WAV
          </Btn>
          <Btn variant="soft" onClick={() => setSeq("")}>
            Clear
          </Btn>
        </div>
        <table className="mt-5 w-full text-center font-mono text-xs text-muted-foreground">
          <tbody>
            <tr>
              <td />
              {[1209, 1336, 1477, 1633].map((h) => (
                <td key={h} className="py-1">{h} Hz</td>
              ))}
            </tr>
            {[697, 770, 852, 941].map((l, r) => (
              <tr key={l}>
                <td className="py-1 text-left">{l} Hz</td>
                {"123A456B789C*0#D".slice(r * 4, r * 4 + 4).split("").map((k) => (
                  <td key={k} className="py-1 text-foreground">{k}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  )
}

/* ── recorders ───────────────────────────────────────────────────────────── */
type Take = { blob: Blob; name: string; secs: number }
function Recorder({ mode }: { mode: "voice" | "webcam" | "screen" }) {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [err, setErr] = useState("")
  const [state, setState] = useState<"idle" | "rec" | "paused">("idle")
  const [secs, setSecs] = useState(0)
  const [takes, setTakes] = useState<Take[]>([])
  const [opts, setOpts] = useState<Vals>({ mic: true, sysAudio: true, quality: "1280", format: "auto", echo: true, noise: true, mirror: true })
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const video = useRef<HTMLVideoElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  const extra = useRef<{ ctx?: AudioContext; streams: MediaStream[] }>({ streams: [] })

  useEffect(() => {
    if (video.current) video.current.srcObject = stream
  }, [stream])
  useEffect(() => () => release(), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (state !== "rec") return
    const t = setInterval(() => setSecs((s) => s + 0.1), 100)
    return () => clearInterval(t)
  }, [state])

  function release() {
    extra.current.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))
    extra.current.ctx?.close()
    extra.current = { streams: [] }
    setStream(null)
  }
  async function open() {
    setErr("")
    release()
    try {
      const audioC = { echoCancellation: !!opts.echo, noiseSuppression: !!opts.noise, autoGainControl: true }
      let s: MediaStream
      const ctx = new AudioContext()
      extra.current.ctx = ctx
      if (mode === "voice") s = await navigator.mediaDevices.getUserMedia({ audio: audioC })
      else if (mode === "webcam") s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: +opts.quality }, height: { ideal: (+opts.quality * 9) / 16 } }, audio: opts.mic ? audioC : false })
      else {
        const disp = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: !!opts.sysAudio })
        extra.current.streams.push(disp)
        const tracks: MediaStreamTrack[] = [...disp.getVideoTracks()]
        const dest = ctx.createMediaStreamDestination()
        let any = false
        if (disp.getAudioTracks().length) ctx.createMediaStreamSource(disp).connect(dest), (any = true)
        if (opts.mic) {
          try {
            const m = await navigator.mediaDevices.getUserMedia({ audio: audioC })
            extra.current.streams.push(m)
            ctx.createMediaStreamSource(m).connect(dest)
            any = true
          } catch {
            /* mic denied: carry on without it */
          }
        }
        if (any) tracks.push(...dest.stream.getAudioTracks())
        s = new MediaStream(tracks)
        disp.getVideoTracks()[0].addEventListener("ended", () => rec.current?.state !== "inactive" && rec.current?.stop())
      }
      extra.current.streams.push(s)
      if (s.getAudioTracks().length) {
        const a = ctx.createAnalyser()
        ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(a)
        const d = new Float32Array(a.fftSize)
        const tick = () => {
          if (extra.current.ctx !== ctx) return
          a.getFloatTimeDomainData(d)
          const lvl = Math.min(1, Math.sqrt(d.reduce((x, y) => x + y * y, 0) / d.length) * 4)
          if (meter.current) meter.current.style.width = `${lvl * 100}%`
          requestAnimationFrame(tick)
        }
        tick()
      }
      setStream(s)
    } catch (e: any) {
      ctxCloseQuiet()
      setErr(e?.name === "NotAllowedError" ? "Permission was blocked. Allow access in your browser's address bar and try again." : e?.name === "NotFoundError" ? "No camera or microphone was found." : e?.message || String(e))
    }
  }
  function ctxCloseQuiet() {
    extra.current.ctx?.close().catch(() => {})
    extra.current.ctx = undefined
  }
  function startRec() {
    if (!stream) return
    const mime = pickMime(mode === "voice" ? "audio" : "video", opts.format)
    const r = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: mode === "screen" ? 6_000_000 : 3_000_000 })
    chunks.current = []
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
    const started = Date.now()
    let paused = 0
    let pausedAt = 0
    r.onpause = () => (pausedAt = Date.now())
    r.onresume = () => (paused += Date.now() - pausedAt)
    r.onstop = () => {
      const kind = mode === "voice" ? "audio" : "video"
      const blob = new Blob(chunks.current, { type: plain(r.mimeType || mime, kind) })
      const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
      setTakes((t) => [{ blob, name: `${mode === "voice" ? "voice" : mode}-${stamp}.${extOf(r.mimeType || mime)}`, secs: (Date.now() - started - paused) / 1000 }, ...t])
      setState("idle")
      if (mode === "screen") release()
    }
    r.start(1000)
    rec.current = r
    setSecs(0)
    setState("rec")
  }
  async function asWav(t: Take) {
    const b = await decode(t.blob)
    save(wav(b), t.name.replace(/\.\w+$/, ".wav"))
  }
  const Icon = mode === "voice" ? Mic : mode === "webcam" ? Camera : Monitor
  return (
    <div className="space-y-4">
      <Panel title="Setup">
        <Options
          cols={3}
          vals={opts}
          set={(k, v) => setOpts((o) => ({ ...o, [k]: v }))}
          opts={
            mode === "voice"
              ? [
                  { key: "echo", label: "Echo cancellation", type: "bool", def: true },
                  { key: "noise", label: "Noise suppression", type: "bool", def: true },
                  { key: "format", label: "Format", type: "select", def: "auto", choices: [["auto", "WebM/Opus (small)"], ["mp4", "M4A when supported"]] },
                ]
              : mode === "webcam"
                ? [
                    { key: "quality", label: "Resolution", type: "select", def: "1280", choices: [["640", "480p"], ["1280", "720p"], ["1920", "1080p"], ["3840", "4K (if your camera can)"]] },
                    { key: "mic", label: "Record microphone", type: "bool", def: true },
                    { key: "format", label: "Format", type: "select", def: "auto", choices: [["auto", "Auto (MP4 when supported)"], ["mp4", "MP4"], ["webm", "WebM"]] },
                  ]
                : [
                    { key: "sysAudio", label: "Tab/system audio", type: "bool", def: true, hint: "Tick 'share audio' in the browser's picker too" },
                    { key: "mic", label: "Add microphone", type: "bool", def: true },
                    { key: "format", label: "Format", type: "select", def: "auto", choices: [["auto", "Auto (MP4 when supported)"], ["mp4", "MP4"], ["webm", "WebM"]] },
                  ]
          }
        />
        {!stream && (
          <Btn onClick={open} className="mt-4 px-6 py-2.5">
            <Icon className="size-4" /> {mode === "voice" ? "Turn on microphone" : mode === "webcam" ? "Turn on camera" : "Choose screen, window or tab"}
          </Btn>
        )}
        {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{err}</p>}
      </Panel>
      {stream && (
        <Panel>
          {mode !== "voice" && <video ref={video} autoPlay muted playsInline className={cn("mb-4 max-h-[28rem] w-full rounded-xl bg-black", mode === "webcam" && opts.mirror && "-scale-x-100")} />}
          {stream.getAudioTracks().length > 0 && (
            <div className="mb-4 h-2 overflow-hidden rounded-full bg-muted">
              <div ref={meter} className="h-full rounded-full bg-primary transition-[width] duration-75" style={{ width: 0 }} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {state === "idle" ? (
              <Btn onClick={startRec} className="px-6 py-2.5">
                <Circle className="size-4 fill-red-500 text-red-500" /> Record
              </Btn>
            ) : (
              <>
                <Btn onClick={() => rec.current?.stop()} className="px-6 py-2.5">
                  <Square className="size-4" /> Stop
                </Btn>
                <Btn
                  variant="ghost"
                  onClick={() => {
                    if (state === "rec") rec.current?.pause(), setState("paused")
                    else rec.current?.resume(), setState("rec")
                  }}
                >
                  {state === "rec" ? <Pause className="size-4" /> : <Play className="size-4" />} {state === "rec" ? "Pause" : "Resume"}
                </Btn>
              </>
            )}
            <span className={cn("font-mono text-lg tabular-nums", state === "rec" && "text-red-500")}>
              {state !== "idle" && "● "}
              {fmtTime(secs)}
            </span>
            {state === "idle" && (
              <Btn variant="soft" onClick={release}>
                Turn off
              </Btn>
            )}
          </div>
        </Panel>
      )}
      {takes.length > 0 && (
        <Panel title={`Recordings · ${takes.length}`}>
          <ul className="space-y-3">
            {takes.map((t) => (
              <li key={t.name} className="rounded-xl border bg-background p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate font-medium">{t.name}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{fmtTime(t.secs)}</span>
                    <DownloadBtn blob={t.blob} name={t.name} label={fmtBytes(t.blob.size)} />
                    {mode === "voice" && (
                      <Btn variant="ghost" onClick={() => asWav(t)}>
                        WAV
                      </Btn>
                    )}
                    <button type="button" onClick={() => setTakes((x) => x.filter((y) => y !== t))} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Delete">
                      <Trash2 className="size-4" />
                    </button>
                  </span>
                </div>
                <MediaPreview blob={t.blob} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="text-sm text-muted-foreground">Recordings stay in this tab until you download them. Nothing is uploaded.</p>
    </div>
  )
}

const FILTERS: [string, string][] = [["none", "None"], ["grayscale(1)", "Black & white"], ["sepia(0.8)", "Sepia"], ["contrast(1.3) saturate(1.3)", "Vivid"], ["brightness(1.15) contrast(0.9) saturate(0.8)", "Soft"], ["contrast(1.2) brightness(0.9) hue-rotate(-10deg)", "Cool"], ["invert(1)", "Invert"]]
function WebcamPhoto() {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [err, setErr] = useState("")
  const [shots, setShots] = useState<{ blob: Blob; url: string; name: string }[]>([])
  const [o, setO] = useState<Vals>({ mirror: true, timer: "0", filter: "none", format: "image/jpeg", burst: "1" })
  const [count, setCount] = useState(0)
  const [flash, setFlash] = useState(false)
  const v = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (v.current) v.current.srcObject = stream
  }, [stream])
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream])
  async function open() {
    setErr("")
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } }))
    } catch (e: any) {
      setErr(e?.name === "NotAllowedError" ? "Camera permission was blocked. Allow it in your browser's address bar and try again." : e?.message || String(e))
    }
  }
  async function snap() {
    for (let t = +o.timer; t > 0; t--) {
      setCount(t)
      await new Promise((r) => setTimeout(r, 1000))
    }
    setCount(0)
    for (let i = 0; i < +o.burst; i++) {
      const vid = v.current!
      const c = canvasOf(vid.videoWidth, vid.videoHeight)
      const x = c.getContext("2d")!
      x.filter = o.filter
      if (o.mirror) x.translate(c.width, 0), x.scale(-1, 1)
      x.drawImage(vid, 0, 0, c.width, c.height)
      const blob = await toBlob(c, o.format, 0.92)
      const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
      setShots((s) => [{ blob, url: URL.createObjectURL(blob), name: `photo-${stamp}-${i + 1}.${o.format === "image/png" ? "png" : "jpg"}` }, ...s])
      setFlash(true)
      setTimeout(() => setFlash(false), 120)
      if (i < +o.burst - 1) await new Promise((r) => setTimeout(r, 400))
    }
  }
  return (
    <div className="space-y-4">
      <Panel title="Camera">
        {!stream ? (
          <Btn onClick={open} className="px-6 py-2.5">
            <Camera className="size-4" /> Turn on camera
          </Btn>
        ) : (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={v} autoPlay muted playsInline className={cn("max-h-[30rem] w-full", o.mirror && "-scale-x-100")} style={{ filter: o.filter }} />
            {count > 0 && <span className="absolute inset-0 flex items-center justify-center font-display text-8xl text-white drop-shadow-lg">{count}</span>}
            {flash && <span className="absolute inset-0 bg-white/80" />}
          </div>
        )}
        {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{err}</p>}
        {stream && (
          <div className="mt-4 space-y-4">
            <Options
              cols={3}
              vals={o}
              set={(k, val) => setO((p) => ({ ...p, [k]: val }))}
              opts={[
                { key: "timer", label: "Timer", type: "select", def: "0", choices: [["0", "Off"], ["3", "3 s"], ["5", "5 s"], ["10", "10 s"]] },
                { key: "burst", label: "Shots", type: "select", def: "1", choices: [["1", "1"], ["3", "Burst of 3"], ["5", "Burst of 5"]] },
                { key: "filter", label: "Filter", type: "select", def: "none", choices: FILTERS },
                { key: "format", label: "Format", type: "select", def: "image/jpeg", choices: [["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"]] },
                { key: "mirror", label: "Mirror", type: "bool", def: true },
              ]}
            />
            <Btn onClick={snap} disabled={count > 0} className="px-8 py-3">
              <Camera className="size-4" /> Take photo
            </Btn>
          </div>
        )}
      </Panel>
      {shots.length > 0 && (
        <Panel
          title={`Photos · ${shots.length}`}
          action={
            shots.length > 1 && (
              <Btn
                variant="ghost"
                onClick={async () => {
                  const JSZip = (await import("jszip")).default
                  const z = new JSZip()
                  shots.forEach((s) => z.file(s.name, s.blob))
                  save(await z.generateAsync({ type: "blob" }), "photos.zip")
                }}
              >
                Download all
              </Btn>
            )
          }
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {shots.map((s) => (
              <figure key={s.url} className="overflow-hidden rounded-xl border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url} alt={s.name} className="w-full" />
                <figcaption className="flex justify-end border-t bg-card p-1.5">
                  <DownloadBtn blob={s.blob} name={s.name} label={fmtBytes(s.blob.size)} />
                </figcaption>
              </figure>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}

/* ── specs ───────────────────────────────────────────────────────────────── */
const time = (key: string, label: string, def = 0, hint?: string): Opt => ({ key, label, type: "number", def, min: 0, step: 0.1, suffix: "s", hint })

const specs: SpecMap = {
  "tone-generator": { type: "custom", C: () => <SynthTool id="tone" /> },
  "noise-generator": { type: "custom", C: () => <SynthTool id="noise" /> },
  "binaural-beats": { type: "custom", C: () => <SynthTool id="binaural" /> },
  "frequency-sweep": { type: "custom", C: () => <SynthTool id="sweep" /> },
  metronome: { type: "custom", C: Metronome },
  "dtmf-generator": { type: "custom", C: Dtmf },
  "voice-recorder": { type: "custom", C: () => <Recorder mode="voice" /> },
  "webcam-recorder": { type: "custom", C: () => <Recorder mode="webcam" /> },
  "screen-recorder": { type: "custom", C: () => <Recorder mode="screen" />, note: "Screen recording needs a desktop browser (Chrome, Edge, Firefox or Safari 13+)." },
  "webcam-photo": { type: "custom", C: WebcamPhoto },

  /* audio editing */
  "audio-trimmer": audioOp(trim, { button: "Trim", suffix: "-trimmed", opts: [time("start", "Start"), time("end", "End", 0, "0 = to the end"), time("fin", "Fade in"), time("fout", "Fade out")] }),
  "audio-converter": {
    ...audioOp(async (b, o) => {
      if (o.rate === "same" && o.ch === "same") return keep(b)
      return keep(await resample(b, o.rate === "same" ? b.sampleRate : +o.rate, o.ch === "same" ? b.numberOfChannels : +o.ch))
    }, { button: "Convert", opts: [{ key: "rate", label: "Sample rate", type: "select", def: "same", choices: [["same", "Keep original"], ["48000", "48 kHz"], ["44100", "44.1 kHz"], ["32000", "32 kHz"], ["22050", "22 kHz"], ["16000", "16 kHz (speech)"], ["8000", "8 kHz (phone)"]] }, { key: "ch", label: "Channels", type: "select", def: "same", choices: [["same", "Keep"], ["1", "Mono"], ["2", "Stereo"]] }] }),
    note: "Reads MP3, M4A/AAC, OGG, Opus, FLAC, WAV and the audio in videos. Writes uncompressed WAV, which every editor and player opens.",
  },
  "extract-audio": { ...audioOp((b) => keep(b), { button: "Extract audio" }), accept: VIDEO + ",audio/*", note: "Pulls the soundtrack out of MP4, WebM or MOV and saves it as WAV." },
  "audio-speed": audioOp((b, o) => mapCh(b, (c) => (o.pitch ? respeed(c, +o.speed) : stretch(c, +o.speed))), { opts: [{ key: "speed", label: "Speed", type: "range", def: 1.25, min: 0.25, max: 4, step: 0.05, suffix: "×" }, { key: "pitch", label: "Let pitch change (tape style)", type: "bool", def: false }], suffix: "-speed" }),
  "audio-tempo": audioOp((b, o) => mapCh(b, (c) => stretch(c, +o.bpmTo / +o.bpmFrom)), { opts: [{ key: "bpmFrom", label: "Current BPM", type: "number", def: 120, min: 20, max: 400 }, { key: "bpmTo", label: "New BPM", type: "number", def: 128, min: 20, max: 400 }], note: "Changes tempo without changing pitch.", suffix: "-tempo" }),
  "audio-pitch": audioOp((b, o) => mapCh(b, (c) => pitchShift(c, +o.semis + +o.cents / 100)), { opts: [{ key: "semis", label: "Semitones", type: "range", def: 2, min: -12, max: 12 }, { key: "cents", label: "Fine tune", type: "range", def: 0, min: -100, max: 100, suffix: "¢" }], note: "Shifts the key without changing the length. Big shifts sound more robotic.", suffix: "-pitch" }),
  "audio-volume": audioOp((b, o) => {
    const out = gain(keep(b), Math.pow(10, +o.db / 20))
    if (o.limit) for (const c of out.channels) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * 1.1) / Math.tanh(1.1)
    return out
  }, { opts: [{ key: "db", label: "Gain", type: "range", def: 6, min: -30, max: 30, step: 0.5, suffix: "dB" }, { key: "limit", label: "Soft-limit to avoid clipping", type: "bool", def: true }], suffix: "-volume" }),
  "audio-fade": audioOp((b, o) => fade(keep(b), +o.fin, +o.fout, o.curve), { opts: [time("fin", "Fade in", 2), time("fout", "Fade out", 3), { key: "curve", label: "Curve", type: "select", def: "s", choices: [["linear", "Linear"], ["s", "Smooth (S-curve)"], ["exp", "Exponential"], ["log", "Logarithmic"]] }], suffix: "-faded" }),
  "normalize-audio": audioOp((b, o) => {
    const out = keep(b)
    const target = Math.pow(10, +o.target / 20)
    const g = o.mode === "peak" ? target / (peak(out.channels) || 1) : target / (rms(out.channels) || 1)
    gain(out, g)
    const p = peak(out.channels)
    const ceil = Math.pow(10, -0.3 / 20)
    if (p > ceil) for (const c of out.channels) for (let i = 0; i < c.length; i++) c[i] = Math.abs(c[i]) > ceil * 0.9 ? Math.sign(c[i]) * (ceil * 0.9 + (ceil * 0.1) * Math.tanh((Math.abs(c[i]) - ceil * 0.9) / (ceil * 0.1))) : c[i]
    return out
  }, { opts: [{ key: "mode", label: "Match", type: "select", def: "peak", choices: [["peak", "Peak level"], ["rms", "Average loudness (RMS)"]] }, { key: "target", label: "Target", type: "range", def: -1, min: -30, max: 0, step: 0.5, suffix: "dB" }], note: "Peak mode raises the loudest point to the target. RMS mode matches average loudness (try −16 dB for podcasts) and gently limits peaks.", suffix: "-normalized" }),
  "reverse-audio": audioOp((b) => mapCh(b, (c) => c.reverse()), { button: "Reverse", suffix: "-reversed" }),
  "stereo-to-mono": audioOp((b, o) => {
    const ch = chans(b)
    const L = ch[0]
    const R = ch[1] ?? ch[0]
    const m = o.mode === "left" ? L : o.mode === "right" ? R : o.mode === "diff" ? L.map((x, i) => (x - R[i]) / 2) : L.map((x, i) => (x + R[i]) / 2)
    return { channels: o.out === "2" ? [m, m.slice()] : [m], rate: b.sampleRate }
  }, { opts: [{ key: "mode", label: "Mix", type: "select", def: "mix", choices: [["mix", "Average both sides"], ["left", "Left only"], ["right", "Right only"], ["diff", "Side (L − R, karaoke-ish)"]] }, { key: "out", label: "Output", type: "select", def: "1", choices: [["1", "Mono file"], ["2", "Same sound both ears (stereo file)"]] }], suffix: "-mono" }),
  "remove-silence": audioOp(silenceCut, { opts: [{ key: "thresh", label: "Silence below", type: "range", def: -45, min: -80, max: -10, suffix: "dB" }, { key: "min", label: "Shortest gap to cut", type: "number", def: 500, min: 50, max: 10000, step: 50, suffix: "ms" }, { key: "pad", label: "Keep around speech", type: "number", def: 120, min: 0, max: 2000, step: 10, suffix: "ms" }, { key: "edges", label: "Only trim start & end", type: "bool", def: false }], suffix: "-tight" }),
  "audio-joiner": {
    type: "file",
    accept: AUDIO,
    multi: true,
    ordered: true,
    button: "Join",
    opts: [{ key: "gap", label: "Gap between", type: "number", def: 0, min: 0, max: 10, step: 0.1, suffix: "s" }, { key: "xfade", label: "Crossfade", type: "number", def: 0, min: 0, max: 10, step: 0.1, suffix: "s" }, bitsOpt],
    note: "Drag to set the order. Files are matched to the first file's sample rate.",
    run: async (files, o, progress) => {
      if (files.length < 2) throw new Error("Add at least two files.")
      const bufs: AudioBuffer[] = []
      for (const [i, f] of files.entries()) progress(i / files.length, `Decoding ${f.name}`), bufs.push(await decode(f))
      const rate = bufs[0].sampleRate
      const nch = Math.max(...bufs.map((b) => b.numberOfChannels))
      const parts = await Promise.all(bufs.map(async (b) => (b.sampleRate === rate && b.numberOfChannels === nch ? b : resample(b, rate, nch))))
      const xf = Math.floor(+o.xfade * rate)
      const gap = Math.floor(+o.gap * rate)
      const total = parts.reduce((s, b, i) => s + b.length + (i ? (xf ? -Math.min(xf, b.length, parts[i - 1].length) : gap) : 0), 0)
      const out = Array.from({ length: nch }, () => new Float32Array(total))
      let pos = 0
      parts.forEach((b, i) => {
        const ov = i && xf ? Math.min(xf, b.length, parts[i - 1].length) : 0
        if (i) pos += ov ? -ov : gap
        for (let c = 0; c < nch; c++) {
          const d = b.getChannelData(Math.min(c, b.numberOfChannels - 1))
          const dst = out[c]
          for (let k = 0; k < d.length; k++) {
            const fadeIn = k < ov ? k / ov : 1
            if (k < ov) dst[pos + k] = dst[pos + k] * (1 - fadeIn) + d[k] * fadeIn
            else dst[pos + k] = d[k]
          }
        }
        pos += b.length
      })
      const res = { channels: out, rate }
      return { stats: [{ label: "Files joined", value: files.length }, ...summary(res)], downloads: [{ blob: wav(res, +o.bits as 16), name: "joined.wav" }] }
    },
  },
  "audio-waveform": {
    type: "file",
    accept: AUDIO,
    live: true,
    opts: [
      { key: "style", label: "Style", type: "select", def: "bars", choices: [["bars", "Rounded bars"], ["wave", "Classic waveform"], ["line", "Line"]] },
      { key: "width", label: "Width", type: "number", def: 1600, min: 200, max: 6000, suffix: "px" },
      { key: "height", label: "Height", type: "number", def: 300, min: 40, max: 2000, suffix: "px" },
      { key: "bar", label: "Bar width", type: "range", def: 6, min: 2, max: 30, suffix: "px" },
      { key: "color", label: "Colour", type: "color", def: "#e85d3a" },
      { key: "color2", label: "Gradient to", type: "color", def: "#7c3aed" },
      { key: "bg", label: "Background", type: "color", def: "#111111" },
      { key: "transparent", label: "Transparent background", type: "bool", def: false },
    ],
    run: async ([f], o) => {
      const b = await decode(f)
      const c = drawWave(chans(b), o)
      const blob = await toBlob(c)
      return { stats: [{ label: "Length", value: fmtTime(b.duration) }], images: [{ url: URL.createObjectURL(blob), blob, name: `${base(f.name)}-waveform.png` }] }
    },
  },
  "audio-spectrogram": {
    type: "file",
    accept: AUDIO,
    button: "Draw spectrogram",
    opts: [
      { key: "size", label: "Detail (FFT)", type: "select", def: "2048", choices: [["512", "512 · sharp in time"], ["1024", "1024"], ["2048", "2048"], ["4096", "4096 · sharp in pitch"]] },
      { key: "scale", label: "Frequency axis", type: "select", def: "log", choices: [["log", "Logarithmic"], ["lin", "Linear"]] },
      { key: "map", label: "Colours", type: "select", def: "inferno", choices: ["inferno", "viridis", "ocean", "gray"] },
      { key: "range", label: "Dynamic range", type: "range", def: 90, min: 40, max: 140, suffix: "dB" },
      { key: "height", label: "Height", type: "number", def: 512, min: 128, max: 2048, suffix: "px" },
    ],
    run: async ([f], o, progress) => {
      const b = await decode(f)
      progress(0.3, "Analysing")
      await new Promise((r) => setTimeout(r, 20))
      const ch = chans(b)
      const mono = ch.length > 1 ? ch[0].map((x, i) => (x + ch[1][i]) / 2) : ch[0]
      const size = +o.size
      const hop = Math.max(64, Math.floor(mono.length / 2400))
      const frames = spectrogram(mono, size, hop)
      const W = frames.length
      const H = +o.height
      const c = canvasOf(W, H)
      const x = c.getContext("2d")!
      const img = x.createImageData(c.width, c.height)
      const nyq = b.sampleRate / 2
      const lo = Math.log(20)
      const hi = Math.log(nyq)
      const norm = 20 * Math.log10(size / 4)
      for (let px = 0; px < c.width; px++) {
        const fr = frames[Math.min(W - 1, px)]
        for (let py = 0; py < c.height; py++) {
          const t = 1 - py / c.height
          const hz = o.scale === "log" ? Math.exp(lo + (hi - lo) * t) : nyq * t
          const bin = Math.min(fr.length - 1, Math.round((hz / nyq) * fr.length))
          const v = (20 * Math.log10(fr[bin] + 1e-9) - norm + +o.range) / +o.range
          const [r, g, bl] = cmap(o.map, v)
          const k = (py * c.width + px) * 4
          img.data[k] = r
          img.data[k + 1] = g
          img.data[k + 2] = bl
          img.data[k + 3] = 255
        }
      }
      x.putImageData(img, 0, 0)
      x.font = "12px ui-monospace, monospace"
      x.fillStyle = "rgba(255,255,255,.75)"
      ;(o.scale === "log" ? [100, 1000, 5000, 10000] : [nyq / 4, nyq / 2, (3 * nyq) / 4]).forEach((hz) => {
        const t = o.scale === "log" ? (Math.log(hz) - lo) / (hi - lo) : hz / nyq
        const y = (1 - t) * c.height
        x.fillRect(0, y, 8, 1)
        x.fillText(hz >= 1000 ? `${+(hz / 1000).toFixed(1)}k` : `${Math.round(hz)}`, 10, y + 4)
      })
      const blob = await toBlob(c)
      return { stats: [{ label: "Length", value: fmtTime(b.duration) }, { label: "Top frequency", value: `${(nyq / 1000).toFixed(1)} kHz` }], images: [{ url: URL.createObjectURL(blob), blob, name: `${base(f.name)}-spectrogram.png` }] }
    },
  },
  "audio-inspector": {
    type: "file",
    accept: AUDIO,
    live: true,
    run: async ([f]) => {
      const b = await decode(f)
      const ch = chans(b)
      let clip = 0
      let dc = 0
      let silent = 0
      const win = Math.floor(b.sampleRate * 0.05)
      for (const c of ch) for (const x of c) (Math.abs(x) >= 0.999 && clip++), (dc += x)
      const mono = ch[0]
      for (let s = 0; s < mono.length; s += win) {
        let e = 0
        for (let i = s; i < Math.min(mono.length, s + win); i++) e += mono[i] * mono[i]
        if (Math.sqrt(e / win) < 0.003) silent++
      }
      const corr = ch.length > 1 ? ch[0].reduce((s, x, i) => s + x * ch[1][i], 0) / Math.sqrt(ch[0].reduce((s, x) => s + x * x, 0) * ch[1].reduce((s, x) => s + x * x, 0) || 1) : 1
      const p = peak(ch)
      const r = rms(ch)
      const wave2 = drawWave(ch, { width: 1200, height: 160, style: "wave", color: "#e85d3a", color2: "#e85d3a", bg: "#00000000", transparent: true, bar: 2 })
      const blob = await toBlob(wave2)
      return {
        stats: [
          { label: "Duration", value: fmtTime(b.duration), big: true },
          { label: "Sample rate", value: `${b.sampleRate.toLocaleString()} Hz` },
          { label: "Channels", value: ch.length === 1 ? "Mono" : ch.length === 2 ? (corr > 0.995 ? "Stereo (actually mono)" : "Stereo") : ch.length },
          { label: "Bitrate (file)", value: `${Math.round((f.size * 8) / b.duration / 1000)} kbps` },
          { label: "Peak", value: `${db(p).toFixed(1)} dBFS`, hint: p >= 0.999 ? "Hits the ceiling" : undefined },
          { label: "Loudness (RMS)", value: `${db(r).toFixed(1)} dBFS` },
          { label: "Crest factor", value: `${(db(p) - db(r)).toFixed(1)} dB`, hint: db(p) - db(r) < 8 ? "Heavily compressed" : "Healthy dynamics" },
          { label: "Clipped samples", value: clip.toLocaleString(), hint: clip > 10 ? "Some distortion likely" : "None to worry about" },
          { label: "Silence", value: `${Math.round((silent * win * 100) / mono.length)}%` },
          { label: "DC offset", value: (dc / (mono.length * ch.length)).toExponential(2) },
          { label: "File", value: `${fmtBytes(f.size)} · ${f.type || "unknown type"}` },
        ],
        images: [{ url: URL.createObjectURL(blob), name: "waveform.png", blob }],
      }
    },
  },

  /* video */
  "video-trim": videoOp((v, o) => ({ w: v.videoWidth, h: v.videoHeight, start: +o.start, end: +o.end }), { opts: [time("start", "Start"), time("end", "End", 0, "0 = to the end")], button: "Trim", suffix: "-trimmed" }),
  "video-compress": videoOp((v, o) => { const [w, h] = fitW(v, +o.width); return { w, h, fps: +o.fps, kbps: +o.kbps } }, {
    opts: [{ key: "width", label: "Max width", type: "select", def: "1280", choices: [["0", "Keep size"], ["1920", "1080p"], ["1280", "720p"], ["854", "480p"], ["640", "360p"]] }, { key: "fps", label: "Frame rate", type: "select", def: "30", choices: ["60", "30", "24", "15"] }],
    button: "Compress",
    suffix: "-small",
  }),
  "video-converter": videoOp((v) => ({ w: v.videoWidth, h: v.videoHeight }), { button: "Convert", note: `Re-encodes any video your browser can play into MP4 or WebM (whatever your browser can record). ${VNOTE}` }),
  "video-resize": videoOp((v, o) => {
    const W = +o.w || v.videoWidth
    const H = +o.h || Math.round((v.videoHeight * W) / v.videoWidth)
    return {
      w: W,
      h: H,
      draw: (x, vid, w, h) => {
        const r = o.fit === "stretch" ? null : o.fit === "cover" ? Math.max(w / vid.videoWidth, h / vid.videoHeight) : Math.min(w / vid.videoWidth, h / vid.videoHeight)
        x.fillStyle = o.bg
        x.fillRect(0, 0, w, h)
        if (!r) return x.drawImage(vid, 0, 0, w, h)
        const dw = vid.videoWidth * r
        const dh = vid.videoHeight * r
        x.drawImage(vid, (w - dw) / 2, (h - dh) / 2, dw, dh)
      },
    }
  }, { opts: [{ key: "w", label: "Width", type: "number", def: 1080, min: 0, max: 7680, suffix: "px" }, { key: "h", label: "Height", type: "number", def: 1920, min: 0, max: 7680, suffix: "px", hint: "0 = keep proportions" }, { key: "fit", label: "Fit", type: "select", def: "contain", choices: [["contain", "Fit inside (bars)"], ["cover", "Fill (crop)"], ["stretch", "Stretch"]] }, { key: "bg", label: "Bar colour", type: "color", def: "#000000" }], button: "Resize", suffix: "-resized" }),
  "mute-video": videoOp((v) => ({ w: v.videoWidth, h: v.videoHeight, audio: false }), { button: "Remove sound", suffix: "-muted" }),
  "video-crop": videoOp((v, o) => {
    const vw = v.videoWidth
    const vh = v.videoHeight
    let cw = vw
    let ch = vh
    if (o.aspect !== "free") {
      const [a, b] = o.aspect.split(":").map(Number)
      if (vw / vh > a / b) cw = (vh * a) / b
      else ch = (vw * b) / a
    } else {
      cw = vw * (1 - (+o.l + +o.r) / 100)
      ch = vh * (1 - (+o.t + +o.b) / 100)
    }
    const sx = o.aspect === "free" ? (vw * +o.l) / 100 : (vw - cw) * (+o.x / 100)
    const sy = o.aspect === "free" ? (vh * +o.t) / 100 : (vh - ch) * (+o.y / 100)
    if (cw < 4 || ch < 4) throw new Error("That crop leaves nothing.")
    return { w: cw, h: ch, draw: (x, vid, w, h) => x.drawImage(vid, sx, sy, cw, ch, 0, 0, w, h) }
  }, {
    opts: [
      { key: "aspect", label: "Shape", type: "select", def: "9:16", choices: [["9:16", "9:16 · Reels, Shorts, TikTok"], ["1:1", "1:1 · Square"], ["4:5", "4:5 · Instagram feed"], ["16:9", "16:9 · Widescreen"], ["4:3", "4:3"], ["free", "Custom margins"]] },
      { key: "x", label: "Horizontal position", type: "range", def: 50, min: 0, max: 100, suffix: "%" },
      { key: "y", label: "Vertical position", type: "range", def: 50, min: 0, max: 100, suffix: "%" },
      { key: "t", label: "Custom: top", type: "range", def: 0, min: 0, max: 45, suffix: "%" },
      { key: "b", label: "Custom: bottom", type: "range", def: 0, min: 0, max: 45, suffix: "%" },
      { key: "l", label: "Custom: left", type: "range", def: 0, min: 0, max: 45, suffix: "%" },
      { key: "r", label: "Custom: right", type: "range", def: 0, min: 0, max: 45, suffix: "%" },
    ],
    button: "Crop",
    suffix: "-cropped",
  }),
  "video-rotate": videoOp((v, o) => {
    const turn = +o.angle % 180 !== 0
    const W = turn ? v.videoHeight : v.videoWidth
    const H = turn ? v.videoWidth : v.videoHeight
    return {
      w: W,
      h: H,
      draw: (x, vid, w, h) => {
        x.save()
        x.translate(w / 2, h / 2)
        x.rotate((+o.angle * Math.PI) / 180)
        x.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1)
        x.drawImage(vid, -vid.videoWidth / 2, -vid.videoHeight / 2)
        x.restore()
      },
    }
  }, { opts: [{ key: "angle", label: "Rotate", type: "select", def: "90", choices: [["0", "None"], ["90", "90° clockwise"], ["180", "180°"], ["270", "90° anti-clockwise"]] }, { key: "flipH", label: "Flip horizontally", type: "bool", def: false }, { key: "flipV", label: "Flip vertically", type: "bool", def: false }], button: "Rotate", suffix: "-rotated" }),
  "video-speed": videoOp((v, o) => ({ w: v.videoWidth, h: v.videoHeight, rate: +o.speed, audio: !o.mute }), { opts: [{ key: "speed", label: "Speed", type: "select", def: "2", choices: [["0.25", "0.25× (slow motion)"], ["0.5", "0.5×"], ["0.75", "0.75×"], ["1.25", "1.25×"], ["1.5", "1.5×"], ["2", "2×"], ["3", "3×"], ["4", "4× (timelapse)"]] }, { key: "mute", label: "Drop the sound", type: "bool", def: false }], button: "Change speed", suffix: "-speed", note: "Slow motion takes longer to process than the clip's length; fast-forward is quicker. Keep this tab in front while it works." }),

  "video-to-gif": {
    type: "file",
    accept: VIDEO,
    button: "Make GIF",
    opts: [time("start", "Start"), { key: "dur", label: "Length", type: "number", def: 4, min: 0.2, max: 30, step: 0.1, suffix: "s" }, { key: "fps", label: "Frames per second", type: "select", def: "12", choices: ["5", "8", "10", "12", "15", "20", "25"] }, { key: "width", label: "Width", type: "number", def: 480, min: 64, max: 1280, suffix: "px" }, { key: "colors", label: "Colours", type: "select", def: "256", choices: ["32", "64", "128", "256"] }, { key: "dither", label: "Dither (smoother gradients)", type: "bool", def: true }, { key: "speed", label: "Playback speed", type: "select", def: "1", choices: [["0.5", "0.5×"], ["1", "1×"], ["2", "2×"]] }],
    note: "GIFs get big fast. Keep them short, narrow and around 10–15 fps.",
    run: async ([f], o, progress) => {
      const v = await openVideo(f)
      const [w, h] = fitW(v, +o.width)
      const start = clamp(+o.start, 0, v.duration)
      const end = Math.min(v.duration, start + +o.dur)
      const n = Math.max(1, Math.round((end - start) * +o.fps))
      const frames = []
      for (let i = 0; i < n; i++) {
        progress((i / n) * 0.6, `Grabbing frame ${i + 1} of ${n}`)
        const c = await grab(v, start + i / +o.fps, w, h)
        frames.push({ data: c.getContext("2d")!.getImageData(0, 0, c.width, c.height), delay: Math.round(100 / +o.fps / +o.speed) * 10 })
      }
      done(v)
      progress(0.65, "Encoding GIF")
      await new Promise((r) => setTimeout(r, 20))
      const blob = encodeGif(frames, { colors: +o.colors, dither: !!o.dither })
      return { stats: [{ label: "Frames", value: n }, { label: "Size", value: fmtBytes(blob.size), big: true }, { label: "Dimensions", value: `${frames[0].data.width}×${frames[0].data.height}` }], images: [{ url: URL.createObjectURL(blob), blob, name: `${base(f.name)}.gif` }] }
    },
  },
  "video-frames": {
    type: "file",
    accept: VIDEO,
    button: "Extract frames",
    opts: [{ key: "mode", label: "Take", type: "select", def: "every", choices: [["every", "One frame every N seconds"], ["count", "N frames spread evenly"], ["at", "At these times"]] }, { key: "n", label: "N", type: "number", def: 2, min: 0.1, max: 500, step: 0.1 }, { key: "at", label: "Times (seconds, comma separated)", type: "text", def: "0, 1.5, 10" }, { key: "format", label: "Format", type: "select", def: "image/jpeg", choices: [["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"]] }, { key: "width", label: "Width", type: "number", def: 0, min: 0, max: 7680, suffix: "px", hint: "0 = full size" }],
    run: async ([f], o, progress) => {
      const v = await openVideo(f)
      const times: number[] = o.mode === "at" ? String(o.at).split(/[,\s]+/).filter(Boolean).map(Number).filter((t) => t >= 0 && t <= v.duration) : o.mode === "count" ? Array.from({ length: Math.max(1, Math.floor(+o.n)) }, (_, i) => ((i + 0.5) * v.duration) / Math.max(1, Math.floor(+o.n))) : Array.from({ length: Math.floor(v.duration / Math.max(0.1, +o.n)) + 1 }, (_, i) => i * Math.max(0.1, +o.n))
      if (times.length > 600) throw new Error(`That's ${times.length} frames. Pick a bigger gap (600 max).`)
      const [w, h] = fitW(v, +o.width)
      const ext = o.format === "image/png" ? "png" : o.format === "image/webp" ? "webp" : "jpg"
      const images = []
      for (const [i, t] of times.entries()) {
        progress(i / times.length, `Frame ${i + 1} of ${times.length}`)
        const blob = await toBlob(await grab(v, t, w, h), o.format, 0.9)
        images.push({ url: URL.createObjectURL(blob), blob, name: `${base(f.name)}-${t.toFixed(2).replace(".", "_")}s.${ext}` })
      }
      done(v)
      return { stats: [{ label: "Frames", value: images.length, big: true }, { label: "Size", value: `${Math.round(w)}×${Math.round(h)}` }], images: images.slice(0, 40), downloads: images.map((i) => ({ blob: i.blob, name: i.name })), note: images.length > 40 ? "Showing the first 40. Use “Download all as ZIP” for every frame." : undefined }
    },
  },
  "video-thumbnails": {
    type: "file",
    accept: VIDEO,
    button: "Make contact sheet",
    opts: [{ key: "cols", label: "Columns", type: "number", def: 4, min: 1, max: 10 }, { key: "rows", label: "Rows", type: "number", def: 4, min: 1, max: 12 }, { key: "width", label: "Sheet width", type: "number", def: 1600, min: 400, max: 6000, suffix: "px" }, { key: "stamp", label: "Show timestamps", type: "bool", def: true }, { key: "header", label: "File info header", type: "bool", def: true }, { key: "bg", label: "Background", type: "color", def: "#111111" }],
    run: async ([f], o, progress) => {
      const v = await openVideo(f)
      const cols = +o.cols
      const rows = +o.rows
      const pad = 8
      const tw = (+o.width - pad * (cols + 1)) / cols
      const th = (tw * v.videoHeight) / v.videoWidth
      const head = o.header ? 56 : 0
      const c = canvasOf(+o.width, head + rows * th + pad * (rows + 1))
      const x = c.getContext("2d")!
      x.fillStyle = o.bg
      x.fillRect(0, 0, c.width, c.height)
      if (head) {
        x.fillStyle = "#fff"
        x.font = "600 18px system-ui, sans-serif"
        x.fillText(f.name, pad * 2, 26)
        x.font = "13px ui-monospace, monospace"
        x.fillStyle = "#aaa"
        x.fillText(`${v.videoWidth}×${v.videoHeight} · ${fmtTime(v.duration)} · ${fmtBytes(f.size)}`, pad * 2, 46)
      }
      const shots = []
      const n = cols * rows
      for (let i = 0; i < n; i++) {
        progress(i / n, `Frame ${i + 1} of ${n}`)
        const t = ((i + 0.5) * v.duration) / n
        const fr = await grab(v, t, v.videoWidth, v.videoHeight)
        const X = pad + (i % cols) * (tw + pad)
        const Y = head + pad + Math.floor(i / cols) * (th + pad)
        x.drawImage(fr, X, Y, tw, th)
        if (o.stamp) {
          x.font = "12px ui-monospace, monospace"
          const label = fmtTime(t)
          const lw = x.measureText(label).width + 10
          x.fillStyle = "rgba(0,0,0,.65)"
          x.fillRect(X + tw - lw - 4, Y + th - 22, lw, 18)
          x.fillStyle = "#fff"
          x.fillText(label, X + tw - lw + 1, Y + th - 9)
        }
        if (i < 6) shots.push(fr)
      }
      done(v)
      const blob = await toBlob(c, "image/jpeg", 0.9)
      return { images: [{ url: URL.createObjectURL(blob), blob, name: `${base(f.name)}-thumbnails.jpg` }] }
    },
  },
  "video-inspector": {
    type: "file",
    accept: VIDEO,
    live: true,
    run: async ([f], _o, progress) => {
      const v = await openVideo(f)
      progress(0.2, "Measuring frame rate")
      let fps: number | null = null
      if ("requestVideoFrameCallback" in v) {
        v.muted = true
        const times: number[] = []
        await new Promise<void>((res) => {
          const cb = (_: number, m: any) => {
            times.push(m.mediaTime)
            if (times.length < 30 && !v.ended) (v as any).requestVideoFrameCallback(cb)
            else res()
          }
          ;(v as any).requestVideoFrameCallback(cb)
          v.play().catch(() => res())
          setTimeout(res, 3000)
        })
        v.pause()
        const d = times.slice(1).map((t, i) => t - times[i]).filter((x) => x > 0).sort((a, b) => a - b)
        if (d.length > 4) fps = 1 / d[Math.floor(d.length / 2)]
      }
      progress(0.6, "Checking audio")
      let audio = "Unknown"
      if (f.size < 300e6) {
        try {
          const b = await decode(f)
          audio = `${b.numberOfChannels === 1 ? "Mono" : b.numberOfChannels === 2 ? "Stereo" : `${b.numberOfChannels} ch`} · ${(b.sampleRate / 1000).toFixed(1)} kHz · peak ${db(peak(chans(b))).toFixed(1)} dB`
        } catch {
          audio = "No audio track"
        }
      }
      const g = (a: number, b: number): number => (b ? g(b, a % b) : a)
      const k = g(v.videoWidth, v.videoHeight)
      const poster = await toBlob(await grab(v, Math.min(1, v.duration / 2), Math.min(v.videoWidth, 960), (Math.min(v.videoWidth, 960) * v.videoHeight) / v.videoWidth), "image/jpeg")
      done(v)
      const head = new Uint8Array(await f.slice(0, 64).arrayBuffer())
      const brand = String.fromCharCode(...head.subarray(8, 12))
      const container = head[4] === 0x66 && head[5] === 0x74 ? `MP4/QuickTime (${brand.trim()})` : head[0] === 0x1a && head[1] === 0x45 ? "Matroska/WebM" : f.type || "Unknown"
      return {
        stats: [
          { label: "Resolution", value: `${v.videoWidth}×${v.videoHeight}`, big: true },
          { label: "Aspect ratio", value: `${v.videoWidth / k}:${v.videoHeight / k} (${(v.videoWidth / v.videoHeight).toFixed(3)})` },
          { label: "Duration", value: fmtTime(v.duration) },
          { label: "Frame rate", value: fps ? `≈ ${fps > 29.5 && fps < 30.5 ? "30" : fps > 23.5 && fps < 24.5 ? "24" : fps > 59 && fps < 61 ? "60" : fps.toFixed(2)} fps` : "Not measurable here" },
          { label: "Average bitrate", value: `${((f.size * 8) / v.duration / 1e6).toFixed(2)} Mbps` },
          { label: "Container", value: container },
          { label: "Audio", value: audio },
          { label: "Orientation", value: v.videoWidth > v.videoHeight ? "Landscape" : v.videoWidth < v.videoHeight ? "Portrait" : "Square" },
          { label: "File", value: fmtBytes(f.size) },
        ],
        images: [{ url: URL.createObjectURL(poster), name: "frame.jpg", blob: poster }],
      }
    },
  },
}
export default specs
