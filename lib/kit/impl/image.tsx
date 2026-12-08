"use client"

import { useEffect, useRef, useState } from "react"
import { Btn, Dropzone, Panel, field, fmtBytes, save } from "@/components/kit/ui"
import { fileToCanvas, toBlob } from "@/components/kit/runner"
import { cn } from "@/lib/utils"
import type { CanvasSpec, FileSpec, ImageSpec, Opt, Result, SpecMap, Vals } from "../types"
import { parseColor, hex } from "../color"
import { decodeFrames, encodeGif, indexImage, packIco, quantize } from "../gif"
import { gpsOf, prettyExif, readExif, stripJpeg } from "../exif"
import { cvdImage } from "./design"
import { wrapLines } from "./social"

/* ── helpers ─────────────────────────────────────────────────────────────── */
type Fmt = "image/png" | "image/jpeg" | "image/webp"
const R = (key: string, label: string, def: number, min: number, max: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "range", def, min, max, ...extra }) as Opt
const N = (key: string, label: string, def: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "number", def, ...extra }) as Opt
const C = (key: string, label: string, def: string): Opt => ({ key, label, type: "color", def })
const B = (key: string, label: string, def: boolean): Opt => ({ key, label, type: "bool", def })
const S = (key: string, label: string, def: string, choices: (string | [string, string])[]): Opt => ({ key, label, type: "select", def, choices })
const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
const ctx2 = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!
function pix(src: HTMLCanvasElement, f: (d: Uint8ClampedArray, w: number, h: number) => void) {
  const ctx = ctx2(src)
  const img = ctx.getImageData(0, 0, src.width, src.height)
  f(img.data, src.width, src.height)
  ctx.putImageData(img, 0, 0)
  return src
}
function filterCanvas(src: HTMLCanvasElement, filter: string) {
  const c = canvas(src.width, src.height)
  const ctx = ctx2(c)
  ctx.filter = filter
  ctx.drawImage(src, 0, 0)
  return c
}
export function resize(src: HTMLCanvasElement | ImageBitmap, w: number, h: number, smooth = true) {
  // step down in halves for quality
  let cur: HTMLCanvasElement | ImageBitmap = src
  let cw = src.width
  let ch = src.height
  if (smooth)
    while (cw / 2 > w && ch / 2 > h) {
      const t = canvas(cw / 2, ch / 2)
      const x = ctx2(t)
      x.imageSmoothingQuality = "high"
      x.drawImage(cur, 0, 0, t.width, t.height)
      cur = t
      cw = t.width
      ch = t.height
    }
  const c = canvas(w, h)
  const x = ctx2(c)
  x.imageSmoothingEnabled = smooth
  x.imageSmoothingQuality = "high"
  x.drawImage(cur, 0, 0, c.width, c.height)
  return c
}
function convolve(src: HTMLCanvasElement, k: number[], div = 1, bias = 0, gray = false) {
  const w = src.width
  const h = src.height
  const ctx = ctx2(src)
  const s = ctx.getImageData(0, 0, w, h)
  const o = ctx.createImageData(w, h)
  const d = s.data
  const q = o.data
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let ky = -1; ky <= 1; ky++)
        for (let kx = -1; kx <= 1; kx++) {
          const xx = Math.min(w - 1, Math.max(0, x + kx))
          const yy = Math.min(h - 1, Math.max(0, y + ky))
          const p = (yy * w + xx) * 4
          const kv = k[(ky + 1) * 3 + kx + 1]
          r += d[p] * kv
          g += d[p + 1] * kv
          b += d[p + 2] * kv
        }
      const i = (y * w + x) * 4
      if (gray) {
        const v = (r * 0.299 + g * 0.587 + b * 0.114) / div + bias
        q[i] = q[i + 1] = q[i + 2] = v
      } else {
        q[i] = r / div + bias
        q[i + 1] = g / div + bias
        q[i + 2] = b / div + bias
      }
      q[i + 3] = d[i + 3]
    }
  ctx.putImageData(o, 0, 0)
  return src
}
function sobel(src: HTMLCanvasElement, invert: boolean, strength = 1) {
  const w = src.width
  const h = src.height
  const ctx = ctx2(src)
  const s = ctx.getImageData(0, 0, w, h).data
  const g = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) g[i] = s[i * 4] * 0.299 + s[i * 4 + 1] * 0.587 + s[i * 4 + 2] * 0.114
  const o = ctx.createImageData(w, h)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const at = (dx: number, dy: number) => g[(y + dy) * w + x + dx]
      const gx = -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1)
      const gy = -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1)
      let v = Math.min(255, Math.hypot(gx, gy) * strength)
      if (invert) v = 255 - v
      const i = (y * w + x) * 4
      o.data[i] = o.data[i + 1] = o.data[i + 2] = v
      o.data[i + 3] = 255
    }
  ctx.putImageData(o, 0, 0)
  return src
}
const lum = (d: Uint8ClampedArray, i: number) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114
const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) => {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/* ── format / output options ─────────────────────────────────────────────── */
const FMT = S("fmt", "Save as", "keep", [["keep", "Same as original"], ["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"]])
const Q = R("q", "Quality", 82, 10, 100, { suffix: "%" })
const fmtOf = (o: Vals, f: File): Fmt => (o.fmt && o.fmt !== "keep" ? o.fmt : ["image/png", "image/jpeg", "image/webp"].includes(f.type) ? (f.type as Fmt) : "image/png")
const out = (spec: Omit<ImageSpec, "type">, keepFmt = true): ImageSpec => ({
  type: "image",
  multi: true,
  ...spec,
  opts: [...(spec.opts ?? []), ...(keepFmt ? [FMT, Q] : [])],
  format: spec.format ?? ((o, f) => fmtOf(o, f)),
  quality: spec.quality ?? ((o) => (o.q ?? 90) / 100),
})
const fx = (run: ImageSpec["run"], opts: Opt[] = [], rename?: string): ImageSpec => out({ run, opts, rename: rename ? (n) => n.replace(/(\.[^.]+)?$/, `-${rename}$1`) : undefined })
const convert = (to: Fmt, from?: string): ImageSpec => ({
  type: "image",
  multi: true,
  opts: to === "image/png" ? [] : [Q, ...(to === "image/jpeg" ? [C("bg", "Fill transparent areas with", "#ffffff")] : [])],
  format: () => to,
  quality: (o) => (o.q ?? 90) / 100,
  note: from ? `Drop ${from} files. Converted in your browser.` : undefined,
  run: (src, o) => {
    if (to !== "image/jpeg") return src
    const c = canvas(src.width, src.height)
    const x = ctx2(c)
    x.fillStyle = o.bg
    x.fillRect(0, 0, c.width, c.height)
    x.drawImage(src, 0, 0)
    return c
  },
})

/* ── transforms ──────────────────────────────────────────────────────────── */
function fitSize(w: number, h: number, o: Vals): [number, number] {
  if (o.mode === "percent") return [(w * o.pct) / 100, (h * o.pct) / 100]
  if (o.mode === "width") return [o.w, (h * o.w) / w]
  if (o.mode === "height") return [(w * o.h) / h, o.h]
  if (o.mode === "max") {
    const s = Math.min(1, o.w / w, o.h / h)
    return [w * s, h * s]
  }
  return [o.w, o.h]
}
const RESIZE_OPTS: Opt[] = [S("mode", "Resize by", "max", [["max", "Fit inside W × H (never upscale)"], ["width", "Width (keep ratio)"], ["height", "Height (keep ratio)"], ["percent", "Percentage"], ["exact", "Exact W × H (stretch)"]]), N("w", "Width", 1600, { min: 1 }), N("h", "Height", 1600, { min: 1 }), R("pct", "Percentage", 50, 1, 400, { suffix: "%" })]
const resizeSpec = out({ opts: RESIZE_OPTS, run: (src, o) => { const [w, h] = fitSize(src.width, src.height, o); return resize(src, w, h) }, rename: (n, o) => n.replace(/(\.[^.]+)?$/, `-${o.mode === "percent" ? o.pct + "pct" : "resized"}$1`) })
const compressSpec = (max = true): ImageSpec => ({
  type: "image",
  multi: true,
  opts: [S("fmt", "Format", "image/webp", [["image/webp", "WebP (smallest)"], ["image/jpeg", "JPG"], ["keep", "Same as original"]]), R("q", "Quality", 72, 10, 100, { suffix: "%" }), ...(max ? [N("max", "Max width/height (0 = keep)", 2048, { min: 0 })] : [])],
  format: (o, f) => (o.fmt === "keep" ? (f.type === "image/png" ? "image/png" : fmtOf({}, f)) : o.fmt),
  quality: (o) => o.q / 100,
  run: (src, o) => {
    let c = src
    if (o.max && Math.max(src.width, src.height) > o.max) {
      const s = o.max / Math.max(src.width, src.height)
      c = resize(src, src.width * s, src.height * s)
    }
    if (o.fmt === "image/jpeg") {
      const j = canvas(c.width, c.height)
      const x = ctx2(j)
      x.fillStyle = "#fff"
      x.fillRect(0, 0, j.width, j.height)
      x.drawImage(c, 0, 0)
      return j
    }
    return c
  },
})
function crop(src: HTMLCanvasElement, o: Vals) {
  let w = src.width
  let h = src.height
  let x = 0
  let y = 0
  if (o.ratio === "custom") {
    x = (src.width * o.x) / 100
    y = (src.height * o.y) / 100
    w = (src.width * o.cw) / 100
    h = (src.height * o.ch) / 100
  } else if (o.ratio !== "free") {
    const [a, b] = o.ratio.split(":").map(Number)
    const r = a / b
    if (w / h > r) w = h * r
    else h = w / r
    x = ((src.width - w) * o.px) / 100
    y = ((src.height - h) * o.py) / 100
  }
  w = Math.max(1, Math.min(w, src.width - x))
  h = Math.max(1, Math.min(h, src.height - y))
  const c = canvas(w, h)
  ctx2(c).drawImage(src, x, y, w, h, 0, 0, w, h)
  return c
}
const CROP_OPTS: Opt[] = [S("ratio", "Aspect ratio", "1:1", ["1:1", "4:5", "4:3", "3:2", "16:9", "9:16", "21:9", "2:3", "3:4", ["custom", "Custom box (%)"]]), R("px", "Horizontal position", 50, 0, 100, { suffix: "%" }), R("py", "Vertical position", 50, 0, 100, { suffix: "%" }), R("x", "Custom: left", 10, 0, 99, { suffix: "%" }), R("y", "Custom: top", 10, 0, 99, { suffix: "%" }), R("cw", "Custom: width", 80, 1, 100, { suffix: "%" }), R("ch", "Custom: height", 80, 1, 100, { suffix: "%" })]
function rotate(src: HTMLCanvasElement, deg: number, bg = "transparent") {
  const r = (deg * Math.PI) / 180
  const W = Math.abs(src.width * Math.cos(r)) + Math.abs(src.height * Math.sin(r))
  const H = Math.abs(src.width * Math.sin(r)) + Math.abs(src.height * Math.cos(r))
  const c = canvas(W, H)
  const x = ctx2(c)
  if (bg !== "transparent") {
    x.fillStyle = bg
    x.fillRect(0, 0, c.width, c.height)
  }
  x.translate(c.width / 2, c.height / 2)
  x.rotate(r)
  x.drawImage(src, -src.width / 2, -src.height / 2)
  return c
}
function flip(src: HTMLCanvasElement, hz: boolean, vt: boolean) {
  const c = canvas(src.width, src.height)
  const x = ctx2(c)
  x.translate(hz ? c.width : 0, vt ? c.height : 0)
  x.scale(hz ? -1 : 1, vt ? -1 : 1)
  x.drawImage(src, 0, 0)
  return c
}
const ROT_OPTS: Opt[] = [S("deg", "Rotate", "90", [["90", "90° clockwise"], ["180", "180°"], ["270", "90° anticlockwise"], ["custom", "Custom angle"]]), R("angle", "Custom angle", 15, -180, 180, { suffix: "°" }), C("bg", "Fill corners (custom angle)", "#ffffff"), B("transparent", "Transparent corners (PNG/WebP)", false)]
const rotSpec = out({ opts: ROT_OPTS, run: (src, o) => rotate(src, o.deg === "custom" ? o.angle : +o.deg, o.deg === "custom" && !o.transparent ? o.bg : "transparent") })

/* ── pixel effects ───────────────────────────────────────────────────────── */
const grayscale = (src: HTMLCanvasElement, o: Vals) => pix(src, (d) => {
  for (let i = 0; i < d.length; i += 4) {
    const v = o.method === "avg" ? (d[i] + d[i + 1] + d[i + 2]) / 3 : o.method === "light" ? (Math.max(d[i], d[i + 1], d[i + 2]) + Math.min(d[i], d[i + 1], d[i + 2])) / 2 : lum(d, i)
    const k = o.amount / 100
    d[i] += (v - d[i]) * k
    d[i + 1] += (v - d[i + 1]) * k
    d[i + 2] += (v - d[i + 2]) * k
  }
})
const duotone = (src: HTMLCanvasElement, a: string, b: string, contrast = 1) => {
  const A = parseColor(a)!
  const Bc = parseColor(b)!
  return pix(src, (d) => {
    for (let i = 0; i < d.length; i += 4) {
      const t = Math.min(1, Math.max(0, ((lum(d, i) / 255 - 0.5) * contrast + 0.5)))
      d[i] = A[0] + (Bc[0] - A[0]) * t
      d[i + 1] = A[1] + (Bc[1] - A[1]) * t
      d[i + 2] = A[2] + (Bc[2] - A[2]) * t
    }
  })
}
function pixelate(src: HTMLCanvasElement, size: number) {
  const small = resize(src, Math.max(1, src.width / size), Math.max(1, src.height / size), true)
  return resize(small, src.width, src.height, false)
}
function halftone(src: HTMLCanvasElement, o: Vals) {
  const c = canvas(src.width, src.height)
  const x = ctx2(c)
  x.fillStyle = o.bg
  x.fillRect(0, 0, c.width, c.height)
  const d = ctx2(src).getImageData(0, 0, src.width, src.height).data
  const s = o.size
  x.fillStyle = o.ink
  const a = (o.angle * Math.PI) / 180
  const diag = Math.hypot(c.width, c.height)
  for (let gy = -diag; gy < diag; gy += s)
    for (let gx = -diag; gx < diag; gx += s) {
      const px = c.width / 2 + gx * Math.cos(a) - gy * Math.sin(a)
      const py = c.height / 2 + gx * Math.sin(a) + gy * Math.cos(a)
      if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue
      const i = (Math.floor(py) * c.width + Math.floor(px)) * 4
      const r = (s / 2) * Math.sqrt(1 - lum(d, i) / 255) * 1.3
      if (r < 0.3) continue
      x.fillStyle = o.color ? `rgb(${d[i]},${d[i + 1]},${d[i + 2]})` : o.ink
      x.beginPath()
      x.arc(px, py, r, 0, 7)
      x.fill()
    }
  return c
}
function sketch(src: HTMLCanvasElement, o: Vals) {
  // colour-dodge of grayscale with blurred inverse
  const g = grayscale(filterCanvas(src, "none"), { method: "lum", amount: 100 })
  const inv = filterCanvas(g, `invert(1) blur(${o.blur}px)`)
  const gd = ctx2(g).getImageData(0, 0, g.width, g.height)
  const id = ctx2(inv).getImageData(0, 0, g.width, g.height).data
  const d = gd.data
  for (let i = 0; i < d.length; i += 4) {
    const v = id[i] >= 255 ? 255 : Math.min(255, (d[i] * 255) / (255 - id[i]))
    const t = Math.pow(v / 255, o.dark)
    d[i] = d[i + 1] = d[i + 2] = t * 255
  }
  ctx2(g).putImageData(gd, 0, 0)
  return g
}
function vignette(src: HTMLCanvasElement, o: Vals) {
  const x = ctx2(src)
  const w = src.width
  const h = src.height
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * (o.size / 100) * 0.5, w / 2, h / 2, Math.hypot(w, h) / 2)
  g.addColorStop(0, "rgba(0,0,0,0)")
  g.addColorStop(1, `${o.color === "white" ? "rgba(255,255,255," : "rgba(0,0,0,"}${o.amount / 100})`)
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  return src
}
const grain = (src: HTMLCanvasElement, o: Vals) => pix(src, (d) => {
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * o.amount * 2
    if (o.mono) (d[i] += n), (d[i + 1] += n), (d[i + 2] += n)
    else (d[i] += n), (d[i + 1] += (Math.random() - 0.5) * o.amount * 2), (d[i + 2] += (Math.random() - 0.5) * o.amount * 2)
  }
})
function unsharp(src: HTMLCanvasElement, o: Vals) {
  const blur = filterCanvas(src, `blur(${o.radius}px)`)
  const b = ctx2(blur).getImageData(0, 0, src.width, src.height).data
  const k = o.amount / 100
  return pix(src, (d) => {
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] += (d[i + c] - b[i + c]) * k * 2
  })
}
const FILTERS: Record<string, string> = {
  none: "none", vivid: "saturate(1.45) contrast(1.08)", warm: "sepia(.25) saturate(1.25) hue-rotate(-8deg)", cool: "saturate(1.05) hue-rotate(12deg) brightness(1.03)", vintage: "sepia(.45) contrast(.9) brightness(1.05) saturate(.85)",
  fade: "contrast(.82) brightness(1.1) saturate(.8)", noir: "grayscale(1) contrast(1.35) brightness(.95)", dramatic: "contrast(1.4) saturate(1.15) brightness(.92)", dreamy: "brightness(1.1) saturate(1.2) blur(.6px) contrast(.9)",
  sunset: "sepia(.3) saturate(1.6) hue-rotate(-18deg) contrast(1.05)", matte: "contrast(.85) brightness(1.08) saturate(.9) sepia(.08)", lomo: "contrast(1.3) saturate(1.5) brightness(.95)", chrome: "contrast(1.15) saturate(1.3) brightness(1.04)", mono: "grayscale(1)",
}

