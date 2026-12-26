/* Colour quantisation (median cut), an animated GIF encoder and an ICO packer. No dependencies. */
export type RGB = [number, number, number]

export function quantize(data: Uint8ClampedArray, n: number, maxSamples = 60000): RGB[] {
  const total = data.length / 4
  const step = Math.max(1, Math.floor(total / maxSamples))
  const px: number[][] = []
  for (let i = 0; i < total; i += step) {
    const o = i * 4
    if (data[o + 3] >= 128) px.push([data[o], data[o + 1], data[o + 2]])
  }
  if (!px.length) return [[0, 0, 0]]
  type Box = { p: number[][]; ch: number; range: number }
  const make = (p: number[][]): Box => {
    let best = 0
    let range = -1
    for (let c = 0; c < 3; c++) {
      let mn = 255
      let mx = 0
      for (const q of p) {
        if (q[c] < mn) mn = q[c]
        if (q[c] > mx) mx = q[c]
      }
      if (mx - mn > range) (range = mx - mn), (best = c)
    }
    return { p, ch: best, range }
  }
  const boxes: Box[] = [make(px)]
  while (boxes.length < n) {
    let bi = -1
    let score = 0
    boxes.forEach((b, i) => {
      const s = b.range * Math.sqrt(b.p.length)
      if (b.p.length > 1 && b.range > 0 && s > score) (score = s), (bi = i)
    })
    if (bi < 0) break
    const b = boxes[bi]
    b.p.sort((x, y) => x[b.ch] - y[b.ch])
    const mid = b.p.length >> 1
    boxes.splice(bi, 1, make(b.p.slice(0, mid)), make(b.p.slice(mid)))
  }
  return boxes.map((b) => {
    const s = [0, 0, 0]
    for (const q of b.p) (s[0] += q[0]), (s[1] += q[1]), (s[2] += q[2])
    return s.map((x) => Math.round(x / b.p.length)) as RGB
  })
}

export function mapper(pal: RGB[]) {
  const cache = new Int16Array(1 << 18).fill(-1)
  return (r: number, g: number, b: number) => {
    const k = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2)
    const v = cache[k]
    if (v >= 0) return v
    let best = 0
    let bd = Infinity
    for (let i = 0; i < pal.length; i++) {
      const p = pal[i]
      const d = (p[0] - r) ** 2 * 0.3 + (p[1] - g) ** 2 * 0.59 + (p[2] - b) ** 2 * 0.11
      if (d < bd) (bd = d), (best = i)
    }
    cache[k] = best
    return best
  }
}

/** Reduce an image to a palette, optionally with Floyd–Steinberg dithering. Returns palette indices. */
export function indexImage(img: ImageData, pal: RGB[], dither = false) {
  const { width: w, height: h, data } = img
  const map = mapper(pal)
  const out = new Uint8Array(w * h)
  const buf = dither ? Float32Array.from(data) : null
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const o = i * 4
      const src = buf ?? data
      const r = Math.max(0, Math.min(255, src[o]))
      const g = Math.max(0, Math.min(255, src[o + 1]))
      const b = Math.max(0, Math.min(255, src[o + 2]))
      const k = map(r, g, b)
      out[i] = k
      if (buf) {
        const er = r - pal[k][0]
        const eg = g - pal[k][1]
        const eb = b - pal[k][2]
        const spread = (dx: number, dy: number, f: number) => {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || xx >= w || yy >= h) return
          const q = (yy * w + xx) * 4
          buf[q] += er * f
          buf[q + 1] += eg * f
          buf[q + 2] += eb * f
        }
        spread(1, 0, 7 / 16)
        spread(-1, 1, 3 / 16)
        spread(0, 1, 5 / 16)
        spread(1, 1, 1 / 16)
      }
    }
  return out
}

function lzw(idx: Uint8Array, min: number, out: number[]) {
  const clear = 1 << min
  const eoi = clear + 1
  let size = min + 1
  let next = eoi + 1
  let dict = new Map<number, number>()
  let cur = 0
  let bits = 0
  const bytes: number[] = []
  const emit = (code: number) => {
    cur |= code << bits
    bits += size
    while (bits >= 8) {
      bytes.push(cur & 255)
      cur >>>= 8
      bits -= 8
    }
  }
  emit(clear)
  let prefix = idx[0]
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i]
    const key = (prefix << 8) | k
    const hit = dict.get(key)
    if (hit !== undefined) {
      prefix = hit
      continue
    }
    emit(prefix)
    if (next === 4096) {
      emit(clear)
      dict = new Map()
      size = min + 1
      next = eoi + 1
    } else {
      if (next >= 1 << size) size++
      dict.set(key, next++)
    }
    prefix = k
  }
  emit(prefix)
  emit(eoi)
  if (bits > 0) bytes.push(cur & 255)
  out.push(min)
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255)
    out.push(chunk.length, ...chunk)
  }
  out.push(0)
}

