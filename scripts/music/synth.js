// Offline EDM renderer: turns a track description into a stereo WAV with Web Audio.
const MIDI = (m) => 440 * Math.pow(2, (m - 69) / 12)
const VOWELS = { a: [850, 1220, 2810], e: [600, 2350, 3000], i: [400, 2800, 3300], o: [600, 1000, 2900], u: [380, 950, 2700] }
const ROUTE = {
  kick: "drums", clap: "drums", rim: "drums", hat: "drums", ohat: "drums", shaker: "drums", roll: "drums",
  sub: "duck", keys: "duck", pad: "duck", piano: "duck",
  vox: "music", voxLow: "music", stut: "music", atmos: "music", riser: "music", impact: "music",
}
const SENDS = {
  clap: [0.18, 0], roll: [0.2, 0], keys: [0.22, 0.08], pad: [0.45, 0], piano: [0.45, 0.12],
  vox: [0.32, 0.26], voxLow: [0.4, 0.15], stut: [0.25, 0.4], riser: [0.3, 0], impact: [0.55, 0], rim: [0.12, 0.1],
}
const LAYERS = Object.keys(ROUTE)

const TAIL = 8
/**
 * Render the window [from, to) of the arrangement (seconds), plus a tail for releases and
 * reverb. Only notes that start inside the window are scheduled, but every automation
 * (filter sweeps, sidechain, fades) is applied, so windows can be summed (overlap-add).
 */