/* ── frames & mockups ────────────────────────────────────────────────────── */
function chrome(src: HTMLCanvasElement, o: Vals, kind: "browser" | "mac" | "win") {
  const pad = o.pad
  const bar = kind === "win" ? 36 : kind === "browser" ? 52 : 34
  const W = src.width + pad * 2
  const H = src.height + bar + pad * 2
  const c = canvas(W, H)
  const x = ctx2(c)
  if (pad > 0) {
    const g = x.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, o.bg1)
    g.addColorStop(1, o.bg2)
    x.fillStyle = g
    x.fillRect(0, 0, W, H)
  }
  const r = kind === "win" ? 8 : 12
  x.save()
  x.shadowColor = "rgba(0,0,0,.3)"
  x.shadowBlur = pad ? 40 : 0
  x.shadowOffsetY = pad ? 14 : 0
  x.fillStyle = o.dark ? "#2b2b2e" : "#f2f2f2"
  roundRect(x, pad, pad, src.width, src.height + bar, r)
  x.fill()
  x.restore()
  x.save()
  roundRect(x, pad, pad, src.width, src.height + bar, r)
  x.clip()
  x.drawImage(src, pad, pad + bar)
  x.restore()
  const fg = o.dark ? "#d4d4d8" : "#52525b"
  if (kind === "win") {
    x.strokeStyle = fg
    x.lineWidth = 1.4
    const y = pad + bar / 2
    const R0 = pad + src.width
    x.beginPath()
    x.moveTo(R0 - 132, y)
    x.lineTo(R0 - 122, y)
    x.rect(R0 - 82, y - 5, 10, 10)
    x.moveTo(R0 - 32, y - 5)
    x.lineTo(R0 - 22, y + 5)
    x.moveTo(R0 - 22, y - 5)
    x.lineTo(R0 - 32, y + 5)
    x.stroke()
    x.fillStyle = fg
    x.font = "13px 'Segoe UI', system-ui, sans-serif"
    x.textBaseline = "middle"
    x.fillText(o.title, pad + 14, y)
  } else {
    ;["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
      x.fillStyle = col
      x.beginPath()
      x.arc(pad + 20 + i * 20, pad + (kind === "browser" ? 26 : 17), 6, 0, 7)
      x.fill()
    })
    if (kind === "browser") {
      const uw = Math.min(src.width - 180, 640)
      x.fillStyle = o.dark ? "#1c1c1e" : "#ffffff"
      roundRect(x, pad + (src.width - uw) / 2, pad + 12, uw, 28, 8)
      x.fill()
      x.fillStyle = fg
      x.font = "13px system-ui, sans-serif"
      x.textAlign = "center"
      x.textBaseline = "middle"
      x.fillText(`🔒 ${o.url}`, pad + src.width / 2, pad + 26)
    } else if (o.title) {
      x.fillStyle = fg
      x.font = "600 13px system-ui, sans-serif"
      x.textAlign = "center"
      x.textBaseline = "middle"
      x.fillText(o.title, pad + src.width / 2, pad + 17)
    }
  }
  return c
}
const CHROME_OPTS = (kind: string): Opt[] => [
  ...(kind === "browser" ? [{ key: "url", label: "Address", type: "text", def: "dhruvagrawat.com" } as Opt] : [{ key: "title", label: "Window title", type: "text", def: kind === "win" ? "Untitled - Notepad" : "Screenshot" } as Opt]),
  B("dark", "Dark mode", false), R("pad", "Background padding", 64, 0, 200), C("bg1", "Background 1", "#fb923c"), C("bg2", "Background 2", "#db2777"),
]
function device(src: HTMLCanvasElement, o: Vals, kind: "phone" | "laptop") {
  if (kind === "phone") {
    const sw = 1170
    const sh = Math.round(sw * (o.ratio === "19.5:9" ? 19.5 / 9 : 16 / 9))
    const b = 48
    const W = sw + b * 2 + o.pad * 2
    const H = sh + b * 2 + o.pad * 2
    const c = canvas(W, H)
    const x = ctx2(c)
    x.fillStyle = o.bg
    if (o.pad) x.fillRect(0, 0, W, H)
    x.save()
    x.shadowColor = "rgba(0,0,0,.35)"
    x.shadowBlur = o.pad ? 60 : 0
    x.shadowOffsetY = o.pad ? 20 : 0
    x.fillStyle = o.frame
    roundRect(x, o.pad, o.pad, sw + b * 2, sh + b * 2, 170)
    x.fill()
    x.restore()
    x.save()
    roundRect(x, o.pad + b, o.pad + b, sw, sh, 125)
    x.clip()
    const s = Math.max(sw / src.width, sh / src.height)
    x.drawImage(src, o.pad + b + (sw - src.width * s) / 2, o.pad + b, src.width * s, src.height * s)
    x.restore()
    x.fillStyle = "#000"
    roundRect(x, o.pad + b + sw / 2 - 180, o.pad + b + 34, 360, 104, 52)
    x.fill()
    return c
  }
  const sw = 1600
  const sh = 1000
  const bez = 36
  const baseH = 56
  const W = sw + bez * 2 + 280 + o.pad * 2
  const H = sh + bez * 2 + baseH + o.pad * 2
  const c = canvas(W, H)
  const x = ctx2(c)
  x.fillStyle = o.bg
  if (o.pad) x.fillRect(0, 0, W, H)
  const left = o.pad + 140
  x.fillStyle = "#18181b"
  roundRect(x, left, o.pad, sw + bez * 2, sh + bez * 2, [28, 28, 0, 0])
  x.fill()
  x.save()
  x.beginPath()
  x.rect(left + bez, o.pad + bez, sw, sh)
  x.clip()
  const s = Math.max(sw / src.width, sh / src.height)
  x.drawImage(src, left + bez + (sw - src.width * s) / 2, o.pad + bez, src.width * s, src.height * s)
  x.restore()
  const g = x.createLinearGradient(0, o.pad + sh + bez * 2, 0, H - o.pad)
  g.addColorStop(0, o.frame)
  g.addColorStop(1, "#71717a")
  x.fillStyle = g
  roundRect(x, o.pad, o.pad + sh + bez * 2, W - o.pad * 2, baseH, [0, 0, 28, 28])
  x.fill()
  x.fillStyle = "rgba(0,0,0,.25)"
  roundRect(x, W / 2 - 120, o.pad + sh + bez * 2, 240, 14, [0, 0, 10, 10])
  x.fill()
  return c
}