export type GifFrame = { data: ImageData; delay: number }
/** Encode frames (all the same size) into an animated GIF. delay in ms. */
export function encodeGif(frames: GifFrame[], opts: { loop?: number; colors?: number; dither?: boolean; globalPalette?: boolean } = {}) {
  const { width: W, height: H } = frames[0].data
  const out: number[] = []
  const str = (s: string) => [...s].forEach((c) => out.push(c.charCodeAt(0)))
  const u16 = (n: number) => out.push(n & 255, (n >> 8) & 255)
  str("GIF89a")
  u16(W)
  u16(H)
  out.push(0, 0, 0)
  if (frames.length > 1) {
    out.push(0x21, 0xff, 0x0b)
    str("NETSCAPE2.0")
    out.push(3, 1)
    u16(opts.loop ?? 0)
    out.push(0)
  }
  const colors = Math.max(2, Math.min(256, opts.colors ?? 256))
  let shared: RGB[] | null = null
  if (opts.globalPalette) {
    // sample across frames
    const step = Math.max(1, Math.floor(frames.length / 8))
    const parts = frames.filter((_, i) => i % step === 0).map((f) => f.data.data)
    const merged = new Uint8ClampedArray(parts.reduce((a, p) => a + p.length, 0))
    let o = 0
    for (const p of parts) merged.set(p, o), (o += p.length)
    shared = quantize(merged, colors - 1)
  }
  for (const f of frames) {
    const d = f.data.data
    let hasAlpha = false
    for (let i = 3; i < d.length; i += 4) if (d[i] < 128) { hasAlpha = true; break }
    const pal = shared ?? quantize(d, hasAlpha ? colors - 1 : colors)
    let idx = indexImage(f.data, pal, opts.dither)
    let trans = -1
    if (hasAlpha) {
      trans = pal.length
      pal.push([0, 0, 0])
      idx = idx.map((v, i) => (d[i * 4 + 3] < 128 ? trans : v))
    }
    let bitsN = 1
    while (1 << bitsN < pal.length) bitsN++
    out.push(0x21, 0xf9, 4, (2 << 2) | (trans >= 0 ? 1 : 0))
    u16(Math.round(f.delay / 10))
    out.push(trans >= 0 ? trans : 0, 0)
    out.push(0x2c)
    u16(0)
    u16(0)
    u16(W)
    u16(H)
    out.push(0x80 | (bitsN - 1))
    for (let i = 0; i < 1 << bitsN; i++) {
      const p = pal[i] ?? [0, 0, 0]
      out.push(p[0], p[1], p[2])
    }
    lzw(idx, Math.max(2, bitsN), out)
  }
  out.push(0x3b)
  return new Blob([new Uint8Array(out)], { type: "image/gif" })
}

/** Pack PNG images into an .ico file (PNG-in-ICO, supported everywhere modern). */
export async function packIco(pngs: { size: number; blob: Blob }[]) {
  const bufs = await Promise.all(pngs.map(async (p) => new Uint8Array(await p.blob.arrayBuffer())))
  const head = 6 + 16 * pngs.length
  const total = head + bufs.reduce((a, b) => a + b.length, 0)
  const out = new Uint8Array(total)
  const v = new DataView(out.buffer)
  v.setUint16(2, 1, true)
  v.setUint16(4, pngs.length, true)
  let off = head
  pngs.forEach((p, i) => {
    const e = 6 + i * 16
    v.setUint8(e, p.size >= 256 ? 0 : p.size)
    v.setUint8(e + 1, p.size >= 256 ? 0 : p.size)
    v.setUint16(e + 4, 1, true)
    v.setUint16(e + 6, 32, true)
    v.setUint32(e + 8, bufs[i].length, true)
    v.setUint32(e + 12, off, true)
    out.set(bufs[i], off)
    off += bufs[i].length
  })
  return new Blob([out], { type: "image/x-icon" })
}

/** Decode animated image frames with the WebCodecs ImageDecoder (Chromium, Firefox 133+, Safari 26). */
export async function decodeFrames(file: File, max = 300): Promise<{ canvas: HTMLCanvasElement; delay: number }[]> {
  const ID = (window as any).ImageDecoder
  if (!ID) throw new Error("Your browser can't read animation frames. Try Chrome, Edge or a recent Firefox.")
  const dec = new ID({ data: await file.arrayBuffer(), type: file.type || "image/gif" })
  await dec.tracks.ready
  const n = Math.min(max, dec.tracks.selectedTrack?.frameCount ?? 1)
  const out: { canvas: HTMLCanvasElement; delay: number }[] = []
  for (let i = 0; i < n; i++) {
    const { image } = await dec.decode({ frameIndex: i })
    const c = document.createElement("canvas")
    c.width = image.displayWidth
    c.height = image.displayHeight
    c.getContext("2d")!.drawImage(image, 0, 0)
    out.push({ canvas: c, delay: (image.duration ?? 100000) / 1000 })
    image.close()
  }
  dec.close()
  return out
}
