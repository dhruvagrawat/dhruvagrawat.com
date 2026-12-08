/* Audio helpers: decode, encode WAV, simple DSP. All in the browser. */
export async function decode(file: File | Blob) {
  const Ctx = window.AudioContext || (window as any).webkitAudioContext
  const ctx: AudioContext = new Ctx()
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer())
  } catch {
    throw new Error("Your browser couldn't decode that file. Try MP3, WAV, OGG, M4A or a WebM/MP4 video.")
  } finally {
    ctx.close()
  }
}
export function makeBuffer(channels: Float32Array[], rate: number) {
  const b = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate: rate })
  channels.forEach((c, i) => b.copyToChannel(c as any, i))
  return b
}
export const chans = (b: AudioBuffer) => [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i).slice())
export function wav(b: AudioBuffer | { channels: Float32Array[]; rate: number }, bits: 16 | 24 | 32 | 8 = 16) {
  const ch = b instanceof AudioBuffer ? chans(b) : b.channels
  const rate = b instanceof AudioBuffer ? b.sampleRate : b.rate
  const n = ch[0].length
  const bps = bits / 8
  const buf = new ArrayBuffer(44 + n * ch.length * bps)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, "RIFF")
  v.setUint32(4, 36 + n * ch.length * bps, true)
  str(8, "WAVE")
  str(12, "fmt ")
  v.setUint32(16, 16, true)
  v.setUint16(20, bits === 32 ? 3 : 1, true)
  v.setUint16(22, ch.length, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * ch.length * bps, true)
  v.setUint16(32, ch.length * bps, true)
  v.setUint16(34, bits, true)
  str(36, "data")
  v.setUint32(40, n * ch.length * bps, true)
  let o = 44
  for (let i = 0; i < n; i++)
    for (const c of ch) {
      const s = Math.max(-1, Math.min(1, c[i]))
      if (bits === 16) v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      else if (bits === 8) v.setUint8(o, Math.round((s + 1) * 127.5))
      else if (bits === 24) {
        const x = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff)
        v.setUint8(o, x & 255)
        v.setUint8(o + 1, (x >> 8) & 255)
        v.setUint8(o + 2, (x >> 16) & 255)
      } else v.setFloat32(o, s, true)
      o += bps
    }
  return new Blob([buf], { type: "audio/wav" })
}
export async function resample(b: AudioBuffer, rate: number, channels = b.numberOfChannels) {
  const off = new OfflineAudioContext(channels, Math.ceil(b.duration * rate), rate)
  const s = off.createBufferSource()
  s.buffer = b
  s.connect(off.destination)
  s.start()
  return off.startRendering()
}
export const peak = (ch: Float32Array[]) => ch.reduce((m, c) => { for (const x of c) if (Math.abs(x) > m) m = Math.abs(x); return m }, 0)
export const rms = (ch: Float32Array[]) => { let s = 0; let n = 0; for (const c of ch) for (const x of c) (s += x * x), n++; return Math.sqrt(s / (n || 1)) }
export const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity)

/** WSOLA time-stretch: change speed without changing pitch. rate > 1 = faster. */
export function stretch(input: Float32Array, rate: number, win = 2048) {
  if (Math.abs(rate - 1) < 1e-3) return input.slice()
  const hopOut = win / 2
  const hopIn = hopOut * rate
  const tol = Math.floor(win / 4)
  const outLen = Math.floor(input.length / rate) + win
  const out = new Float32Array(outLen)
  const norm = new Float32Array(outLen)
  const w = new Float32Array(win).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (win - 1)))
  let prevEnd = 0
  for (let k = 0, outPos = 0; ; k++, outPos += hopOut) {
    const nominal = Math.round(k * hopIn)
    if (nominal + win + tol >= input.length) break
    let best = nominal
    if (k > 0) {
      let bestC = -Infinity
      for (let d = -tol; d <= tol; d += 4) {
        const p = nominal + d
        if (p < 0) continue
        let c = 0
        for (let i = 0; i < hopOut; i += 8) c += input[p + i] * input[prevEnd + i]
        if (c > bestC) (bestC = c), (best = p)
      }
    }
    for (let i = 0; i < win && outPos + i < outLen; i++) {
      out[outPos + i] += input[best + i] * w[i]
      norm[outPos + i] += w[i]
    }
    prevEnd = best + hopOut
  }
  for (let i = 0; i < outLen; i++) if (norm[i] > 1e-3) out[i] /= norm[i]
  let end = outLen
  while (end > 0 && norm[end - 1] < 1e-3) end--
  return out.subarray(0, end)
}
/** Linear-interpolation resample of raw samples (changes pitch and speed together). */
export function respeed(input: Float32Array, rate: number) {
  const n = Math.floor(input.length / rate)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = i * rate
    const a = Math.floor(x)
    const t = x - a
    out[i] = (input[a] ?? 0) * (1 - t) + (input[a + 1] ?? 0) * t
  }
  return out
}
/** Magnitude spectrum frames (radix-2 FFT). */
export function spectrogram(x: Float32Array, size = 1024, hop = 256) {
  const frames: Float32Array[] = []
  const w = new Float32Array(size).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)))
  const re = new Float32Array(size)
  const im = new Float32Array(size)
  const bits = Math.log2(size)
  const rev = new Uint32Array(size).map((_, i) => { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); return r })
  for (let s = 0; s + size <= x.length; s += hop) {
    for (let i = 0; i < size; i++) (re[rev[i]] = x[s + i] * w[i]), (im[rev[i]] = 0)
    for (let len = 2; len <= size; len <<= 1) {
      const ang = (-2 * Math.PI) / len
      for (let i = 0; i < size; i += len)
        for (let j = 0; j < len / 2; j++) {
          const c = Math.cos(ang * j)
          const sn = Math.sin(ang * j)
          const a = i + j
          const b = a + len / 2
          const tr = re[b] * c - im[b] * sn
          const ti = re[b] * sn + im[b] * c
          re[b] = re[a] - tr
          im[b] = im[a] - ti
          re[a] += tr
          im[a] += ti
        }
    }
    const mag = new Float32Array(size / 2)
    for (let i = 0; i < size / 2; i++) mag[i] = Math.hypot(re[i], im[i])
    frames.push(mag)
  }
  return frames
}
export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`