/* ── background removal (colour-based flood fill from the edges) ─────────── */
function removeBg(src: HTMLCanvasElement, tol: number, mode: "edges" | "white" | "color", key?: string, feather = 1) {
  const w = src.width
  const h = src.height
  return pix(src, (d) => {
    let target: number[]
    if (mode === "white") target = [255, 255, 255]
    else if (mode === "color") target = parseColor(key ?? "#00ff00") ?? [0, 255, 0]
    else {
      // average of the border pixels
      const acc = [0, 0, 0]
      let n = 0
      for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const i = (y * w + x) * 4; acc[0] += d[i]; acc[1] += d[i + 1]; acc[2] += d[i + 2]; n++ }
      for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { const i = (y * w + x) * 4; acc[0] += d[i]; acc[1] += d[i + 1]; acc[2] += d[i + 2]; n++ }
      target = acc.map((v) => v / n)
    }
    const dist = (i: number) => Math.sqrt((d[i] - target[0]) ** 2 + (d[i + 1] - target[1]) ** 2 + (d[i + 2] - target[2]) ** 2)
    const t = (tol / 100) * 441
    if (mode === "color") {
      // chroma key: everywhere, with soft edge and spill suppression
      for (let i = 0; i < d.length; i += 4) {
        const dd = dist(i)
        if (dd < t) d[i + 3] = 0
        else if (dd < t * (1 + feather * 0.5)) d[i + 3] = Math.min(d[i + 3], ((dd - t) / (t * feather * 0.5)) * 255)
        const [r, g, b] = [d[i], d[i + 1], d[i + 2]]
        if (target[1] > target[0] && target[1] > target[2] && g > Math.max(r, b)) d[i + 1] = Math.max(r, b)
        if (target[2] > target[0] && target[2] > target[1] && b > Math.max(r, g)) d[i + 2] = Math.max(r, g)
      }
      return
    }
    const seen = new Uint8Array(w * h)
    const stack: number[] = []
    for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x)
    for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1)
    while (stack.length) {
      const p = stack.pop()!
      if (seen[p]) continue
      seen[p] = 1
      const i = p * 4
      const dd = dist(i)
      if (dd > t) continue
      d[i + 3] = dd > t * 0.7 ? Math.round(((dd - t * 0.7) / (t * 0.3)) * 255 * 0.5) : 0
      const x = p % w
      if (x > 0) stack.push(p - 1)
      if (x < w - 1) stack.push(p + 1)
      if (p >= w) stack.push(p - w)
      if (p < w * (h - 1)) stack.push(p + w)
    }
  })
}

/* ── file-level tools ────────────────────────────────────────────────────── */
async function blobOf(c: HTMLCanvasElement, type: string = "image/png", q = 0.92) {
  return toBlob(c, type, q)
}
const urlOf = (b: Blob) => URL.createObjectURL(b)
const baseName = (n: string) => n.replace(/\.[^.]+$/, "")