function render(T, { solo = null, levels = {}, from = 0, to = Infinity, master = false } = {}) {
  const SR = 44100
  const spb = 60 / T.bpm, step = spb / 4, bar = spb * 4
  const sections = T.sections
  const totalBars = sections.reduce((n, s) => n + s.bars, 0)
  const songEnd = 0.25 + totalBars * bar
  to = Math.min(to, songEnd)
  const W = to - from + TAIL
  const ctx = new OfflineAudioContext(2, Math.ceil(W * SR), SR)
  const inWin = (t) => t >= from && t < to
  const on = (L, name) => L.has(name) && (!solo || solo === name)
  const expSeg = (param, tA, vA, tB, vB) => {
    const la = tA - from, lb = tB - from
    if (la >= W) return
    if (lb <= 0) { param.setValueAtTime(vB, 0); return }
    if (la < 0) param.setValueAtTime(vA * Math.pow(vB / vA, -la / (lb - la)), 0)
    else param.setValueAtTime(vA, la)
    param.exponentialRampToValueAtTime(vB, lb)
  }
  let seed = T.seed || 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  const noise = ctx.createBuffer(1, SR * 2, SR)
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1 }
  const noiseSrc = (t, d) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, rnd() * 1.5); s.stop(t + d + 0.05); return s }
  const crackle = ctx.createBuffer(1, SR * 6, SR)
  { const d = crackle.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() < 0.0009 ? (rnd() * 2 - 1) * 0.9 : (rnd() * 2 - 1) * 0.012 }

  /* master */
  const fade = ctx.createGain()
  fade.connect(ctx.destination)
  const level = ctx.createGain(); level.connect(fade)
  const out = ctx.createGain()
  if (master) {
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 28
    const glue = ctx.createDynamicsCompressor(); Object.assign(glue, {}); glue.threshold.value = -18; glue.ratio.value = 2.5; glue.attack.value = 0.02; glue.release.value = 0.25; glue.knee.value = 8
    const clip = ctx.createWaveShaper(); const c = new Float32Array(4096); for (let i = 0; i < c.length; i++) { const x = (i / (c.length - 1)) * 2 - 1; c[i] = Math.tanh(x * 1.6) / Math.tanh(1.6) }; clip.curve = c; clip.oversample = "4x"
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12; lim.knee.value = 0
    out.connect(hp).connect(glue).connect(clip).connect(lim).connect(level)
  } else out.connect(level)
  const musicLP = ctx.createBiquadFilter(); musicLP.type = "lowpass"; musicLP.Q.value = 0.8; musicLP.frequency.value = 20000; musicLP.connect(out)
  const drumLP = ctx.createBiquadFilter(); drumLP.type = "lowpass"; drumLP.Q.value = 0.5; drumLP.frequency.value = 20000; drumLP.connect(out)
  const groups = { drums: ctx.createGain(), duck: ctx.createGain(), music: ctx.createGain() }
  groups.drums.connect(drumLP); groups.duck.connect(musicLP); groups.music.connect(musicLP)

  const verb = ctx.createConvolver()
  { const len = SR * 3; const ir = ctx.createBuffer(2, len, SR); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / len, 3.4) } verb.buffer = ir }
  const verbIn = ctx.createGain(), verbHP = ctx.createBiquadFilter(), verbOut = ctx.createGain()
  verbHP.type = "highpass"; verbHP.frequency.value = 300; verbOut.gain.value = 0.5
  verbIn.connect(verbHP).connect(verb).connect(verbOut).connect(musicLP)
  const dly = ctx.createDelay(2); dly.delayTime.value = step * 3
  const fb = ctx.createGain(); fb.gain.value = 0.4
  const dlyLP = ctx.createBiquadFilter(); dlyLP.type = "lowpass"; dlyLP.frequency.value = 2800
  const dlyIn = ctx.createGain(), dlyOut = ctx.createGain(); dlyOut.gain.value = 0.55
  const dlyPan = ctx.createStereoPanner(); dlyPan.pan.value = 0.45
  dlyIn.connect(dly); dly.connect(dlyLP).connect(fb).connect(dly); dlyLP.connect(dlyPan).connect(dlyOut).connect(musicLP); dlyOut.connect(verbIn)

  const bus = {}
  for (const name of LAYERS) {
    const g = ctx.createGain()
    g.gain.value = levels[name] ?? 1
    g.connect(groups[ROUTE[name]])
    const [r, d] = SENDS[name] ?? [0, 0]
    if (r) { const s = ctx.createGain(); s.gain.value = r; g.connect(s).connect(verbIn) }
    if (d) { const s = ctx.createGain(); s.gain.value = d; g.connect(s).connect(dlyIn) }
    bus[name] = g
  }
  const env = (t, a, peak, tau) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, tau); return g }
  const pan = (v) => { const p = ctx.createStereoPanner(); p.pan.value = v; return p }

  /* instruments */
  const I = {
    kick(t, v) {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.07); o.frequency.exponentialRampToValueAtTime(44, t + 0.35)
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.002); g.gain.setValueAtTime(v, t + 0.06); g.gain.setTargetAtTime(0, t + 0.06, 0.11)
      o.connect(g).connect(bus.kick); o.start(t); o.stop(t + 0.7)
      const n = noiseSrc(t, 0.01), h = ctx.createBiquadFilter(); h.type = "highpass"; h.frequency.value = 3000
      n.connect(h).connect(env(t, 0.001, 0.25 * v, 0.003)).connect(bus.kick)
    },
    clap(t, v, dest = bus.clap) {
      const n = noiseSrc(t, 0.4), bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1300; bp.Q.value = 1
      const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.linearRampToValueAtTime(0.15 * v, t + 0.009); g.gain.setValueAtTime(v, t + 0.011); g.gain.linearRampToValueAtTime(0.15 * v, t + 0.019); g.gain.setValueAtTime(v, t + 0.021); g.gain.setTargetAtTime(0, t + 0.021, 0.055)
      n.connect(bp).connect(g).connect(dest)
    },
    snare(t, v, dest = bus.clap) {
      const n = noiseSrc(t, 0.3), bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1900; bp.Q.value = 0.7
      n.connect(bp).connect(env(t, 0.001, v, 0.07)).connect(dest)
      const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08)
      o.connect(env(t, 0.001, v * 0.7, 0.045)).connect(dest); o.start(t); o.stop(t + 0.3)
    },
    rim(t, v) {
      const a = ctx.createOscillator(); a.type = "triangle"; a.frequency.value = 1750
      const b = ctx.createOscillator(); b.frequency.value = 520
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 300
      const e = env(t, 0.001, v, 0.012); a.connect(hp); b.connect(hp); hp.connect(e).connect(pan(-0.2)).connect(bus.rim)
      a.start(t); b.start(t); a.stop(t + 0.12); b.stop(t + 0.12)
    },
    hat(t, v, open) {
      const n = noiseSrc(t, open ? 0.5 : 0.1), hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = open ? 6500 : 7800
      n.connect(hp).connect(env(t, 0.001, v, open ? 0.11 : 0.016)).connect(pan((rnd() - 0.5) * 0.5)).connect(open ? bus.ohat : bus.hat)
    },
    shaker(t, v) {
      const n = noiseSrc(t, 0.15), bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 6200; bp.Q.value = 1.3
      n.connect(bp).connect(env(t, 0.012, v, 0.025)).connect(pan(0.3)).connect(bus.shaker)
    },
    sub(t, m, d) {
      const f = MIDI(m), lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 320
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.008); g.gain.setValueAtTime(1, t + d - 0.02); g.gain.setTargetAtTime(0, t + d - 0.02, 0.02)
      const a = ctx.createOscillator(); a.frequency.value = f
      const b = ctx.createOscillator(); b.type = "triangle"; b.frequency.value = f * 2; const bg = ctx.createGain(); bg.gain.value = 0.22
      a.connect(lp); b.connect(bg).connect(lp); lp.connect(g).connect(bus.sub)
      a.start(t); b.start(t); a.stop(t + d + 0.2); b.stop(t + d + 0.2)
    },
    ep(t, notes, d, v, { dest = bus.keys, index = 2.2, cutoff = 3200, decay = 0.45 } = {}) {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = cutoff; lp.connect(dest)
      notes.forEach((m, i) => {
        const f = MIDI(m), when = t + i * 0.004
        const car = ctx.createOscillator(); car.frequency.value = f
        const mod = ctx.createOscillator(); mod.frequency.value = f
        const mg = ctx.createGain(); mg.gain.setValueAtTime(f * index, when); mg.gain.exponentialRampToValueAtTime(f * 0.25, when + 0.6)
        mod.connect(mg).connect(car.frequency)
        const det = ctx.createOscillator(); det.frequency.value = f; det.detune.value = 6
        const g = ctx.createGain(); const peak = v / Math.sqrt(notes.length)
        g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when + 0.004); g.gain.setTargetAtTime(peak * 0.3, when + 0.004, decay); g.gain.setTargetAtTime(0, when + d, 0.08)
        const dg = ctx.createGain(); dg.gain.value = 0.35
        car.connect(g); det.connect(dg).connect(g)
        g.connect(pan((i / Math.max(1, notes.length - 1) - 0.5) * 0.5)).connect(lp)
        for (const o of [car, mod, det]) { o.start(when); o.stop(when + d + 0.6) }
      })
    },
    pad(t, notes, d, bright) {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.6
      lp.frequency.setValueAtTime(bright ? 2600 : 1100, t); lp.frequency.linearRampToValueAtTime(bright ? 4200 : 1600, t + d)
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1 / notes.length, t + (bright ? 0.05 : 0.35)); g.gain.setValueAtTime(1 / notes.length, t + d - 0.05); g.gain.setTargetAtTime(0, t + d - 0.05, 0.25)
      const php = ctx.createBiquadFilter(); php.type = "highpass"; php.frequency.value = 220
      lp.connect(php).connect(g).connect(bus.pad)
      for (const m of notes) for (const dt of bright ? [-14, -5, 5, 14] : [-8, 8]) {
        const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = MIDI(m); o.detune.value = dt
        const p = pan(dt / 20); o.connect(p).connect(lp); o.start(t); o.stop(t + d + 1.2)
      }
    },
    vox(t, m, d, vowel, v, dest = bus.vox) {
      const f = MIDI(m)
      const a = ctx.createOscillator(); a.type = "sawtooth"
      const b = ctx.createOscillator(); b.type = "sawtooth"; b.detune.value = 8
      for (const o of [a, b]) { o.frequency.setValueAtTime(f * 0.965, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045) }
      if (d > 0.22) {
        const l = ctx.createOscillator(); l.frequency.value = 5.3
        const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(d, 0.45))
        l.connect(lg); lg.connect(a.frequency); lg.connect(b.frequency); l.start(t); l.stop(t + d + 0.1)
      }
      const src = ctx.createGain(); a.connect(src); b.connect(src)
      const br = noiseSrc(t, d), bh = ctx.createBiquadFilter(); bh.type = "highpass"; bh.frequency.value = 3500
      const bg = ctx.createGain(); bg.gain.value = 0.06; br.connect(bh).connect(bg).connect(src)
      const sum = ctx.createGain()
      VOWELS[vowel].forEach((ff, i) => {
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = ff; bp.Q.value = ff / [80, 100, 150][i]
        const g = ctx.createGain(); g.gain.value = [3, 1.7, 0.9][i]; src.connect(bp).connect(g).connect(sum)
      })
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setValueAtTime(v, Math.max(t + 0.006, t + d - 0.018)); g.gain.linearRampToValueAtTime(0, t + d)
      sum.connect(g).connect(pan((rnd() - 0.5) * 0.3)).connect(dest)
      a.start(t); b.start(t); a.stop(t + d + 0.05); b.stop(t + d + 0.05)
    },
    atmos(tA, tB, s0, s1) {
      const lv = (t) => Math.max(0, Math.min(1, (t - s0) / 1.5, (s1 - t) / 1.5))
      const d = tB - tA
      const n = noiseSrc(tA, d), lp = ctx.createBiquadFilter(); lp.type = "bandpass"; lp.frequency.value = 420; lp.Q.value = 0.6
      const g = ctx.createGain(); g.gain.setValueAtTime(lv(tA), tA)
      for (const k of [s0 + 1.5, s1 - 1.5]) if (k > tA && k < tB) g.gain.linearRampToValueAtTime(lv(k), k)
      g.gain.linearRampToValueAtTime(lv(tB), tB)
      n.connect(lp).connect(g).connect(bus.atmos)
      const c = ctx.createBufferSource(); c.buffer = crackle; c.loop = true; const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 900
      const cg = ctx.createGain(); cg.gain.value = 1.6; c.connect(hp).connect(cg).connect(g); c.start(tA, (tA * 0.37) % 5); c.stop(tB)
    },
    riser(tA, tB, r0, r1) {
      const ex = (a, b, t) => a * Math.pow(b / a, (t - r0) / (r1 - r0))
      const n = noiseSrc(tA, tB - tA), bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 3
      bp.frequency.setValueAtTime(ex(350, 9500, tA), tA); bp.frequency.exponentialRampToValueAtTime(ex(350, 9500, tB), tB)
      const g = ctx.createGain(); g.gain.setValueAtTime(ex(0.0001, 1, tA), tA); g.gain.exponentialRampToValueAtTime(ex(0.0001, 1, tB), tB); g.gain.setValueAtTime(0, tB + 0.002)
      n.connect(bp).connect(g).connect(bus.riser)
    },
    impact(t) {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(30, t + 1.4)
      o.connect(env(t, 0.003, 1, 0.5)).connect(bus.impact); o.start(t); o.stop(t + 3)
      const n = noiseSrc(t, 2.5), lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(7000, t); lp.frequency.exponentialRampToValueAtTime(180, t + 2.2)
      n.connect(lp).connect(env(t, 0.002, 0.5, 0.6)).connect(bus.impact)
    },
  }

  /* arrangement */
  // Instruments are scheduled in window-local time: wrap them so callers use song time.
  const X = {}
  for (const [k, fn] of Object.entries(I)) X[k] = (t, ...rest) => { if (inWin(t)) fn(t - from, ...rest) }
  const swingOff = ((T.swing ?? 0.5) - 0.5) * 2 * step
  const vel = (ch) => (ch === "x" ? 1 : ch === "o" ? 0.55 : 0)
  const pat = (p, b, k) => (p ? p[(b * 16 + k) % p.length] : ".")
  const duckAt = (t) => {
    const l = t - from, depth = T.duck ?? 0.3
    if (l < -0.6 || l >= W) return
    if (l + 0.03 < 0) groups.duck.gain.setValueAtTime(depth + (1 - depth) * (1 - Math.exp((l + 0.03) / 0.07)), 0)
    else groups.duck.gain.setValueAtTime(depth, Math.max(0, l))
    groups.duck.gain.setTargetAtTime(1, Math.max(0, l + 0.03), 0.07)
  }
  let ts = 0.25, gb = 0
  for (const s of sections) {
    const L = new Set(s.layers)
    const secDur = s.bars * bar, secEnd = ts + secDur
    if (secEnd + TAIL < from || ts > to + TAIL) { ts += secDur; gb += s.bars; continue }
    const lp = s.lp ?? [20000, 20000], dlp = s.dlp ?? [20000, 20000]
    expSeg(musicLP.frequency, ts, lp[0], secEnd - 0.01, lp[1])
    expSeg(drumLP.frequency, ts, dlp[0], secEnd - 0.01, dlp[1])
    if (s.impact && on(L, "impact") || s.impact && solo === "impact") X.impact(ts)
    const wA = Math.max(ts, from), wB = Math.min(secEnd, to)
    if (wB > wA && on(L, "atmos")) I.atmos(wA - from, wB - from, ts - from, secEnd - from)
    if (s.riser && (!solo || solo === "riser")) {
      const r0 = ts + (s.bars - s.riser) * bar, rA = Math.max(r0, from), rB = Math.min(secEnd, to)
      if (rB > rA) I.riser(rA - from, rB - from, r0 - from, secEnd - from)
    }
    if (!solo) {
      const SEC_LEVEL = { intro: [0.5, 0.6], verse: [0.68, 0.74], groove: [0.7, 0.76], build: [0.76, 0.92], break: [0.58, 0.62], build2: [0.7, 0.94], outro: [0.85, 0.85] }
      const [la, lb] = s.level ?? SEC_LEVEL[s.name] ?? [1, 1]
      const a = ts - from, b2 = secEnd - from
      if (a < W && b2 > 0) {
        level.gain.setValueAtTime(a < 0 ? la + (lb - la) * (-a / (b2 - a)) : la, Math.max(0, a))
        level.gain.linearRampToValueAtTime(lb, b2)
      }
    }
    if (s.fade) { const fA = ts - from; if (fA < W) { fade.gain.setValueAtTime(fA < 0 ? Math.max(0, 1 + fA / (secDur + 1.5)) : 1, Math.max(0, fA)); fade.gain.linearRampToValueAtTime(0, fA + secDur + 1.5) } }
    const D = T.drums
    const kickPat = s.kick2 && D.kick2 ? D.kick2 : D.kick
    const phrase = T.vox[s.vox ?? "A"]
    for (let b = 0; b < s.bars; b++, gb++) {
      const t0 = ts + b * bar
      if (t0 > to + 0.01 || t0 + bar < from - 1) continue
      const ci = Math.floor(gb / T.chordBars) % T.chords.length
      const chord = T.chords[ci]
      const chordStart = gb % T.chordBars === 0
      const lastBars = s.bars - b
      if (on(L, "pad") && chordStart) X.pad(t0, chord.notes, T.chordBars * bar, s.bright)
      if (on(L, "piano") && chordStart) {
        const arp = [...chord.notes, ...chord.notes.map((m) => m + 12)]
        for (let k = 0; k < 16 * T.chordBars; k += 2) X.ep(t0 + k * step, [arp[(k / 2) % arp.length] + 12], step * 3, 0.55, { dest: bus.piano, index: 3, cutoff: 5200, decay: 0.3 })
        X.ep(t0, chord.notes.slice(0, 3).map((m) => m - 12), bar * T.chordBars * 0.95, 0.5, { dest: bus.piano, index: 1.4, cutoff: 2000, decay: 1.2 })
      }
      for (let k = 0; k < 16; k++) {
        const t = t0 + k * step + (k % 2 ? swingOff : 0)
        const hum = (a) => t + (rnd() - 0.5) * a
        const kv = vel(pat(kickPat, b, k))
        if (L.has("kick") && kv) { duckAt(t); if (on(L, "kick")) X.kick(t, kv) }
        if (on(L, "clap")) {
          if (vel(pat(D.clap, b, k))) X.clap(hum(0.004), vel(pat(D.clap, b, k)) * (0.9 + rnd() * 0.1))
          if (D.snare && vel(pat(D.snare, b, k))) X.snare(hum(0.004), vel(pat(D.snare, b, k)))
        }
        if (on(L, "rim") && vel(pat(D.rim, b, k))) X.rim(hum(0.006), vel(pat(D.rim, b, k)) * (0.7 + rnd() * 0.3))
        if (on(L, "hat") && vel(pat(D.hat, b, k))) X.hat(hum(0.005), vel(pat(D.hat, b, k)) * (0.75 + rnd() * 0.25), false)
        if (on(L, "ohat") && vel(pat(D.ohat, b, k))) X.hat(t, vel(pat(D.ohat, b, k)), true)
        if (on(L, "shaker") && vel(pat(D.shaker, b, k))) X.shaker(hum(0.008), vel(pat(D.shaker, b, k)) * (0.6 + rnd() * 0.4))
        if (on(L, "roll") && lastBars <= 2 && (lastBars === 1 || k % 2 === 0)) X.clap(t, 0.35 + (((2 - lastBars) * 16 + k) / 32) * 0.65, bus.roll)
      }
      if (on(L, "sub")) for (const [st, len, iv] of T.bass) X.sub(t0 + st * step + (st % 2 ? swingOff : 0), chord.root + iv, len * step)
      if (on(L, "keys")) for (const [st, len] of T.keys) X.ep(t0 + st * step + (st % 2 ? swingOff : 0), chord.notes, len * step, 0.7, { cutoff: s.keysCut ?? 3200 })
      const inPhrase = (gb % T.voxBars) * 16
      for (const [st, len, m, vw] of phrase) {
        if (st < inPhrase || st >= inPhrase + 16) continue
        const t = t0 + (st - inPhrase) * step + (st % 2 ? swingOff : 0)
        if (on(L, "vox") && !(L.has("stut") && lastBars === 1)) X.vox(t, m, len * step, vw, 0.9)
        if (on(L, "voxLow")) X.vox(t, m - 12, len * step * 1.05, vw === "i" ? "e" : vw, 0.8, bus.voxLow)
      }
      if (on(L, "stut") && lastBars === 1) {
        for (let k = 0; k < 16; k++) {
          const sub = k >= 12 ? 2 : 1
          for (let r = 0; r < sub; r++) X.vox(t0 + k * step + (r * step) / 2, T.stutNote, (step / sub) * 0.7, k % 2 ? "o" : "a", 0.55 + (k / 16) * 0.45, bus.stut)
        }
      }
    }
    ts += secDur
  }
  return ctx.startRendering()
}

