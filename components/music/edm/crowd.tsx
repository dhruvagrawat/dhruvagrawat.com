"use client"

import { useEffect, useRef, useState } from "react"
import type { DJEngine } from "./engine"

/**
 * The dance floor: stage with an LED wall, moving beams and lasers, a crowd that dances to
 * whatever the decks play, and cars with underglow parked at the edges.
 * Click the crowd to make people jump (and cheer); click a car to flash its lights and honk.
 */

type Person = { x: number; row: number; phase: number; hue: number; arms: number; armsTarget: number; jump: number; phone: boolean; h: number }
type Car = { x: number; row: number; color: string; glow: string; flip: boolean; bounce: number; flash: number; hop: boolean }
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

const ROWS = 3

export function Crowd({ engine, running }: { engine: () => DJEngine | null; running: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hype, setHype] = useState(0)
  const [shout, setShout] = useState<string | null>(null)
  const state = useRef({
    people: [] as Person[],
    cars: [] as Car[],
    particles: [] as Particle[],
    mouse: { x: -1, y: -1 },
    kick: 0,
    drop: 0,
    laser: 0,
    flash: 0,
    hype: 0,
    w: 0,
    h: 0,
  })

  // build the crowd once we know the width
  const build = (w: number) => {
    const s = state.current
    const people: Person[] = []
    for (let row = 0; row < ROWS; row++) {
      const n = Math.round((w / (26 - row * 4)) * (row === 2 ? 0.8 : 1))
      for (let i = 0; i < n; i++)
        people.push({
          x: (i + Math.random() * 0.8) * (w / n),
          row,
          phase: Math.random() * Math.PI * 2,
          hue: Math.random() < 0.5 ? 290 : 190,
          arms: 0,
          armsTarget: 0,
          jump: 0,
          phone: Math.random() < 0.12,
          h: 0.85 + Math.random() * 0.3,
        })
    }
    s.cars = [
      { x: 0.07, row: 2, color: "#111019", glow: "#ff2bd6", flip: false, bounce: 0, flash: 0, hop: true },
      { x: 0.2, row: 1, color: "#16131f", glow: "#22d3ee", flip: false, bounce: 0, flash: 0, hop: false },
      { x: 0.9, row: 2, color: "#121018", glow: "#a3e635", flip: true, bounce: 0, flash: 0, hop: true },
      { x: 0.78, row: 1, color: "#141120", glow: "#f59e0b", flip: true, bounce: 0, flash: 0, hop: false },
    ]
    // keep a clear parking spot around each car so nobody stands in front of it
    s.people = people.filter(
      (p) => !s.cars.some((c) => p.row >= c.row && Math.abs(p.x - c.x * w) < 60 * (0.62 + c.row * 0.24) + 14 + (p.row - c.row) * 10),
    )
  }

  useEffect(() => {
    const cv = canvas.current!
    const ctx = cv.getContext("2d")!
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
    const resize = () => {
      const r = cv.getBoundingClientRect()
      const dpr = Math.min(2, devicePixelRatio || 1)
      cv.width = Math.round(r.width * dpr)
      cv.height = Math.round(r.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      state.current.w = r.width
      state.current.h = r.height
      build(r.width)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(cv)

    const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.45, s: Math.random() * 1.3 + 0.2, p: Math.random() * 6 }))
    let raf = 0
    let last = performance.now()
    let hypeShown = 0

    const rowY = (row: number, h: number) => h * (0.66 + row * 0.115)
    const rowScale = (row: number) => 0.62 + row * 0.24

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = state.current
      const { w, h } = s
      const eng = engine()
      const lv = eng && running ? eng.levels() : { low: 0, mid: 0, high: 0, spectrum: null as Uint8Array | null }
      const energy = Math.min(1, lv.low * 0.6 + lv.mid * 0.6 + lv.high * 0.4)

      if (eng && running)
        for (const e of eng.drain()) {
          if (e.type === "kick") {
            s.kick = 1
            for (const c of s.cars) if (c.hop) c.bounce = 1
            for (const p of s.people) if (Math.random() < 0.55 + energy * 0.4) p.jump = Math.max(p.jump, 0.5 + Math.random() * 0.5 * (0.4 + energy))
          }
          if (e.type === "drop") {
            s.drop = 1
            s.laser = 1
            if (!reduced) s.flash = 0.5
            s.hype = Math.min(100, s.hype + 18)
            for (const p of s.people) {
              p.armsTarget = 1
              p.jump = 1.2
            }
            burst(w / 2, h * 0.35, 80)
            setShout("DROP!")
          }
          if (e.type === "laser") s.laser = 1
          if (e.type === "horn") {
            s.hype = Math.min(100, s.hype + 8)
            for (const p of s.people) if (Math.random() < 0.6) p.armsTarget = 1
          }
          if (e.type === "cheer") for (const p of s.people) if (Math.random() < 0.8) p.armsTarget = 1
          if (e.type === "bar") for (const p of s.people) p.armsTarget = Math.random() < 0.15 + energy * 0.55 + s.hype / 250 ? 1 : 0
        }
      else for (const p of s.people) p.armsTarget = 0

      s.kick *= Math.pow(0.02, dt)
      s.drop *= Math.pow(0.15, dt)
      s.laser *= Math.pow(0.25, dt)
      s.flash *= Math.pow(0.0005, dt)
      s.hype = Math.max(0, s.hype - dt * (running ? 1.5 : 6))

      /* sky */
      const sky = ctx.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, "#06030d")
      sky.addColorStop(0.55, "#120624")
      sky.addColorStop(1, "#05030a")
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, w, h)
      for (const st of stars) {
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(now / 900 + st.p)
        ctx.fillStyle = "#fff"
        ctx.fillRect(st.x * w, st.y * h, st.s, st.s)
      }
      ctx.globalAlpha = 1

      /* stage */
      const sw = Math.min(560, w * 0.62)
      const sx = w / 2 - sw / 2
      const sy = h * 0.12
      const sh = h * 0.36
      // LED wall with the live spectrum
      ctx.fillStyle = "#0b0717"
      ctx.fillRect(sx, sy, sw, sh)
      const bars = 48
      for (let i = 0; i < bars; i++) {
        const v = lv.spectrum ? lv.spectrum[Math.floor(2 + i * 3.6)] / 255 : 0.04 + 0.03 * Math.sin(now / 600 + i / 3)
        const bh = v * sh * 0.9
        const hue = 280 - (i / bars) * 110 + s.drop * 60
        ctx.fillStyle = `hsla(${hue}, 95%, ${55 + v * 15}%, ${0.35 + v * 0.65})`
        ctx.fillRect(sx + (i * sw) / bars + 1, sy + sh - bh, sw / bars - 2, bh)
      }
      // grid over the LED wall
      ctx.strokeStyle = "rgba(0,0,0,.35)"
      ctx.lineWidth = 1
      for (let y = sy; y < sy + sh; y += 4) {
        ctx.beginPath()
        ctx.moveTo(sx, y)
        ctx.lineTo(sx + sw, y)
        ctx.stroke()
      }
      // truss
      ctx.fillStyle = "#1b1530"
      ctx.fillRect(sx - 20, sy - 14, sw + 40, 10)
      ctx.fillRect(sx - 20, sy - 14, 8, sh + 60)
      ctx.fillRect(sx + sw + 12, sy - 14, 8, sh + 60)
      // DJ booth + DJ
      const bw = 140
      const by = sy + sh + 4
      ctx.fillStyle = "#0e0a1a"
      ctx.fillRect(w / 2 - bw / 2, by - 6, bw, 30)
      ctx.fillStyle = `hsla(${(now / 20) % 360}, 90%, 60%, .9)`
      ctx.fillRect(w / 2 - bw / 2, by - 6, bw, 3)
      const djBob = running ? Math.abs(Math.sin((eng ? eng.barPhase() : 0) * Math.PI * 4)) * 4 : 0
      ctx.fillStyle = "#05030a"
      ctx.beginPath()
      ctx.arc(w / 2, by - 30 + djBob, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillRect(w / 2 - 12, by - 20 + djBob, 24, 18)
      // headphones
      ctx.strokeStyle = "#ff2bd6"
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(w / 2, by - 31 + djBob, 11, Math.PI, 0)
      ctx.stroke()
      if (running && s.hype > 40) {
        // DJ hands up when it's going off
        ctx.strokeStyle = "#05030a"
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(w / 2 - 10, by - 16 + djBob)
        ctx.lineTo(w / 2 - 22, by - 44 + djBob)
        ctx.moveTo(w / 2 + 10, by - 16 + djBob)
        ctx.lineTo(w / 2 + 22, by - 44 + djBob)
        ctx.stroke()
      }

      /* beams */
      ctx.globalCompositeOperation = "lighter"
      const beams = 6
      for (let i = 0; i < beams; i++) {
        const ox = sx + (i + 0.5) * (sw / beams)
        const oy = sy - 10
        const ang = Math.PI / 2 + Math.sin(now / (1300 + i * 170) + i) * (0.55 + s.drop * 0.3)
        const len = h * 1.1
        const spread = 0.07
        const hue = (i % 2 ? 300 : 190) + s.drop * 40
        const alpha = running ? 0.05 + lv.mid * 0.16 + s.kick * 0.07 : 0.035
        const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len)
        g.addColorStop(0, `hsla(${hue},100%,70%,${alpha * 2.2})`)
        g.addColorStop(1, `hsla(${hue},100%,60%,0)`)
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(ox, oy)
        ctx.lineTo(ox + Math.cos(ang - spread) * len, oy + Math.sin(ang - spread) * len)
        ctx.lineTo(ox + Math.cos(ang + spread) * len, oy + Math.sin(ang + spread) * len)
        ctx.closePath()
        ctx.fill()
      }
      // follow-spot on the mouse
      if (s.mouse.x >= 0) {
        const g = ctx.createRadialGradient(s.mouse.x, s.mouse.y, 0, s.mouse.x, s.mouse.y, 90)
        g.addColorStop(0, "rgba(255,255,255,.14)")
        g.addColorStop(1, "rgba(255,255,255,0)")
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(s.mouse.x, s.mouse.y, 90, 0, Math.PI * 2)
        ctx.fill()
      }
      // lasers on drops and laser pads
      if (s.laser > 0.05) {
        const n = 14
        for (let i = 0; i < n; i++) {
          const a = Math.PI * (0.15 + (0.7 * i) / (n - 1)) + Math.sin(now / 160 + i) * 0.03
          ctx.strokeStyle = `hsla(${i % 2 ? 120 : 300},100%,60%,${s.laser * 0.8})`
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.moveTo(w / 2, sy + sh * 0.5)
          ctx.lineTo(w / 2 + Math.cos(a) * w, sy + sh * 0.5 + Math.sin(a) * w)
          ctx.stroke()
        }
      }
      ctx.globalCompositeOperation = "source-over"

      /* cars and crowd, back row first */
      for (let row = 0; row < ROWS; row++) {
        for (const c of s.cars) if (c.row === row) drawCar(c, rowY(row, h), rowScale(row), lv.low, now, dt)
        const sc = rowScale(row)
        const baseY = rowY(row, h)
        for (const p of s.people) {
          if (p.row !== row) continue
          const sway = Math.sin(now / 520 + p.phase) * (running ? 2.5 : 1.2) * sc
          p.jump *= Math.pow(0.012, dt)
          p.arms += (p.armsTarget - p.arms) * Math.min(1, dt * 6)
          const y = baseY - p.jump * 14 * sc
          drawPerson(p, p.x + sway, y, sc, row, now)
        }
      }

      /* particles */
      for (const q of s.particles) {
        q.vy += 380 * dt
        q.x += q.vx * dt
        q.y += q.vy * dt
        q.life -= dt
        ctx.globalAlpha = Math.max(0, Math.min(1, q.life))
        ctx.fillStyle = q.color
        ctx.fillRect(q.x, q.y, q.size, q.size * 0.6)
      }
      ctx.globalAlpha = 1
      s.particles = s.particles.filter((q) => q.life > 0 && q.y < h + 20)

      /* haze + strobe */
      const haze = ctx.createLinearGradient(0, h * 0.5, 0, h)
      haze.addColorStop(0, "rgba(120,40,200,0)")
      haze.addColorStop(1, `rgba(120,40,200,${0.1 + s.kick * 0.08})`)
      ctx.fillStyle = haze
      ctx.fillRect(0, h * 0.5, w, h * 0.5)
      if (s.flash > 0.02) {
        ctx.fillStyle = `rgba(255,255,255,${Math.min(0.35, s.flash)})`
        ctx.fillRect(0, 0, w, h)
      }

      if (Math.abs(s.hype - hypeShown) > 0.8) {
        hypeShown = s.hype
        setHype(Math.round(s.hype))
      }
      raf = requestAnimationFrame(loop)
    }

    function drawPerson(p: Person, x: number, y: number, sc: number, row: number, now: number) {
      const body = "#07040d"
      const rim = `hsla(${p.hue}, 100%, ${row === 2 ? 62 : 55}%, ${0.5 + row * 0.15})`
      const hh = 34 * sc * p.h
      ctx.fillStyle = body
      // torso
      ctx.beginPath()
      ctx.roundRect(x - 7 * sc, y - hh, 14 * sc, hh + 40, 6 * sc)
      ctx.fill()
      // head
      ctx.beginPath()
      ctx.arc(x, y - hh - 7 * sc, 7 * sc, 0, Math.PI * 2)
      ctx.fill()
      // rim light from the stage
      ctx.strokeStyle = rim
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(x, y - hh - 7 * sc, 7 * sc, Math.PI * 1.1, Math.PI * 1.9)
      ctx.stroke()
      // arms: down by the sides → up in the air
      const up = p.arms
      ctx.strokeStyle = body
      ctx.lineWidth = 4 * sc
      ctx.lineCap = "round"
      const wave = Math.sin(now / 260 + p.phase) * 4 * sc * up
      for (const side of [-1, 1]) {
        const sxp = x + side * 6 * sc
        const syp = y - hh + 4 * sc
        const hx = sxp + side * (10 - up * 4) * sc + wave
        const hy = syp + (14 - up * 44) * sc
        ctx.beginPath()
        ctx.moveTo(sxp, syp)
        ctx.lineTo(hx, hy)
        ctx.stroke()
        if (up > 0.6 && side === 1) {
          ctx.strokeStyle = rim
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(sxp + 1, syp)
          ctx.lineTo(hx + 1, hy)
          ctx.stroke()
          ctx.strokeStyle = body
          ctx.lineWidth = 4 * sc
        }
        if (p.phone && side === 1 && up > 0.5) {
          ctx.fillStyle = `rgba(255,255,240,${0.6 + 0.3 * Math.sin(now / 300 + p.phase)})`
          ctx.fillRect(hx - 2 * sc, hy - 5 * sc, 4 * sc, 6 * sc)
          ctx.fillStyle = body
        }
      }
    }

    function drawCar(c: Car, baseY: number, sc: number, low: number, now: number, dt: number) {
      const { w } = state.current
      c.bounce *= Math.pow(0.004, dt)
      c.flash *= Math.pow(0.05, dt)
      const len = 120 * sc
      const x = c.x * w - len / 2
      const y = baseY + 6 * sc - c.bounce * 9 * sc
      const dir = c.flip ? -1 : 1
      ctx.save()
      ctx.translate(x + len / 2, 0)
      ctx.scale(dir, 1)
      ctx.translate(-len / 2, 0)
      // underglow
      ctx.globalCompositeOperation = "lighter"
      const glow = ctx.createRadialGradient(len / 2, baseY + 22 * sc, 2, len / 2, baseY + 22 * sc, len * 0.75)
      glow.addColorStop(0, c.glow + Math.round(110 + low * 140).toString(16).padStart(2, "0").slice(0, 2))
      glow.addColorStop(1, c.glow + "00")
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.ellipse(len / 2, baseY + 22 * sc, len * 0.75, 12 * sc, 0, 0, Math.PI * 2)
      ctx.fill()
      // headlight beam
      const hl = 0.18 + c.flash * 0.6 + low * 0.1
      const beam = ctx.createLinearGradient(len, y, len + 160 * sc, y)
      beam.addColorStop(0, `rgba(255,250,220,${hl})`)
      beam.addColorStop(1, "rgba(255,250,220,0)")
      ctx.fillStyle = beam
      ctx.beginPath()
      ctx.moveTo(len - 4 * sc, y - 4 * sc)
      ctx.lineTo(len + 170 * sc, y - 30 * sc)
      ctx.lineTo(len + 170 * sc, y + 22 * sc)
      ctx.closePath()
      ctx.fill()
      ctx.globalCompositeOperation = "source-over"
      // body
      ctx.fillStyle = c.color
      ctx.beginPath()
      ctx.moveTo(0, y + 6 * sc)
      ctx.lineTo(4 * sc, y - 8 * sc)
      ctx.lineTo(30 * sc, y - 12 * sc)
      ctx.lineTo(48 * sc, y - 28 * sc)
      ctx.lineTo(86 * sc, y - 28 * sc)
      ctx.lineTo(104 * sc, y - 12 * sc)
      ctx.lineTo(len, y - 8 * sc)
      ctx.lineTo(len, y + 6 * sc)
      ctx.closePath()
      ctx.fill()
      // windows catch the stage light
      ctx.fillStyle = `hsla(${(now / 30) % 360}, 70%, 55%, .25)`
      ctx.beginPath()
      ctx.moveTo(52 * sc, y - 25 * sc)
      ctx.lineTo(84 * sc, y - 25 * sc)
      ctx.lineTo(98 * sc, y - 13 * sc)
      ctx.lineTo(38 * sc, y - 13 * sc)
      ctx.closePath()
      ctx.fill()
      // neon trim line
      ctx.strokeStyle = c.glow
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(6 * sc, y - 2 * sc)
      ctx.lineTo(len - 4 * sc, y - 2 * sc)
      ctx.stroke()
      // lights
      ctx.fillStyle = `rgba(255,250,220,${0.7 + c.flash * 0.3})`
      ctx.fillRect(len - 5 * sc, y - 7 * sc, 5 * sc, 4 * sc)
      ctx.fillStyle = "#ff2244"
      ctx.fillRect(0, y - 6 * sc, 4 * sc, 4 * sc)
      // wheels (stay on the ground while the body hops)
      ctx.fillStyle = "#020104"
      for (const wx of [24, 96]) {
        ctx.beginPath()
        ctx.arc(wx * sc, baseY + 12 * sc, 11 * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = c.glow
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(wx * sc, baseY + 12 * sc, 6 * sc, now / 120, now / 120 + 4)
        ctx.stroke()
      }
      ctx.restore()
    }

    function burst(x: number, y: number, n: number) {
      const colors = ["#ff2bd6", "#22d3ee", "#a3e635", "#facc15", "#ffffff", "#a78bfa"]
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2
        const v = 120 + Math.random() * 320
        state.current.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 220, life: 1.4 + Math.random(), color: colors[i % colors.length], size: 3 + Math.random() * 4 })
      }
    }

    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      state.current.mouse = { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const onLeave = () => (state.current.mouse = { x: -1, y: -1 })
    const onClick = (e: PointerEvent) => {
      const s = state.current
      const r = cv.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      // a car?
      for (let row = ROWS - 1; row >= 0; row--)
        for (const c of s.cars) {
          if (c.row !== row) continue
          const sc = rowScale(row)
          const len = 120 * sc
          const cx = c.x * s.w
          const cy = rowY(row, s.h)
          if (Math.abs(x - cx) < len / 2 && y > cy - 32 * sc && y < cy + 24 * sc) {
            c.flash = 1
            c.bounce = 1.4
            engine()?.pad("horn")
            return
          }
        }
      burst(x, y, 40)
      s.hype = Math.min(100, s.hype + 6)
      let cheered = false
      for (const p of s.people) {
        const d = Math.abs(p.x - x)
        if (d < 140) {
          p.jump = Math.max(p.jump, 1.3 - d / 140)
          p.armsTarget = 1
          cheered = true
        }
      }
      if (cheered && Math.random() < 0.5) engine()?.pad("cheer")
    }
    cv.addEventListener("pointermove", onMove)
    cv.addEventListener("pointerleave", onLeave)
    cv.addEventListener("pointerdown", onClick)
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      cv.removeEventListener("pointermove", onMove)
      cv.removeEventListener("pointerleave", onLeave)
      cv.removeEventListener("pointerdown", onClick)
    }
  }, [engine, running])

  useEffect(() => {
    if (!shout) return
    const t = setTimeout(() => setShout(null), 1400)
    return () => clearTimeout(t)
  }, [shout])

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-black">
      <canvas ref={canvas} className="block h-[420px] w-full cursor-pointer sm:h-[480px]" aria-label="An animated festival crowd that dances to the decks. Click it to hype the crowd, click a car to honk." role="img" />
      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/70">Hype</span>
        <div className="h-2 w-40 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-[width] duration-150"
            style={{ width: `${hype}%`, background: "linear-gradient(90deg,#22d3ee,#ff2bd6,#facc15)", boxShadow: "0 0 12px #ff2bd6" }}
          />
        </div>
      </div>
      <p className="pointer-events-none absolute bottom-3 right-4 font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
        {running ? "Click the crowd · click a car to honk" : "The crowd is waiting for the DJ"}
      </p>
      {shout && (
        <p className="edm-shout pointer-events-none absolute inset-x-0 top-[38%] text-center text-6xl font-black uppercase tracking-tight text-white sm:text-8xl">
          {shout}
        </p>
      )}
    </div>
  )
}