async function palette(files: File[], o: Vals): Promise<Result> {
  const c = await fileToCanvas(files[0])
  const small = resize(c, Math.min(400, c.width), Math.min(400, c.width) * (c.height / c.width))
  const d = ctx2(small).getImageData(0, 0, small.width, small.height).data
  const pal = quantize(d, o.n)
  // order by how common each colour is
  const idx = indexImage(ctx2(small).getImageData(0, 0, small.width, small.height), pal)
  const counts = new Array(pal.length).fill(0)
  idx.forEach((k) => counts[k]++)
  const order = pal.map((p, i) => [p, counts[i]] as const).sort((a, b) => b[1] - a[1])
  const hexes = order.map(([p]) => hex(p))
  const total = idx.length
  const cssVars = `:root {\n${hexes.map((h, i) => `  --color-${i + 1}: ${h};`).join("\n")}\n}`
  return { swatches: hexes, table: { head: ["Colour", "RGB", "Share"], rows: order.map(([p, n]) => [hex(p).toUpperCase(), `rgb(${p.join(", ")})`, `${((n / total) * 100).toFixed(1)}%`]) }, text: cssVars, textLang: "css" }
}
async function ascii(files: File[], o: Vals): Promise<Result> {
  const c = await fileToCanvas(files[0])
  const cols = o.cols
  const rows = Math.round((cols * c.height) / c.width / 2)
  const s = resize(c, cols, rows)
  const d = ctx2(s).getImageData(0, 0, cols, rows).data
  const ramp = o.set === "blocks" ? " ░▒▓█" : o.set === "simple" ? " .:-=+*#%@" : " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"
  const r = o.invert ? ramp : [...ramp].reverse().join("")
  let txt = ""
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4
      txt += r[Math.min(r.length - 1, Math.floor((lum(d, i) / 256) * r.length))]
    }
    txt += "\n"
  }
  return { text: txt, note: "Best viewed in a monospace font. Light text on dark? Flip “Invert”." }
}
async function favicon(files: File[], o: Vals): Promise<Result> {
  const src = await fileToCanvas(files[0])
  const sq = squareOf(src, o.fit, o.bg, o.radius)
  const sizes = [16, 32, 48, 64, 128, 180, 192, 256, 512]
  const pngs: Record<number, Blob> = {}
  for (const s of sizes) pngs[s] = await blobOf(resize(sq, s, s))
  const ico = await packIco([16, 32, 48].map((s) => ({ size: s, blob: pngs[s] })))
  const files_ = [
    { blob: ico, name: "favicon.ico" },
    { blob: pngs[16], name: "favicon-16x16.png" },
    { blob: pngs[32], name: "favicon-32x32.png" },
    { blob: pngs[180], name: "apple-touch-icon.png" },
    { blob: pngs[192], name: "android-chrome-192x192.png" },
    { blob: pngs[512], name: "android-chrome-512x512.png" },
    { blob: new Blob([JSON.stringify({ name: o.name, short_name: o.name, icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" }, { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" }], theme_color: o.bg, background_color: o.bg, display: "standalone" }, null, 2)], { type: "application/json" }), name: "site.webmanifest" },
  ]
  const html = `<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">\n<meta name="theme-color" content="${o.bg}">`
  return { images: [180, 32, 16].map((s) => ({ url: urlOf(pngs[s]), name: `${s}×${s}`, blob: pngs[s] })), downloads: files_, text: html, textLang: "html", note: "Put the files in your site's root folder and paste the tags into <head>." }
}
function squareOf(src: HTMLCanvasElement, fit: string, bg: string, radius = 0) {
  const S = Math.max(src.width, src.height, 512)
  const c = canvas(S, S)
  const x = ctx2(c)
  if (radius) {
    roundRect(x, 0, 0, S, S, (S * radius) / 100)
    x.clip()
  }
  if (bg !== "transparent" && fit !== "cover") {
    x.fillStyle = bg
    x.fillRect(0, 0, S, S)
  }
  const k = fit === "cover" ? Math.max(S / src.width, S / src.height) : Math.min(S / src.width, S / src.height) * (fit === "pad" ? 0.8 : 1)
  x.imageSmoothingQuality = "high"
  x.drawImage(src, (S - src.width * k) / 2, (S - src.height * k) / 2, src.width * k, src.height * k)
  return c
}
async function appIcons(files: File[], o: Vals): Promise<Result> {
  const src = await fileToCanvas(files[0])
  const sq = squareOf(src, o.fit, o.bg)
  const set: [string, number][] = [
    ...(o.ios ? ([["ios/AppIcon-1024.png", 1024], ["ios/AppIcon-180.png", 180], ["ios/AppIcon-167.png", 167], ["ios/AppIcon-152.png", 152], ["ios/AppIcon-120.png", 120], ["ios/AppIcon-87.png", 87], ["ios/AppIcon-80.png", 80], ["ios/AppIcon-76.png", 76], ["ios/AppIcon-60.png", 60], ["ios/AppIcon-58.png", 58], ["ios/AppIcon-40.png", 40], ["ios/AppIcon-29.png", 29], ["ios/AppIcon-20.png", 20]] as [string, number][]) : []),
    ...(o.android ? ([["android/mipmap-xxxhdpi/ic_launcher.png", 192], ["android/mipmap-xxhdpi/ic_launcher.png", 144], ["android/mipmap-xhdpi/ic_launcher.png", 96], ["android/mipmap-hdpi/ic_launcher.png", 72], ["android/mipmap-mdpi/ic_launcher.png", 48], ["android/playstore-icon.png", 512]] as [string, number][]) : []),
    ...(o.web ? ([["web/icon-512.png", 512], ["web/icon-192.png", 192], ["web/apple-touch-icon.png", 180], ["web/favicon-32.png", 32]] as [string, number][]) : []),
  ]
  const downloads = []
  for (const [name, s] of set) downloads.push({ name, blob: await blobOf(resize(sq, s, s)) })
  return { images: downloads.filter((d) => /1024|512|192/.test(d.name)).slice(0, 3).map((d) => ({ url: urlOf(d.blob), name: d.name, blob: d.blob })), downloads, stats: [{ label: "Icons", value: downloads.length }] }
}
async function combine(files: File[], o: Vals, dir?: "v" | "h"): Promise<Result> {
  if (!files.length) return {}
  const imgs = await Promise.all(files.map(fileToCanvas))
  const layout = dir ?? o.dir
  const gap = o.gap ?? 0
  let W = 0
  let H = 0
  const pos: [number, number, number, number][] = []
  if (layout === "v") {
    const w = o.match ? Math.max(...imgs.map((i) => i.width)) : 0
    imgs.forEach((im) => {
      const k = o.match ? w / im.width : 1
      pos.push([0, H, im.width * k, im.height * k])
      H += im.height * k + gap
      W = Math.max(W, im.width * k)
    })
    H -= gap
  } else if (layout === "h") {
    const h = o.match ? Math.max(...imgs.map((i) => i.height)) : 0
    imgs.forEach((im) => {
      const k = o.match ? h / im.height : 1
      pos.push([W, 0, im.width * k, im.height * k])
      W += im.width * k + gap
      H = Math.max(H, im.height * k)
    })
    W -= gap
  } else {
    const cols = o.cols || Math.ceil(Math.sqrt(imgs.length))
    const cw = Math.max(...imgs.map((i) => i.width))
    const ch = Math.max(...imgs.map((i) => i.height))
    imgs.forEach((im, k) => {
      const s = Math.min(cw / im.width, ch / im.height)
      pos.push([(k % cols) * (cw + gap) + (cw - im.width * s) / 2, Math.floor(k / cols) * (ch + gap) + (ch - im.height * s) / 2, im.width * s, im.height * s])
    })
    W = cols * (cw + gap) - gap
    H = Math.ceil(imgs.length / cols) * (ch + gap) - gap
  }
  const scale = Math.min(1, 16000 / Math.max(W, H))
  const c = canvas(W * scale, H * scale)
  const x = ctx2(c)
  x.fillStyle = o.bg ?? "#ffffff"
  x.fillRect(0, 0, c.width, c.height)
  imgs.forEach((im, i) => x.drawImage(im, pos[i][0] * scale, pos[i][1] * scale, pos[i][2] * scale, pos[i][3] * scale))
  const blob = await blobOf(c, o.fmt ?? "image/png", 0.9)
  const name = `combined.${(o.fmt ?? "image/png").split("/")[1].replace("jpeg", "jpg")}`
  return { images: [{ url: urlOf(blob), name, blob }], stats: [{ label: "Size", value: `${c.width} × ${c.height}` }, { label: "File", value: fmtBytes(blob.size) }] }
}
async function contactSheet(files: File[], o: Vals): Promise<Result> {
  if (!files.length) return {}
  const imgs = await Promise.all(files.map(fileToCanvas))
  const cols = o.cols
  const cell = o.cell
  const label = o.labels ? 28 : 0
  const gap = 16
  const head = o.title ? 70 : 0
  const rows = Math.ceil(imgs.length / cols)
  const c = canvas(cols * (cell + gap) + gap, head + rows * (cell + label + gap) + gap)
  const x = ctx2(c)
  x.fillStyle = o.bg
  x.fillRect(0, 0, c.width, c.height)
  const fg = parseColor(o.bg) && (parseColor(o.bg)![0] + parseColor(o.bg)![1] + parseColor(o.bg)![2]) / 3 < 128 ? "#e5e5e5" : "#333"
  if (o.title) {
    x.fillStyle = fg
    x.font = "600 30px Georgia, serif"
    x.fillText(o.title, gap, 46)
  }
  imgs.forEach((im, k) => {
    const cx = gap + (k % cols) * (cell + gap)
    const cy = head + gap + Math.floor(k / cols) * (cell + label + gap)
    const s = Math.min(cell / im.width, cell / im.height)
    x.drawImage(im, cx + (cell - im.width * s) / 2, cy + (cell - im.height * s) / 2, im.width * s, im.height * s)
    if (o.labels) {
      x.fillStyle = fg
      x.font = "13px ui-sans-serif, system-ui"
      let t = files[k].name
      while (x.measureText(t).width > cell && t.length > 4) t = t.slice(0, -4) + "…"
      x.fillText(t, cx, cy + cell + 18)
    }
  })
  const blob = await blobOf(c, "image/jpeg", 0.9)
  return { images: [{ url: urlOf(blob), name: "contact-sheet.jpg", blob }], stats: [{ label: "Images", value: imgs.length }, { label: "Size", value: `${c.width} × ${c.height}` }] }
}
async function split(files: File[], o: Vals): Promise<Result> {
  const src = await fileToCanvas(files[0])
  const cw = src.width / o.cols
  const ch = src.height / o.rows
  const images = []
  for (let r = 0; r < o.rows; r++)
    for (let c = 0; c < o.cols; c++) {
      const t = canvas(cw, ch)
      ctx2(t).drawImage(src, c * cw, r * ch, cw, ch, 0, 0, t.width, t.height)
      const blob = await blobOf(t, files[0].type === "image/jpeg" ? "image/jpeg" : "image/png")
      images.push({ url: urlOf(blob), name: `${baseName(files[0].name)}-${r + 1}-${c + 1}.${files[0].type === "image/jpeg" ? "jpg" : "png"}`, blob })
    }
  return { images, downloads: images.map((i) => ({ blob: i.blob, name: i.name })), note: o.rows === 1 && o.cols === 3 ? "Tip: post these in reverse order for an Instagram panorama." : undefined }
}
async function info(files: File[]): Promise<Result> {
  const rows: (string | number)[][] = []
  for (const f of files) {
    const bmp = await createImageBitmap(f).catch(() => null)
    const g = bmp ? gcd(bmp.width, bmp.height) : 1
    rows.push([f.name, bmp ? `${bmp.width} × ${bmp.height}` : "–", bmp ? `${bmp.width / g}:${bmp.height / g}` : "–", bmp ? ((bmp.width * bmp.height) / 1e6).toFixed(2) : "–", f.type || "?", fmtBytes(f.size)])
  }
  return { table: { head: ["File", "Pixels", "Ratio", "MP", "Type", "Size"], rows } }
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
async function metadata(files: File[]): Promise<Result> {
  const f = files[0]
  const buf = await f.arrayBuffer()
  const bmp = await createImageBitmap(f).catch(() => null)
  const ex = readExif(buf)
  const gps = ex ? gpsOf(ex) : null
  return {
    stats: [{ label: "Dimensions", value: bmp ? `${bmp.width} × ${bmp.height}` : "–" }, { label: "Type", value: f.type || "unknown" }, { label: "Size", value: fmtBytes(f.size) }, { label: "Modified", value: new Date(f.lastModified).toLocaleString() }, { label: "EXIF fields", value: ex ? Object.keys(ex).length : 0 }, ...(gps ? [{ label: "⚠ GPS location", value: `${gps[0].toFixed(5)}, ${gps[1].toFixed(5)}` }] : [])],
    table: ex ? { head: ["Field", "Value"], rows: prettyExif(ex) } : undefined,
    note: ex ? undefined : "No EXIF metadata found in this file.",
  }
}
async function strip(files: File[], o: Vals): Promise<Result> {
  const images = []
  const rows: (string | number)[][] = []
  for (const f of files) {
    const buf = await f.arrayBuffer()
    const had = readExif(buf)
    let blob: Blob
    const lossless = f.type === "image/jpeg" ? stripJpeg(buf) : null
    if (lossless && !o.reencode) blob = new Blob([lossless as BlobPart], { type: "image/jpeg" })
    else blob = await blobOf(await fileToCanvas(f), ["image/png", "image/jpeg", "image/webp"].includes(f.type) ? f.type : "image/png", 0.95)
    images.push({ url: urlOf(blob), name: f.name.replace(/(\.[^.]+)$/, "-clean$1"), blob })
    rows.push([f.name, had ? `${Object.keys(had).length} fields${gpsOf(had) ? " incl. GPS" : ""}` : "none found", fmtBytes(f.size), fmtBytes(blob.size)])
  }
  return { images, downloads: images.map((i) => ({ blob: i.blob, name: i.name })), table: { head: ["File", "Metadata removed", "Before", "After"], rows }, note: "JPEGs are cleaned without re-compressing, so quality is untouched. Other formats are re-saved, which drops all metadata." }
}
async function toB64(files: File[], o: Vals): Promise<Result> {
  const f = files[0]
  const url = await new Promise<string>((r) => {
    const fr = new FileReader()
    fr.onload = () => r(String(fr.result))
    fr.readAsDataURL(f)
  })
  const b64 = url.split(",")[1]
  const t = o.out === "uri" ? url : o.out === "raw" ? b64 : o.out === "img" ? `<img src="${url}" alt="">` : o.out === "css" ? `background-image: url("${url}");` : `![image](${url})`
  return { text: t, stats: [{ label: "Original", value: fmtBytes(f.size) }, { label: "Base64", value: fmtBytes(t.length) }, { label: "Overhead", value: `+${Math.round((t.length / f.size - 1) * 100)}%` }], note: t.length > 100000 ? "That's a large string. Data URIs work best for small images (under ~10 KB)." : undefined }
}
async function gifMaker(files: File[], o: Vals): Promise<Result> {
  if (!files.length) return {}
  const imgs = await Promise.all(files.map(fileToCanvas))
  const w = Math.min(o.width, Math.max(...imgs.map((i) => i.width)))
  const h = Math.round((w * imgs[0].height) / imgs[0].width)
  const frames = imgs.map((im) => {
    const c = canvas(w, h)
    const x = ctx2(c)
    x.fillStyle = o.bg
    x.fillRect(0, 0, w, h)
    const s = Math.min(w / im.width, h / im.height)
    x.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s)
    return { data: x.getImageData(0, 0, w, h), delay: o.delay }
  })
  if (o.boomerang && frames.length > 2) frames.push(...frames.slice(1, -1).reverse())
  const blob = encodeGif(frames, { loop: o.loop ? 0 : 1, colors: o.colors, dither: o.dither })
  return { images: [{ url: urlOf(blob), name: "animation.gif", blob }], stats: [{ label: "Frames", value: frames.length }, { label: "Size", value: `${w} × ${h}` }, { label: "File", value: fmtBytes(blob.size) }] }
}
async function gifFrames(files: File[]): Promise<Result> {
  const frames = await decodeFrames(files[0])
  const images = []
  for (let i = 0; i < frames.length; i++) {
    const blob = await blobOf(frames[i].canvas)
    images.push({ url: urlOf(blob), name: `${baseName(files[0].name)}-frame-${String(i + 1).padStart(3, "0")}.png`, blob })
  }
  return { images, downloads: images.map((i) => ({ blob: i.blob, name: i.name })), stats: [{ label: "Frames", value: frames.length }, { label: "Duration", value: `${(frames.reduce((a, f) => a + f.delay, 0) / 1000).toFixed(2)} s` }] }
}
async function toIco(files: File[], o: Vals): Promise<Result> {
  const src = await fileToCanvas(files[0])
  const sq = squareOf(src, "contain", "transparent")
  const sizes = (o.sizes as string).split(",").map(Number)
  const pngs = await Promise.all(sizes.map(async (s) => ({ size: s, blob: await blobOf(resize(sq, s, s)) })))
  const ico = await packIco(pngs)
  return { images: [{ url: urlOf(pngs[pngs.length - 1].blob), name: `${baseName(files[0].name)}.ico`, blob: ico }], downloads: [{ blob: ico, name: `${baseName(files[0].name)}.ico` }], stats: [{ label: "Sizes inside", value: sizes.map((s) => `${s}px`).join(", ") }, { label: "File", value: fmtBytes(ico.size) }] }
}