function rms(buf) {
  let s = 0, n = 0
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i += 4) { s += d[i] * d[i]; n++ } }
  return 10 * Math.log10(s / n + 1e-12)
}
function peak(buf) {
  let p = 0
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])) }
  return 20 * Math.log10(p + 1e-12)
}

function layout(T) {
  const bar = (60 / T.bpm) * 4
  let t = 0.25
  const starts = T.sections.map((s) => { const a = t; t += s.bars * bar; return a })
  return { bar, starts, end: t }
}

/** Solo each layer over a few bars where it plays and set its bus gain to hit its loudness target. */
window.calibrate = async function (T, TARGET) {
  const { bar, starts } = layout(T)
  const flat = { ...T, sections: T.sections.map((s) => ({ ...s, lp: null, dlp: null, fade: false })) }
  const levels = {}, report = {}
  const drop = T.sections.findIndex((s) => s.name === "drop")
  const brk = T.sections.findIndex((s) => s.name === "break")
  for (const name of Object.keys(TARGET)) {
    let si = T.sections.findIndex((s) => (name === "riser" ? s.riser : name === "impact" ? s.impact : s.layers.includes(name)))
    if (si < 0) continue
    if (!["riser", "roll", "stut", "impact"].includes(name) && T.sections[drop]?.layers.includes(name)) si = drop
    if (["piano", "voxLow", "atmos"].includes(name) && brk >= 0 && T.sections[brk].layers.includes(name)) si = brk
    const s = T.sections[si], s0 = starts[si], s1 = s0 + s.bars * bar
    let from = s0, to = s0 + 4 * bar
    if (name === "riser") { from = s1 - Math.min(4, s.riser) * bar; to = s1 }
    if (name === "roll") { from = s1 - 2 * bar; to = s1 }
    if (name === "stut") { from = s1 - bar; to = s1 }
    if (name === "impact") { from = s0; to = s0 + 2 * bar }
    const buf = await render(flat, { solo: name, from, to })
    const n = Math.floor((to - from) * 44100)
    let sum = 0
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i += 2) sum += d[i] * d[i] }
    const db = 10 * Math.log10(sum / n + 1e-12)
    levels[name] = Math.pow(10, (TARGET[name] - db) / 20)
    report[name] = Math.round(db)
  }
  return { levels, report }
}