/* ── interactive tools ───────────────────────────────────────────────────── */
function Redact() {
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null)
  const [name, setName] = useState("image.png")
  const [boxes, setBoxes] = useState<[number, number, number, number][]>([])
  const [mode, setMode] = useState<"black" | "blur" | "pixel">("black")
  const [drag, setDrag] = useState<[number, number, number, number] | null>(null)
  const view = useRef<HTMLCanvasElement>(null)
  const render = (target: HTMLCanvasElement, list: [number, number, number, number][]) => {
    if (!src) return
    target.width = src.width
    target.height = src.height
    const x = ctx2(target)
    x.drawImage(src, 0, 0)
    for (const [bx, by, bw, bh] of list) {
      const [X, Y, W, H] = [Math.min(bx, bx + bw), Math.min(by, by + bh), Math.abs(bw), Math.abs(bh)]
      if (W < 2 || H < 2) continue
      if (mode === "black") {
        x.fillStyle = "#000"
        x.fillRect(X, Y, W, H)
      } else {
        const part = canvas(W, H)
        ctx2(part).drawImage(src, X, Y, W, H, 0, 0, W, H)
        // blur is not reversible enough with small radii, so pixelate first, then blur
        const p = pixelate(part, Math.max(8, Math.min(W, H) / 6))
        x.save()
        if (mode === "blur") x.filter = `blur(${Math.max(6, Math.min(W, H) / 8)}px)`
        x.beginPath()
        x.rect(X, Y, W, H)
        x.clip()
        x.drawImage(p, X, Y)
        x.restore()
      }
    }
  }
  useEffect(() => {
    if (view.current) render(view.current, drag ? [...boxes, drag] : boxes)
  })
  const pt = (e: React.PointerEvent) => {
    const r = view.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * src!.width, ((e.clientY - r.top) / r.height) * src!.height]
  }
  return (
    <div className="space-y-4">
      {!src ? (
        <Dropzone accept="image/*" label="Choose a screenshot or photo to redact" onFiles={async (f) => { setSrc(await fileToCanvas(f[0])); setName(f[0].name) }} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {(["black", "pixel", "blur"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-full border px-3 py-1.5 text-sm", mode === m ? "bg-foreground text-background" : "bg-background")}>
                {m === "black" ? "Black box" : m === "pixel" ? "Pixelate" : "Blur"}
              </button>
            ))}
            <Btn variant="ghost" onClick={() => setBoxes(boxes.slice(0, -1))} disabled={!boxes.length}>Undo</Btn>
            <Btn variant="ghost" onClick={() => setBoxes([])} disabled={!boxes.length}>Clear</Btn>
            <Btn variant="ghost" onClick={() => setSrc(null)}>New image</Btn>
            <Btn className="ml-auto" onClick={async () => { const c = canvas(1, 1); render(c, boxes); save(await blobOf(c, "image/png"), name.replace(/(\.[^.]+)?$/, "-redacted.png")) }}>Download PNG</Btn>
          </div>
          <p className="text-sm text-muted-foreground">Drag over anything you want hidden: names, emails, card numbers, faces. Black boxes are the only fully safe option for text.</p>
          <canvas
            ref={view}
            className="w-full cursor-crosshair touch-none rounded-xl border"
            onPointerDown={(e) => { const [x, y] = pt(e); setDrag([x, y, 0, 0]); (e.target as Element).setPointerCapture(e.pointerId) }}
            onPointerMove={(e) => { if (!drag) return; const [x, y] = pt(e); setDrag([drag[0], drag[1], x - drag[0], y - drag[1]]) }}
            onPointerUp={() => { if (drag) setBoxes([...boxes, drag]); setDrag(null) }}
          />
        </>
      )}
    </div>
  )
}

function Compare() {
  const [a, setA] = useState<HTMLCanvasElement | null>(null)
  const [b, setB] = useState<HTMLCanvasElement | null>(null)
  const [pos, setPos] = useState(50)
  const [mode, setMode] = useState<"slider" | "diff" | "side">("slider")
  const [diffUrl, setDiffUrl] = useState("")
  const [stat, setStat] = useState("")
  const urlA = a?.toDataURL()
  const urlB = b ? resize(b, a?.width ?? b.width, a?.height ?? b.height).toDataURL() : undefined
  useEffect(() => {
    if (!a || !b) return
    const bb = resize(b, a.width, a.height)
    const da = ctx2(a).getImageData(0, 0, a.width, a.height).data
    const db = ctx2(bb).getImageData(0, 0, a.width, a.height).data
    const c = canvas(a.width, a.height)
    const img = ctx2(c).createImageData(a.width, a.height)
    let changed = 0
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])
      const g = lum(da, i) * 0.3
      if (d > 30) {
        changed++
        img.data[i] = 255
        img.data[i + 1] = 40
        img.data[i + 2] = 90
      } else img.data[i] = img.data[i + 1] = img.data[i + 2] = 180 + g * 0.25
      img.data[i + 3] = 255
    }
    ctx2(c).putImageData(img, 0, 0)
    setDiffUrl(c.toDataURL())
    setStat(`${((changed / (da.length / 4)) * 100).toFixed(2)}% of pixels differ${b.width !== a.width || b.height !== a.height ? ` (second image scaled from ${b.width}×${b.height})` : ""}`)
  }, [a, b])
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Dropzone accept="image/*" compact label={a ? "Replace image A (before)" : "Image A (before)"} onFiles={async (f) => setA(await fileToCanvas(f[0]))} />
        <Dropzone accept="image/*" compact label={b ? "Replace image B (after)" : "Image B (after)"} onFiles={async (f) => setB(await fileToCanvas(f[0]))} />
      </div>
      {a && b && (
        <Panel title="Compare" action={<div className="flex gap-1">{(["slider", "side", "diff"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-full border px-2.5 py-0.5 text-xs", mode === m && "bg-foreground text-background")}>{m === "slider" ? "Slider" : m === "side" ? "Side by side" : "Differences"}</button>)}</div>}>
          {mode === "slider" && (
            <div className="relative select-none overflow-hidden rounded-xl border">
              <img src={urlB} alt="B" className="block w-full" />
              <img src={urlA} alt="A" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
              <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
              <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(+e.target.value)} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" aria-label="Slider" />
              <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 text-xs text-white">A</span>
              <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 text-xs text-white">B</span>
            </div>
          )}
          {mode === "side" && <div className="grid grid-cols-2 gap-2"><img src={urlA} alt="A" className="w-full rounded-lg border" /><img src={urlB} alt="B" className="w-full rounded-lg border" /></div>}
          {mode === "diff" && diffUrl && <img src={diffUrl} alt="Differences" className="w-full rounded-xl border" />}
          <p className="mt-2 text-sm text-muted-foreground">{stat}</p>
        </Panel>
      )}
    </div>
  )
}

function Viewer() {
  const [src, setSrc] = useState<{ url: string; c: HTMLCanvasElement; f: File } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [hover, setHover] = useState<{ x: number; y: number; c: string } | null>(null)
  const [bg, setBg] = useState("checker")
  return (
    <div className="space-y-3">
      <Dropzone accept="image/*" compact label={src ? "Open another image" : "Open an image"} onFiles={async (f) => setSrc({ url: URL.createObjectURL(f[0]), c: await fileToCanvas(f[0]), f: f[0] })} />
      {src && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium">{src.f.name}</span>
            <span className="text-muted-foreground">{src.c.width} × {src.c.height} · {fmtBytes(src.f.size)}</span>
            <label className="flex items-center gap-2">Zoom <input type="range" min={0.1} max={8} step={0.1} value={zoom} onChange={(e) => setZoom(+e.target.value)} /> {Math.round(zoom * 100)}%</label>
            <button type="button" className="underline" onClick={() => setZoom(1)}>100%</button>
            <select className={cn(field, "w-auto py-1")} value={bg} onChange={(e) => setBg(e.target.value)}><option value="checker">Checker</option><option value="white">White</option><option value="black">Black</option></select>
            {hover && <span className="flex items-center gap-1.5 font-mono text-xs"><span className="inline-block size-4 rounded border" style={{ background: hover.c }} />{hover.c} at {hover.x},{hover.y}</span>}
          </div>
          <div className={cn("max-h-[75vh] overflow-auto rounded-xl border", bg === "checker" ? "bg-[repeating-conic-gradient(#8882_0_25%,transparent_0_50%)] bg-[length:20px_20px]" : bg === "white" ? "bg-white" : "bg-black")}>
            <img
              src={src.url}
              alt=""
              style={{ width: src.c.width * zoom, maxWidth: "none", imageRendering: zoom > 2 ? "pixelated" : "auto" }}
              onMouseMove={(e) => {
                const r = (e.target as HTMLElement).getBoundingClientRect()
                const x = Math.floor(((e.clientX - r.left) / r.width) * src.c.width)
                const y = Math.floor(((e.clientY - r.top) / r.height) * src.c.height)
                const d = ctx2(src.c).getImageData(x, y, 1, 1).data
                setHover({ x, y, c: hex([d[0], d[1], d[2]]) })
              }}
            />
          </div>
        </>
      )}
    </div>
  )
}

/* ── canvas specs ────────────────────────────────────────────────────────── */
const textFavicon: CanvasSpec = {
  type: "canvas",
  fileName: "favicon.png",
  opts: [{ key: "text", label: "Letters or emoji", type: "text", def: "D" }, C("bg", "Background", "#1c1917"), C("fg", "Text colour", "#fbbf24"), S("shape", "Shape", "rounded", ["square", "rounded", "circle"]), S("font", "Font", "serif", [["serif", "Serif"], ["sans", "Sans"], ["mono", "Mono"]]), R("size", "Text size", 70, 30, 100, { suffix: "%" })],
  size: () => [512, 512],
  draw: (x, o) => {
    const S2 = 512
    x.fillStyle = o.bg
    if (o.shape === "circle") { x.beginPath(); x.arc(256, 256, 256, 0, 7); x.fill() } else { roundRect(x, 0, 0, S2, S2, o.shape === "rounded" ? 96 : 0); x.fill() }
    x.fillStyle = o.fg
    x.textAlign = "center"
    x.textBaseline = "middle"
    const fam = o.font === "serif" ? "Georgia, serif" : o.font === "mono" ? "ui-monospace, monospace" : "ui-sans-serif, system-ui, sans-serif"
    let px = (S2 * o.size) / 100
    x.font = `700 ${px}px ${fam}`
    while (x.measureText(o.text).width > S2 * 0.86 && px > 20) x.font = `700 ${(px -= 4)}px ${fam}`
    x.fillText(o.text, 256, 270)
  },
}
const studio: CanvasSpec = {
  type: "canvas",
  image: "required",
  fileName: "screenshot.png",
  opts: [S("bg", "Background", "sunset", [["sunset", "Sunset"], ["ocean", "Ocean"], ["grape", "Grape"], ["mint", "Mint"], ["cream", "Cream"], ["ink", "Ink"], ["none", "Transparent"]]), R("pad", "Padding", 80, 0, 240), R("radius", "Corner radius", 14, 0, 40), R("shadow", "Shadow", 50, 0, 100), S("frame", "Window frame", "mac", [["none", "None"], ["mac", "macOS dots"], ["browser", "Browser bar"]]), S("ratio", "Canvas", "auto", [["auto", "Fit screenshot"], ["16:9", "16:9"], ["1:1", "1:1 (Instagram)"], ["4:5", "4:5"]])],
  size: () => [1600, 1000],
  draw: (x, o, img) => {
    if (!img) return
    const bar = o.frame === "none" ? 0 : o.frame === "browser" ? 44 : 32
    let W = img.width + o.pad * 2
    let H = img.height + bar + o.pad * 2
    if (o.ratio !== "auto") {
      const [a, b] = o.ratio.split(":").map(Number)
      if (W / H > a / b) H = (W * b) / a
      else W = (H * a) / b
    }
    x.canvas.width = W
    x.canvas.height = H
    const BG: Record<string, [string, string]> = { sunset: ["#fb923c", "#db2777"], ocean: ["#0ea5e9", "#1e3a8a"], grape: ["#a855f7", "#3b0764"], mint: ["#6ee7b7", "#0f766e"], cream: ["#f6f1e7", "#e7dcc6"], ink: ["#27272a", "#09090b"] }
    if (o.bg !== "none") {
      const g = x.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, BG[o.bg][0])
      g.addColorStop(1, BG[o.bg][1])
      x.fillStyle = g
      x.fillRect(0, 0, W, H)
    }
    const ox = (W - img.width) / 2
    const oy = (H - img.height - bar) / 2
    x.save()
    x.shadowColor = `rgba(0,0,0,${o.shadow / 180})`
    x.shadowBlur = o.shadow
    x.shadowOffsetY = o.shadow / 3
    x.fillStyle = "#fff"
    roundRect(x, ox, oy, img.width, img.height + bar, o.radius)
    x.fill()
    x.restore()
    x.save()
    roundRect(x, ox, oy, img.width, img.height + bar, o.radius)
    x.clip()
    if (bar) {
      x.fillStyle = "#ececec"
      x.fillRect(ox, oy, img.width, bar)
      ;["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(ox + 18 + i * 18, oy + bar / 2, 5.5, 0, 7); x.fill() })
      if (o.frame === "browser") { x.fillStyle = "#fff"; roundRect(x, ox + img.width * 0.25, oy + 9, img.width * 0.5, bar - 18, 6); x.fill() }
    }
    x.drawImage(img, ox, oy + bar)
    x.restore()
  },
}