async function masterPass(Lc, Rc) {
  const SR = 44100
  const ctx = new OfflineAudioContext(2, Lc.length, SR)
  const buf = ctx.createBuffer(2, Lc.length, SR)
  buf.copyToChannel(Lc, 0); buf.copyToChannel(Rc, 1)
  const src = ctx.createBufferSource(); src.buffer = buf
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 28
  const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -14; glue.ratio.value = 2; glue.attack.value = 0.025; glue.release.value = 0.25; glue.knee.value = 8
  const pre = ctx.createGain(); pre.gain.value = 1.0
  const clip = ctx.createWaveShaper(); const c = new Float32Array(4096); for (let i = 0; i < c.length; i++) { const x = (i / (c.length - 1)) * 2 - 1; c[i] = Math.tanh(x * 1.15) / Math.tanh(1.15) }; clip.curve = c; clip.oversample = "4x"
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12; lim.knee.value = 0
  src.connect(hp).connect(glue).connect(pre).connect(clip).connect(lim).connect(ctx.destination)
  src.start(0)
  return ctx.startRendering()
}

window.renderWav = async function (T, levels, log) {
  const SR = 44100
  const { bar, end } = layout(T)
  const total = Math.ceil((end + TAIL) * SR)
  const Lc = new Float32Array(total), Rc = new Float32Array(total)
  const edges = [0]
  for (let t = 0.25 + 4 * bar; t < end - 0.01; t += 4 * bar) edges.push(t)
  edges.push(end)
  for (let i = 0; i < edges.length - 1; i++) {
    const from = edges[i], to = edges[i + 1]
    const buf = await render(T, { levels, from, to })
    const off = Math.round(from * SR)
    const l = buf.getChannelData(0), r = buf.getChannelData(1)
    for (let j = 0; j < l.length && off + j < total; j++) { Lc[off + j] += l[j]; Rc[off + j] += r[j] }
  }
  const mixPeak = Math.max(...[Lc, Rc].map((d) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0)))
  const g = Math.min(1.5, 0.7 / mixPeak) // pre-master headroom
  for (let j = 0; j < total; j++) { Lc[j] *= g; Rc[j] *= g }
  const buf = await masterPass(Lc, Rc)
  // trim trailing silence after the fade
  const L = buf.getChannelData(0), R = buf.getChannelData(1)
  let n = buf.length
  while (n > SR && Math.abs(L[n - 1]) < 1e-4 && Math.abs(R[n - 1]) < 1e-4) n--
  n = Math.min(buf.length, n + SR / 2)
  const pk = peak(buf)
  const scale = Math.min(1, 0.95 / Math.pow(10, pk / 20))
  const bytes = new Uint8Array(44 + n * 4)
  const dv = new DataView(bytes.buffer)
  const w = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i) }
  w(0, "RIFF"); dv.setUint32(4, 36 + n * 4, true); w(8, "WAVE"); w(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true)
  dv.setUint32(24, 44100, true); dv.setUint32(28, 44100 * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, n * 4, true)
  for (let i = 0, o = 44; i < n; i++, o += 4) {
    dv.setInt16(o, Math.max(-1, Math.min(1, L[i] * scale)) * 32767, true)
    dv.setInt16(o + 2, Math.max(-1, Math.min(1, R[i] * scale)) * 32767, true)
  }
  let str = ""
  for (let i = 0; i < bytes.length; i += 0x8000) str += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return { b64: btoa(str), seconds: n / SR, peakDb: pk, chunks: edges.length - 1, mixPeak }
}