/* ── spec map ────────────────────────────────────────────────────────────── */
const file = (run: FileSpec["run"], extra: Partial<FileSpec> = {}): FileSpec => ({ type: "file", accept: "image/*", live: true, run, ...extra })
const specs: SpecMap = {
  "image-redact": { type: "custom", C: Redact },
  "image-compare": { type: "custom", C: Compare },
  "image-viewer": { type: "custom", C: Viewer },
  "text-favicon": textFavicon,
  "screenshot-studio": studio,
  "image-color-blindness": cvdImage,

  "image-compress": compressSpec(),
  "batch-compress": compressSpec(),
  "image-optimizer": { ...compressSpec(), note: "Resizes oversized images, picks a modern format and strips metadata in one go." },
  "image-resize": resizeSpec,
  "batch-resize": resizeSpec,
  "image-convert": out({ run: (s) => s, opts: [] }),
  "batch-convert": out({ run: (s) => s, opts: [] }),
  "batch-images": out({ opts: [...RESIZE_OPTS, B("gray", "Make black & white", false), { key: "prefix", label: "Rename: prefix", type: "text", def: "" }], run: (s, o) => { const [w, h] = fitSize(s.width, s.height, o); const r = resize(s, w, h); return o.gray ? grayscale(r, { amount: 100 }) : r }, rename: (n, o) => `${o.prefix}${n}` }),
  "jpg-to-png": convert("image/png", "JPG"),
  "png-to-jpg": convert("image/jpeg", "PNG"),
  "jpg-to-webp": convert("image/webp", "JPG"),
  "png-to-webp": convert("image/webp", "PNG"),
  "webp-to-jpg": convert("image/jpeg", "WebP"),
  "webp-to-png": convert("image/png", "WebP"),
  "avif-to-jpg": convert("image/jpeg", "AVIF"),
  "avif-to-png": convert("image/png", "AVIF"),
  "bmp-to-png": convert("image/png", "BMP"),
  "gif-to-png": { ...convert("image/png", "GIF"), note: "Saves the first frame. Need every frame? Use GIF Frame Extractor." },

  "image-crop": out({ opts: CROP_OPTS, run: (s, o) => crop(s, o) }),
  "batch-crop": out({ opts: CROP_OPTS, run: (s, o) => crop(s, o) }),
  "circle-crop": { type: "image", multi: true, opts: [B("ring", "Add a ring", false), C("ringc", "Ring colour", "#ffffff"), R("ringw", "Ring width (% of size)", 3, 1, 10)], format: () => "image/png", rename: (n) => n.replace(/(\.[^.]+)?$/, "-circle.png"), run: (s, o) => { const S2 = Math.min(s.width, s.height); const c = canvas(S2, S2); const x = ctx2(c); x.beginPath(); x.arc(S2 / 2, S2 / 2, S2 / 2, 0, 7); x.clip(); x.drawImage(s, (S2 - s.width) / 2, (S2 - s.height) / 2); if (o.ring) { const w = (S2 * o.ringw) / 100; x.strokeStyle = o.ringc; x.lineWidth = w * 2; x.beginPath(); x.arc(S2 / 2, S2 / 2, S2 / 2, 0, 7); x.stroke() } return c } },
  "rounded-corners": { type: "image", multi: true, opts: [R("r", "Radius (% of short side)", 8, 0, 50)], format: () => "image/png", run: (s, o) => { const c = canvas(s.width, s.height); const x = ctx2(c); roundRect(x, 0, 0, s.width, s.height, (Math.min(s.width, s.height) * o.r) / 100); x.clip(); x.drawImage(s, 0, 0); return c } },
  "image-rotate": rotSpec,
  "batch-rotate": rotSpec,
  "image-flip": out({ opts: [S("dir", "Flip", "h", [["h", "Horizontal (mirror)"], ["v", "Vertical"], ["both", "Both"]])], run: (s, o) => flip(s, o.dir !== "v", o.dir !== "h") }),
  "image-transform": out({ opts: [R("angle", "Rotate", 0, -180, 180, { suffix: "°" }), B("fh", "Flip horizontal", false), B("fv", "Flip vertical", false), R("scale", "Scale", 100, 10, 300, { suffix: "%" }), R("skew", "Skew", 0, -45, 45, { suffix: "°" })], run: (s, o) => { let c = flip(s, o.fh, o.fv); if (o.skew) { const k = Math.tan((o.skew * Math.PI) / 180); const t = canvas(c.width + Math.abs(k) * c.height, c.height); const x = ctx2(t); x.setTransform(1, 0, k, 1, k < 0 ? -k * c.height : 0, 0); x.drawImage(c, 0, 0); c = t } if (o.angle) c = rotate(c, o.angle); return o.scale !== 100 ? resize(c, (c.width * o.scale) / 100, (c.height * o.scale) / 100) : c } }),
  "image-border": out({ opts: [R("w", "Border width (px)", 40, 0, 400), C("color", "Colour", "#ffffff"), S("style", "Style", "solid", [["solid", "Solid"], ["polaroid", "Polaroid (thicker bottom)"], ["double", "Double line"]]), R("r", "Corner radius", 0, 0, 200)], run: (s, o) => { const b = o.w; const bottom = o.style === "polaroid" ? b * 4 : b; const c = canvas(s.width + b * 2, s.height + b + bottom); const x = ctx2(c); x.fillStyle = o.color; roundRect(x, 0, 0, c.width, c.height, o.r); x.fill(); if (o.style === "double") { x.strokeStyle = "#000"; x.lineWidth = Math.max(1, b / 10); x.strokeRect(b / 3, b / 3, c.width - (b * 2) / 3, c.height - (b * 2) / 3) } x.drawImage(s, b, b); return c } }),
  "image-pixelate": fx((s, o) => pixelate(s, o.size), [R("size", "Block size", 12, 2, 80)], "pixelated"),
  "image-filters": fx((s, o) => filterCanvas(s, FILTERS[o.f]), [S("f", "Filter", "vivid", Object.keys(FILTERS))], "filtered"),
  "photo-editor": fx((s, o) => { let c = filterCanvas(s, `brightness(${o.b}%) contrast(${o.c}%) saturate(${o.s}%) hue-rotate(${o.h}deg) sepia(${o.w}%) blur(${o.blur}px)`); if (o.sharp) c = unsharp(c, { radius: 1.2, amount: o.sharp }); if (o.vig) c = vignette(c, { size: 55, amount: o.vig, color: "black" }); return c }, [R("b", "Brightness", 100, 0, 200, { suffix: "%" }), R("c", "Contrast", 100, 0, 200, { suffix: "%" }), R("s", "Saturation", 100, 0, 300, { suffix: "%" }), R("h", "Hue", 0, -180, 180, { suffix: "°" }), R("w", "Warmth", 0, 0, 100, { suffix: "%" }), R("sharp", "Sharpen", 0, 0, 100), R("blur", "Blur", 0, 0, 20), R("vig", "Vignette", 0, 0, 100)], "edited"),
  "image-effects": fx((s, o) => {
    switch (o.e) {
      case "posterize": return pix(s, (d) => { for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = Math.round(d[i] / 64) * 64 })
      case "emboss": return convolve(s, [-2, -1, 0, -1, 1, 1, 0, 1, 2])
      case "edges": return sobel(s, true)
      case "sketch": return sketch(s, { blur: 6, dark: 1.6 })
      case "halftone": return halftone(s, { size: 10, angle: 45, ink: "#111", bg: "#fff", color: false })
      case "solarize": return pix(s, (d) => { for (let i = 0; i < d.length; i++) if (i % 4 !== 3 && d[i] > 128) d[i] = 255 - d[i] })
      case "pixel": return pixelate(s, 10)
      case "glitch": { const c = canvas(s.width, s.height); const x = ctx2(c); x.drawImage(s, 0, 0); for (let k = 0; k < 18; k++) { const y = Math.random() * s.height; const h = Math.random() * s.height * 0.05; x.drawImage(s, 0, y, s.width, h, (Math.random() - 0.5) * s.width * 0.08, y, s.width, h) } return pix(c, (d) => { for (let i = 0; i < d.length - 24; i += 4) d[i] = d[i + 24] }) }
      default: return s
    }
  }, [S("e", "Effect", "sketch", [["sketch", "Pencil sketch"], ["halftone", "Halftone"], ["posterize", "Posterize"], ["emboss", "Emboss"], ["edges", "Line art"], ["solarize", "Solarize"], ["pixel", "Pixelate"], ["glitch", "Glitch"]])], "effect"),
  "grayscale-image": fx((s, o) => grayscale(s, o), [S("method", "Method", "lum", [["lum", "Natural (luminance)"], ["avg", "Average"], ["light", "Lightness"]]), R("amount", "Amount", 100, 0, 100, { suffix: "%" })], "bw"),
  "sepia-filter": fx((s, o) => filterCanvas(s, `sepia(${o.a}%)`), [R("a", "Strength", 80, 0, 100, { suffix: "%" })], "sepia"),
  "invert-image": fx((s) => filterCanvas(s, "invert(1)"), [], "inverted"),
  "duotone-generator": fx((s, o) => duotone(s, o.a, o.b, o.c / 100), [C("a", "Shadows", "#1e1b4b"), C("b", "Highlights", "#fb7185"), R("c", "Contrast", 120, 50, 250, { suffix: "%" })], "duotone"),
  "posterize-image": fx((s, o) => pix(s, (d) => { const st = 255 / (o.levels - 1); for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = Math.round(d[i] / st) * st }), [R("levels", "Levels per channel", 4, 2, 16)], "poster"),
  "threshold-image": fx((s, o) => pix(s, (d) => { for (let i = 0; i < d.length; i += 4) { const v = lum(d, i) >= o.t ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v } }), [R("t", "Threshold", 128, 0, 255)], "threshold"),
  "emboss-image": fx((s, o) => convolve(s, [-2 * o.k, -o.k, 0, -o.k, 1, o.k, 0, o.k, 2 * o.k], 1, o.gray ? 128 : 0, o.gray), [R("k", "Strength", 1, 0.2, 3, { step: 0.1 }), B("gray", "Grey relief", true)], "emboss"),
  "edge-detection": fx((s, o) => sobel(s, o.inv, o.k), [B("inv", "Dark lines on white", true), R("k", "Strength", 1, 0.3, 4, { step: 0.1 })], "edges"),
  "photo-to-sketch": fx((s, o) => sketch(s, o), [R("blur", "Line softness", 8, 2, 30), R("dark", "Darkness", 1.6, 1, 4, { step: 0.1 })], "sketch"),
  "halftone-generator": fx((s, o) => halftone(s, o), [R("size", "Dot spacing", 10, 4, 40), R("angle", "Screen angle", 45, 0, 90, { suffix: "°" }), C("ink", "Ink", "#111111"), C("bg", "Paper", "#ffffff"), B("color", "Use image colours", false)], "halftone"),
  "pixel-art-maker": fx((s, o) => { const small = resize(s, Math.max(1, s.width / o.size), Math.max(1, s.height / o.size)); const d = ctx2(small).getImageData(0, 0, small.width, small.height); const pal = quantize(d.data, o.colors); const idx = indexImage(d, pal, o.dither); for (let i = 0; i < idx.length; i++) { const p = pal[idx[i]]; d.data[i * 4] = p[0]; d.data[i * 4 + 1] = p[1]; d.data[i * 4 + 2] = p[2] } ctx2(small).putImageData(d, 0, 0); return resize(small, small.width * o.size, small.height * o.size, false) }, [R("size", "Pixel size", 8, 2, 40), R("colors", "Colours", 16, 2, 64), B("dither", "Dithering", false)], "pixel-art"),
  "colorize-image": fx((s, o) => { const c = grayscale(s, { amount: 100 }); const x = ctx2(c); x.globalCompositeOperation = o.mode; x.globalAlpha = o.a / 100; x.fillStyle = o.color; x.fillRect(0, 0, c.width, c.height); return c }, [C("color", "Tint", "#f97316"), S("mode", "Blend", "color", [["color", "Colour"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["soft-light", "Soft light"]]), R("a", "Strength", 80, 0, 100, { suffix: "%" })], "tinted"),
  "vignette-effect": fx((s, o) => vignette(s, o), [R("amount", "Strength", 60, 0, 100, { suffix: "%" }), R("size", "Clear centre", 50, 0, 100, { suffix: "%" }), S("color", "Colour", "black", ["black", "white"])], "vignette"),
  "film-grain": fx((s, o) => grain(s, o), [R("amount", "Grain", 18, 2, 80), B("mono", "Monochrome grain", true)], "grain"),
  "blur-image": fx((s, o) => filterCanvas(s, `blur(${o.r}px)`), [R("r", "Blur radius", 8, 1, 60)], "blur"),
  "sharpen-image": fx((s, o) => unsharp(s, o), [R("amount", "Amount", 50, 5, 200), R("radius", "Radius", 1.2, 0.4, 5, { step: 0.1 })], "sharp"),
  "gamma-correction": fx((s, o) => pix(s, (d) => { const lut = Array.from({ length: 256 }, (_, i) => 255 * (i / 255) ** (1 / o.g)); for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = lut[d[i]] }), [R("g", "Gamma", 1.4, 0.2, 3, { step: 0.05 })], "gamma"),
  "hue-shift": fx((s, o) => filterCanvas(s, `hue-rotate(${o.h}deg) saturate(${o.s}%)`), [R("h", "Hue shift", 90, -180, 180, { suffix: "°" }), R("s", "Saturation", 100, 0, 300, { suffix: "%" })], "hue"),
  "solarize-image": fx((s, o) => pix(s, (d) => { for (let i = 0; i < d.length; i++) if (i % 4 !== 3 && d[i] > o.t) d[i] = 255 - d[i] }), [R("t", "Threshold", 128, 0, 255)], "solarized"),
  "image-watermark": out({ opts: [{ key: "text", label: "Watermark text", type: "text", def: "© Dhruv Agrawat" }, S("pos", "Position", "br", [["br", "Bottom right"], ["bl", "Bottom left"], ["c", "Centre"], ["tile", "Tiled across"]]), R("size", "Size (% of width)", 4, 1, 15), R("op", "Opacity", 50, 5, 100, { suffix: "%" }), C("color", "Colour", "#ffffff"), B("shadow", "Shadow", true)], run: (s, o) => { const x = ctx2(s); const px = (s.width * o.size) / 100; x.font = `600 ${px}px ui-sans-serif, system-ui, sans-serif`; x.fillStyle = o.color; x.globalAlpha = o.op / 100; if (o.shadow) { x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = px / 4 } if (o.pos === "tile") { x.save(); x.translate(s.width / 2, s.height / 2); x.rotate(-Math.PI / 6); const tw = x.measureText(o.text).width + px * 3; const D2 = Math.hypot(s.width, s.height); for (let yy = -D2; yy < D2; yy += px * 4) for (let xx = -D2; xx < D2; xx += tw) x.fillText(o.text, xx + ((yy / (px * 4)) % 2 ? tw / 2 : 0), yy); x.restore() } else { x.textAlign = o.pos === "bl" ? "left" : o.pos === "c" ? "center" : "right"; x.textBaseline = o.pos === "c" ? "middle" : "bottom"; x.fillText(o.text, o.pos === "bl" ? px : o.pos === "c" ? s.width / 2 : s.width - px, o.pos === "c" ? s.height / 2 : s.height - px) } return s } }),
  "add-text-to-image": out({ opts: [{ key: "text", label: "Text", type: "textarea", def: "Hello from Jaipur" }, S("pos", "Position", "bottom", ["top", "middle", "bottom"]), S("align", "Align", "center", ["left", "center", "right"]), R("size", "Size (% of width)", 7, 1, 25), C("color", "Colour", "#ffffff"), S("font", "Font", "sans", [["sans", "Sans bold"], ["serif", "Serif"], ["impact", "Impact"], ["mono", "Mono"]]), S("bgs", "Behind text", "shadow", [["none", "Nothing"], ["shadow", "Soft shadow"], ["outline", "Outline"], ["band", "Dark band"]])], run: (s, o) => { const x = ctx2(s); const px = (s.width * o.size) / 100; const fam = o.font === "serif" ? "Georgia, serif" : o.font === "impact" ? "Impact, 'Arial Black', sans-serif" : o.font === "mono" ? "ui-monospace, monospace" : "ui-sans-serif, system-ui, sans-serif"; x.font = `${o.font === "serif" ? 500 : 800} ${px}px ${fam}`; const lines = wrapLines(x, o.text, s.width * 0.9); const lh = px * 1.15; const total = lines.length * lh; const y0 = o.pos === "top" ? px * 0.8 : o.pos === "middle" ? (s.height - total) / 2 : s.height - total - px * 0.8; const xx = o.align === "left" ? s.width * 0.05 : o.align === "right" ? s.width * 0.95 : s.width / 2; x.textAlign = o.align; x.textBaseline = "top"; if (o.bgs === "band") { x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(0, y0 - px * 0.4, s.width, total + px * 0.8) } lines.forEach((l, i) => { if (o.bgs === "outline") { x.lineWidth = px / 8; x.strokeStyle = "#000"; x.lineJoin = "round"; x.strokeText(l, xx, y0 + i * lh) } if (o.bgs === "shadow") { x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = px / 3 } x.fillStyle = o.color; x.fillText(l, xx, y0 + i * lh); x.shadowBlur = 0 }); return s } }),
  "add-caption": out({ opts: [{ key: "text", label: "Caption", type: "textarea", def: "Sunrise over the Aravallis, March 2026" }, S("pos", "Position", "below", [["below", "Below the image"], ["above", "Above the image"]]), C("bg", "Caption background", "#ffffff"), C("color", "Text colour", "#1c1917"), R("size", "Text size", 3.2, 1, 10, { step: 0.1 }), S("font", "Font", "serif", [["serif", "Serif"], ["sans", "Sans"]]), S("align", "Align", "center", ["left", "center"])], run: (s, o) => { const px = (s.width * o.size) / 100; const t = ctx2(canvas(1, 1)); t.font = `${px}px ${o.font === "serif" ? "Georgia, serif" : "system-ui, sans-serif"}`; const lines = wrapLines(t, o.text, s.width - px * 2); const bandH = lines.length * px * 1.35 + px * 1.6; const c = canvas(s.width, s.height + bandH); const x = ctx2(c); x.fillStyle = o.bg; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, 0, o.pos === "above" ? bandH : 0); x.font = t.font; x.fillStyle = o.color; x.textAlign = o.align; x.textBaseline = "top"; const y0 = (o.pos === "above" ? 0 : s.height) + px * 0.8; lines.forEach((l, i) => x.fillText(l, o.align === "left" ? px : s.width / 2, y0 + i * px * 1.35)); return c } }),
  "signature-extractor": { type: "image", multi: true, opts: [R("t", "Paper cut-off", 160, 60, 240), B("recolor", "Recolour the ink", true), C("ink", "Ink colour", "#0b2a6b"), B("crop", "Trim empty space", true)], format: () => "image/png", rename: (n) => n.replace(/(\.[^.]+)?$/, "-signature.png"), note: "Works best with a photo of a signature on plain white paper, in even light.", run: (s, o) => { const ink = parseColor(o.ink)!; let minX = s.width, minY = s.height, maxX = 0, maxY = 0; pix(s, (d, w) => { for (let i = 0; i < d.length; i += 4) { const l = lum(d, i); if (l >= o.t) { d[i + 3] = 0; continue } const a = Math.min(255, ((o.t - l) / o.t) * 255 * 1.6); d[i + 3] = a; if (o.recolor) { d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2] } if (a > 40) { const p = i / 4; const x = p % w; const y = (p - x) / w; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y } } }); if (!o.crop || maxX <= minX) return s; const m = 12; const c = canvas(maxX - minX + m * 2, maxY - minY + m * 2); ctx2(c).drawImage(s, minX - m, minY - m, c.width, c.height, 0, 0, c.width, c.height); return c } },
  "remove-background": { type: "image", multi: true, opts: [R("tol", "Tolerance", 18, 2, 60)], format: () => "image/png", rename: (n) => n.replace(/(\.[^.]+)?$/, "-no-bg.png"), note: "Removes a plain or evenly-coloured background connected to the edges (product shots, logos, portraits on a backdrop). Busy backgrounds need an AI tool, which would mean uploading your photo.", run: (s, o) => removeBg(s, o.tol, "edges") },
  "remove-white-background": { type: "image", multi: true, opts: [R("tol", "Tolerance", 12, 1, 50), B("all", "Also remove white inside shapes", false)], format: () => "image/png", rename: (n) => n.replace(/(\.[^.]+)?$/, "-transparent.png"), run: (s, o) => (o.all ? pix(s, (d) => { const t = (o.tol / 100) * 441; for (let i = 0; i < d.length; i += 4) { const dd = Math.hypot(255 - d[i], 255 - d[i + 1], 255 - d[i + 2]); if (dd < t) d[i + 3] = (dd / t) * 255 * 0.3 } }) : removeBg(s, o.tol, "white")) },
  "green-screen-remover": { type: "image", multi: true, opts: [C("key", "Screen colour", "#00b140"), R("tol", "Tolerance", 30, 5, 70), R("feather", "Edge softness", 1, 0, 3, { step: 0.1 }), S("bg", "Replace with", "none", [["none", "Transparent"], ["white", "White"], ["blur", "Blurred original"]])], format: () => "image/png", rename: (n) => n.replace(/(\.[^.]+)?$/, "-keyed.png"), run: (s, o) => { const orig = filterCanvas(s, "blur(24px)"); const k = removeBg(s, o.tol, "color", o.key, o.feather); if (o.bg === "none") return k; const c = canvas(s.width, s.height); const x = ctx2(c); if (o.bg === "white") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height) } else x.drawImage(orig, 0, 0); x.drawImage(k, 0, 0); return c } },
  "browser-mockup": out({ opts: CHROME_OPTS("browser"), run: (s, o) => chrome(s, o, "browser") }, false),
  "macos-window-frame": out({ opts: CHROME_OPTS("mac"), run: (s, o) => chrome(s, o, "mac") }, false),
  "windows-window-frame": out({ opts: CHROME_OPTS("win"), run: (s, o) => chrome(s, o, "win") }, false),
  "phone-mockup": { type: "image", multi: true, format: () => "image/png", opts: [C("frame", "Frame colour", "#1c1c1e"), S("ratio", "Screen", "19.5:9", ["19.5:9", "16:9"]), R("pad", "Background padding", 120, 0, 300), C("bg", "Background", "#f3efe6")], run: (s, o) => device(s, o, "phone") },
  "laptop-mockup": { type: "image", multi: true, format: () => "image/png", opts: [C("frame", "Body colour", "#d4d4d8"), R("pad", "Background padding", 100, 0, 300), C("bg", "Background", "#f3efe6")], run: (s, o) => device(s, o, "laptop") },

  "image-to-ascii": file(ascii, { opts: [R("cols", "Width (characters)", 100, 20, 240), S("set", "Characters", "detailed", [["detailed", "Detailed"], ["simple", "Simple"], ["blocks", "Blocks ░▒▓█"]]), B("invert", "Invert (for dark backgrounds)", false)] }),
  "favicon-generator": file(favicon, { opts: [S("fit", "Fit", "contain", [["contain", "Fit whole image"], ["cover", "Fill (crop)"], ["pad", "Fit with padding"]]), C("bg", "Background / theme colour", "#ffffff"), R("radius", "Corner rounding", 0, 0, 50, { suffix: "%" }), { key: "name", label: "App name (manifest)", type: "text", def: "My Site" }] }),
  "app-icon-generator": file(appIcons, { opts: [S("fit", "Fit", "cover", [["cover", "Fill (crop)"], ["contain", "Fit whole image"], ["pad", "Fit with padding"]]), C("bg", "Background", "#ffffff"), B("ios", "iOS sizes", true), B("android", "Android sizes", true), B("web", "Web / PWA sizes", true)] }),
  "image-to-base64": file(toB64, { opts: [S("out", "Output", "uri", [["uri", "Data URI"], ["raw", "Raw Base64"], ["img", "<img> tag"], ["css", "CSS background"], ["md", "Markdown"]])] }),
  "color-extractor": file(palette, { opts: [R("n", "Colours", 8, 2, 24)] }),
  "image-palette": file(palette, { opts: [R("n", "Colours", 6, 2, 16)] }),
  "exif-remover": file(strip, { multi: true, accept: "image/*", opts: [B("reencode", "Re-encode JPEGs too", false)] }),
  "remove-metadata": file(strip, { multi: true, accept: "image/*", opts: [B("reencode", "Re-encode JPEGs too", false)] }),
  "image-metadata": file(metadata),
  "image-dimensions": file(info, { multi: true }),
  "image-split": file(split, { opts: [N("rows", "Rows", 1, { min: 1, max: 20 }), N("cols", "Columns", 3, { min: 1, max: 20 })] }),
  "image-combine": file((f, o) => combine(f, o), { multi: true, ordered: true, opts: [S("dir", "Layout", "h", [["h", "Side by side"], ["v", "Stacked"], ["grid", "Grid"]]), N("cols", "Grid columns (0 = auto)", 0), R("gap", "Gap", 0, 0, 100), C("bg", "Background", "#ffffff"), B("match", "Match sizes", true), S("fmt", "Format", "image/png", [["image/png", "PNG"], ["image/jpeg", "JPG"]])] }),
  "screenshot-stitch-vertical": file((f, o) => combine(f, o, "v"), { multi: true, ordered: true, opts: [R("gap", "Gap", 0, 0, 60), C("bg", "Gap colour", "#ffffff"), B("match", "Match widths", true), S("fmt", "Format", "image/png", [["image/png", "PNG"], ["image/jpeg", "JPG"]])] }),
  "screenshot-stitch-horizontal": file((f, o) => combine(f, o, "h"), { multi: true, ordered: true, opts: [R("gap", "Gap", 0, 0, 60), C("bg", "Gap colour", "#ffffff"), B("match", "Match heights", true), S("fmt", "Format", "image/png", [["image/png", "PNG"], ["image/jpeg", "JPG"]])] }),
  "contact-sheet": file(contactSheet, { multi: true, ordered: true, opts: [{ key: "title", label: "Title", type: "text", def: "Contact sheet" }, N("cols", "Columns", 4, { min: 1, max: 12 }), R("cell", "Thumbnail size", 320, 120, 800), B("labels", "File names", true), C("bg", "Background", "#111111")] }),
  "gif-maker": file(gifMaker, { multi: true, ordered: true, live: false, button: "Make GIF", opts: [N("delay", "Frame delay (ms)", 500, { min: 20 }), N("width", "Max width", 600, { min: 16 }), R("colors", "Colours", 256, 8, 256), B("dither", "Dithering (smoother, bigger)", false), B("loop", "Loop forever", true), B("boomerang", "Boomerang (play back and forth)", false), C("bg", "Background", "#ffffff")] }),
  "gif-frames": file(gifFrames, { accept: "image/gif,image/webp,image/png,image/apng" }),
  "image-to-ico": file(toIco, { opts: [S("sizes", "Sizes inside the .ico", "16,32,48", [["16,32,48", "16, 32, 48 (favicon)"], ["16,24,32,48,64,128,256", "16 to 256 (Windows app icon)"], ["256", "256 only"]])] }),
}

export default specs
