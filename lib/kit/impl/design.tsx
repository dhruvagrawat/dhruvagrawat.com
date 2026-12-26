"use client"

import { useEffect, useMemo, useState } from "react"
import { Lock, Unlock, RefreshCw } from "lucide-react"
import { Btn, CopyBtn, Panel, Table, field, kicker } from "@/components/kit/ui"
import { cn } from "@/lib/utils"
import type { CalcSpec, CanvasSpec, CssSpec, FileSpec, ImageSpec, Opt, Result, SpecMap, TextSpec, Vals } from "../types"
import { CVD, contrast, hex, hslToRgb, mix, oklchToRgb, parseColor, rgbToCmyk, rgbToHsl, rgbToOklch, scale, simulate, textOn, type RGB } from "../color"
import { lorem } from "../mock"
import { num } from "./calc"


const N = (key: string, label: string, def: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "number", def, ...extra }) as Opt
const R = (key: string, label: string, def: number, min: number, max: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "range", def, min, max, ...extra }) as Opt
const C = (key: string, label: string, def: string): Opt => ({ key, label, type: "color", def })
const calc = (fields: Opt[], run: (v: Vals) => Result): CalcSpec => ({ type: "calc", fields, run })
const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()).replace(/^webkit/, "-webkit")
const toCss = (sel: string, st: Record<string, any>) => `${sel} {\n${Object.entries(st).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `  ${kebab(k)}: ${typeof v === "number" && !/opacity|zIndex|fontWeight|lineHeight/.test(k) ? v + "px" : v};`).join("\n")}\n}`
const rgba = (h: string, a: number) => {
  const c = parseColor(h) ?? [0, 0, 0]
  return `rgba(${c.join(", ")}, ${+a.toFixed(2)})`
}
function css(opts: Opt[], style: (o: Vals) => Record<string, any>, extra: Partial<CssSpec> = {}, sel = ".box"): CssSpec {
  return { type: "css", opts, style, css: (o) => toCss(sel, style(o)), ...extra }
}
const box = { width: 220, height: 220 }
const stageBg = (o: Vals) => ({ background: o.stage ?? "#f3efe6" })

/* ── colour tools ────────────────────────────────────────────────────────── */
function ColorTools() {
  const [input, setInput] = useState("#c2410c")
  const c = parseColor(input) ?? [194, 65, 12]
  const [h, s, l] = rgbToHsl(c)
  const [L, Ch, H] = rgbToOklch(c)
  const rows: [string, string][] = [
    ["HEX", hex(c).toUpperCase()],
    ["RGB", `rgb(${c.join(", ")})`],
    ["HSL", `hsl(${h}, ${s}%, ${l}%)`],
    ["OKLCH", `oklch(${(L * 100).toFixed(1)}% ${Ch.toFixed(3)} ${H.toFixed(1)})`],
    ["CMYK", `cmyk(${rgbToCmyk(c).join("%, ")}%)`],
    ["Contrast on white", `${contrast(c, [255, 255, 255]).toFixed(2)} : 1`],
    ["Contrast on black", `${contrast(c, [0, 0, 0]).toFixed(2)} : 1`],
  ]
  const harm: [string, number[]][] = [["Complementary", [180]], ["Analogous", [-30, 30]], ["Triadic", [120, 240]], ["Split complementary", [150, 210]], ["Tetradic", [90, 180, 270]]]
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <Panel title="Colour">
        <div className="h-36 rounded-xl border" style={{ background: hex(c) }} />
        <div className="mt-3 flex gap-2">
          <input type="color" value={hex(c)} onChange={(e) => setInput(e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border bg-background p-1" />
          <input className={cn(field, "font-mono")} value={input} onChange={(e) => setInput(e.target.value)} placeholder="#hex, rgb(), hsl()" />
        </div>
        <div className="mt-4 space-y-1.5">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{k}</span>
              <button type="button" className="font-mono text-xs hover:text-primary" onClick={() => navigator.clipboard.writeText(v)} title="Copy">{v}</button>
            </div>
          ))}
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title="Shades (50 to 950)">
          <Swatches list={scale(c).map(([n, x]) => [String(n), x])} />
        </Panel>
        <Panel title="Tints and shades">
          <Swatches list={[...Array(11)].map((_, i) => [`${i * 10}%`, hex(i <= 5 ? mix([255, 255, 255], c, i / 5) : mix(c, [0, 0, 0], (i - 5) / 6))])} />
        </Panel>
        <Panel title="Harmonies">
          <div className="space-y-3">
            {harm.map(([n, offs]) => (
              <div key={n}>
                <p className={kicker}>{n}</p>
                <div className="mt-1"><Swatches list={[[`base`, hex(c)], ...offs.map((d) => [`${d > 0 ? "+" : ""}${d}°`, hex(hslToRgb((h + d + 360) % 360, s, l))] as [string, string])]} /></div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  )
}
function Swatches({ list }: { list: [string, string][] }) {
  return (
    <div className="flex overflow-hidden rounded-xl border">
      {list.map(([label, x], i) => (
        <button key={i} type="button" title={`Copy ${x}`} onClick={() => navigator.clipboard.writeText(x)} className="flex h-16 flex-1 flex-col items-center justify-end pb-1.5 font-mono text-[10px] transition hover:flex-[1.6]" style={{ background: x, color: textOn(parseColor(x)!) }}>
          <span>{label}</span>
          <span className="opacity-80">{x.toUpperCase()}</span>
        </button>
      ))}
    </div>
  )
}

function PaletteGen() {
  const [mode, setMode] = useState("random")
  const [cols, setCols] = useState<{ c: string; lock: boolean }[]>(() => Array.from({ length: 5 }, (_, i) => ({ c: ["#264653", "#2a9d8f", "#e9c46a", "#f4a261", "#e76f51"][i], lock: false })))
  const gen = () => {
    const base = Math.random() * 360
    setCols((cs) => cs.map((x, i) => {
      if (x.lock) return x
      let h = base
      let s = 55 + Math.random() * 30
      let l = 30 + Math.random() * 45
      if (mode === "random") h = Math.random() * 360
      if (mode === "analogous") h = base + (i - 2) * 22
      if (mode === "mono") (l = 18 + i * 16), (s = 60)
      if (mode === "triadic") h = base + (i % 3) * 120
      if (mode === "complementary") h = base + (i % 2) * 180
      if (mode === "pastel") (h = Math.random() * 360), (s = 60 + Math.random() * 20), (l = 80 + Math.random() * 8)
      if (mode === "earth") (h = 20 + Math.random() * 60), (s = 25 + Math.random() * 30), (l = 25 + Math.random() * 50)
      return { c: hex(hslToRgb(((h % 360) + 360) % 360, s, l)), lock: false }
    }))
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault()
        gen()
      }
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  })
  const cssVars = `:root {\n${cols.map((x, i) => `  --color-${i + 1}: ${x.c};`).join("\n")}\n}`
  const tw = `colors: {\n  palette: {\n${cols.map((x, i) => `    ${(i + 1) * 100}: "${x.c}",`).join("\n")}\n  },\n}`
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className={cn(field, "w-auto")} value={mode} onChange={(e) => setMode(e.target.value)}>
          {["random", "analogous", "mono", "triadic", "complementary", "pastel", "earth"].map((m) => <option key={m}>{m}</option>)}
        </select>
        <Btn onClick={gen}><RefreshCw className="size-4" /> Generate</Btn>
        <span className="text-xs text-muted-foreground">or press the space bar · lock colours you like</span>
      </div>
      <div className="flex h-72 overflow-hidden rounded-2xl border">
        {cols.map((x, i) => (
          <div key={i} className="group flex flex-1 flex-col items-center justify-end gap-2 pb-4" style={{ background: x.c, color: textOn(parseColor(x.c)!) }}>
            <input type="color" value={x.c} onChange={(e) => setCols(cols.map((y, j) => (j === i ? { ...y, c: e.target.value } : y)))} className="size-8 cursor-pointer rounded-full border-0 bg-transparent opacity-0 group-hover:opacity-100" aria-label="Edit colour" />
            <button type="button" onClick={() => setCols(cols.map((y, j) => (j === i ? { ...y, lock: !y.lock } : y)))} aria-label="Lock colour">
              {x.lock ? <Lock className="size-4" /> : <Unlock className="size-4 opacity-50 group-hover:opacity-100" />}
            </button>
            <button type="button" className="font-mono text-sm" onClick={() => navigator.clipboard.writeText(x.c)}>{x.c.toUpperCase()}</button>
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="CSS variables" action={<CopyBtn text={cssVars} />}><pre className="font-mono text-xs">{cssVars}</pre></Panel>
        <Panel title="Tailwind" action={<CopyBtn text={tw} />}><pre className="font-mono text-xs">{tw}</pre></Panel>
      </div>
    </div>
  )
}

function Contrast() {
  const [fg, setFg] = useState("#57534e")
  const [bg, setBg] = useState("#faf7f2")
  const f = parseColor(fg) ?? [0, 0, 0]
  const b = parseColor(bg) ?? [255, 255, 255]
  const r = contrast(f, b)
  const checks: [string, number][] = [["AA normal text", 4.5], ["AA large text", 3], ["AAA normal text", 7], ["AAA large text", 4.5], ["UI components", 3]]
  // suggest: darken/lighten fg in OKLCH until AA passes
  const fix = useMemo(() => {
    if (r >= 4.5) return null
    const [L, Cc, H] = rgbToOklch(f)
    const darker = rgbToOklch(b)[0] > 0.5
    for (let k = 0; k <= 100; k++) {
      const c2 = oklchToRgb(Math.max(0, Math.min(1, L + (darker ? -k : k) / 100)), Cc, H)
      if (contrast(c2, b) >= 4.5) return hex(c2)
    }
    return null
  }, [f, b, r])
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Colours">
        {[["Text", fg, setFg], ["Background", bg, setBg]].map(([l, v, set]) => (
          <label key={l as string} className="mb-3 block">
            <span className={kicker}>{l as string}</span>
            <div className="mt-1 flex gap-2">
              <input type="color" value={hex(parseColor(v as string) ?? [0, 0, 0])} onChange={(e) => (set as (x: string) => void)(e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border bg-background p-1" />
              <input className={cn(field, "font-mono")} value={v as string} onChange={(e) => (set as (x: string) => void)(e.target.value)} />
            </div>
          </label>
        ))}
        <Btn variant="ghost" onClick={() => (setFg(bg), setBg(fg))}>Swap</Btn>
        <div className="mt-5 text-center">
          <p className="font-display text-6xl tabular-nums">{r.toFixed(2)}<span className="text-2xl text-muted-foreground"> : 1</span></p>
        </div>
        <ul className="mt-4 space-y-1.5">
          {checks.map(([n, t]) => (
            <li key={n} className="flex justify-between text-sm">
              <span>{n} <span className="text-muted-foreground">({t}:1)</span></span>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", r >= t ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-red-500/15 text-red-700 dark:text-red-300")}>{r >= t ? "Pass" : "Fail"}</span>
            </li>
          ))}
        </ul>
        {fix && (
          <p className="mt-4 text-sm">
            Closest passing text colour: <button type="button" onClick={() => setFg(fix)} className="rounded-md border px-1.5 font-mono" style={{ color: fix, background: bg }}>{fix}</button> (click to use)
          </p>
        )}
      </Panel>
      <Panel title="Preview">
        <div className="space-y-3 rounded-xl border p-6" style={{ background: bg, color: fg }}>
          <p style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1 }}>Large heading text</p>
          <p style={{ fontSize: 18 }}>Large body text at 18px is easier to read with lower contrast.</p>
          <p style={{ fontSize: 14 }}>Normal 14px text needs at least 4.5:1 to pass WCAG AA. The quick brown fox jumps over the lazy dog.</p>
          <span className="inline-block rounded-lg border-2 px-3 py-1.5 text-sm font-medium" style={{ borderColor: fg }}>Button</span>
        </div>
      </Panel>
    </div>
  )
}

function TypeScale() {
  const [base, setBase] = useState(16)
  const [ratio, setRatio] = useState(1.25)
  const [font, setFont] = useState("serif")
  const [text, setText] = useState("The quick brown fox")
  const steps = [-2, -1, 0, 1, 2, 3, 4, 5, 6]
  const names = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl"]
  const sizes = steps.map((s) => base * ratio ** s)
  const out = `:root {\n${sizes.map((s, i) => `  --text-${names[i]}: ${+(s / 16).toFixed(3)}rem; /* ${s.toFixed(1)}px */`).join("\n")}\n}`
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,20rem)_1fr]">
      <Panel title="Scale">
        <div className="space-y-3">
          <label className="block"><span className={kicker}>Base size (px)</span><input type="number" className={cn(field, "mt-1")} value={base} onChange={(e) => setBase(+e.target.value || 16)} /></label>
          <label className="block"><span className={kicker}>Ratio</span>
            <select className={cn(field, "mt-1")} value={ratio} onChange={(e) => setRatio(+e.target.value)}>
              {[[1.067, "Minor second"], [1.125, "Major second"], [1.2, "Minor third"], [1.25, "Major third"], [1.333, "Perfect fourth"], [1.414, "Augmented fourth"], [1.5, "Perfect fifth"], [1.618, "Golden ratio"]].map(([v, n]) => <option key={v} value={v}>{n} ({v})</option>)}
            </select>
          </label>
          <label className="block"><span className={kicker}>Font</span>
            <select className={cn(field, "mt-1")} value={font} onChange={(e) => setFont(e.target.value)}><option value="serif">Serif</option><option value="sans-serif">Sans</option><option value="monospace">Mono</option></select>
          </label>
          <label className="block"><span className={kicker}>Preview text</span><input className={cn(field, "mt-1")} value={text} onChange={(e) => setText(e.target.value)} /></label>
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title="Preview">
          <div className="space-y-2 overflow-hidden">
            {sizes.map((s, i) => (
              <div key={i} className="flex items-baseline gap-4 border-b pb-2 last:border-0">
                <span className="w-24 shrink-0 font-mono text-[10px] text-muted-foreground">{names[i]} · {s.toFixed(1)}px</span>
                <span className="truncate leading-tight" style={{ fontSize: s, fontFamily: font }}>{text}</span>
              </div>
            )).reverse()}
          </div>
        </Panel>
        <Panel title="CSS" action={<CopyBtn text={out} />}><pre className="font-mono text-xs">{out}</pre></Panel>
      </div>
    </div>
  )
}

const PAIRS: [string, string, string][] = [
  ["Playfair Display", "Source Sans 3", "Editorial, classic"], ["Fraunces", "Inter", "Warm and modern"], ["DM Serif Display", "DM Sans", "Clean magazine"], ["Space Grotesk", "Space Mono", "Techy"],
  ["Cormorant Garamond", "Proza Libre", "Elegant"], ["Archivo Black", "Archivo", "Bold and punchy"], ["Libre Baskerville", "Montserrat", "Trustworthy"], ["Syne", "Manrope", "Creative studio"],
  ["Bricolage Grotesque", "Instrument Sans", "Friendly startup"], ["Instrument Serif", "Geist", "Minimal portfolio"], ["Lora", "Merriweather Sans", "Bookish"], ["Bebas Neue", "Open Sans", "Posters and sport"],
  ["Abril Fatface", "Poppins", "Fashion"], ["Merriweather", "Lato", "News and blogs"], ["Oswald", "Roboto", "Dashboard"], ["Unbounded", "Work Sans", "Playful"],
]
function FontPairing() {
  const [head, setHead] = useState("Good design is as little design as possible")
  const [body, setBody] = useState("Pairing a characterful heading font with a calm body font gives pages personality without hurting readability. Try each pair with your own words.")
  useEffect(() => {
    const fams = [...new Set(PAIRS.flatMap(([a, b]) => [a, b]))].filter((f) => f !== "Geist")
    const id = "kit-font-pairs"
    if (document.getElementById(id)) return
    const l = document.createElement("link")
    l.id = id
    l.rel = "stylesheet"
    l.href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f.replace(/ /g, "+")}:wght@400;700`).join("&")}&display=swap`
    document.head.appendChild(l)
  }, [])
  return (
    <div className="space-y-4">
      <Panel>
        <div className="grid gap-3 md:grid-cols-2">
          <input className={field} value={head} onChange={(e) => setHead(e.target.value)} />
          <input className={field} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2">
        {PAIRS.map(([h, b, mood]) => {
          const snippet = `font-family: "${h}", serif; /* headings */\nfont-family: "${b}", sans-serif; /* body */`
          return (
            <div key={h} className="rounded-2xl border bg-card p-6">
              <div className="flex items-start justify-between gap-2">
                <p className={kicker}>{h} + {b} · {mood}</p>
                <CopyBtn text={snippet} label="CSS" />
              </div>
              <p className="mt-3 text-3xl leading-tight" style={{ fontFamily: `"${h}", serif`, fontWeight: 700 }}>{head}</p>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground" style={{ fontFamily: `"${b}", sans-serif` }}>{body}</p>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">Previews load the fonts from Google Fonts. Your text stays on this page.</p>
    </div>
  )
}

/* ── font inspector (TTF/OTF name table) ─────────────────────────────────── */
function fontNames(buf: ArrayBuffer): [string, string][] {
  const v = new DataView(buf)
  const sig = v.getUint32(0)
  if (sig !== 0x00010000 && sig !== 0x4f54544f && sig !== 0x74727565) return []
  const n = v.getUint16(4)
  const tables: Record<string, [number, number]> = {}
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16
    tables[String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))] = [v.getUint32(o + 8), v.getUint32(o + 12)]
  }
  const out: [string, string][] = [["Tables", Object.keys(tables).join(", ")]]
  if (tables.maxp) out.push(["Glyphs", String(v.getUint16(tables.maxp[0] + 4))])
  if (tables.head) out.push(["Units per em", String(v.getUint16(tables.head[0] + 18))])
  if (tables.fvar) out.push(["Variable font", "Yes"])
  if (tables.name) {
    const base = tables.name[0]
    const count = v.getUint16(base + 2)
    const str = base + v.getUint16(base + 4)
    const labels: Record<number, string> = { 0: "Copyright", 1: "Family", 2: "Subfamily", 4: "Full name", 5: "Version", 6: "PostScript name", 8: "Manufacturer", 9: "Designer", 11: "Vendor URL", 12: "Designer URL", 13: "License", 14: "License URL" }
    const seen = new Set<number>()
    for (let i = 0; i < count; i++) {
      const r = base + 6 + i * 12
      const pid = v.getUint16(r)
      const nid = v.getUint16(r + 6)
      const len = v.getUint16(r + 8)
      const off = v.getUint16(r + 10)
      if (!labels[nid] || seen.has(nid) || (pid !== 3 && pid !== 0 && pid !== 1)) continue
      const bytes = new Uint8Array(buf, str + off, len)
      let s = ""
      if (pid === 1) s = String.fromCharCode(...bytes)
      else for (let k = 0; k + 1 < len; k += 2) s += String.fromCharCode((bytes[k] << 8) | bytes[k + 1])
      seen.add(nid)
      out.push([labels[nid], s.length > 300 ? s.slice(0, 300) + "…" : s])
    }
  }
  return out
}
function FontInspector() {
  const [fam, setFam] = useState("")
  const [rows, setRows] = useState<[string, string][]>([])
  const [text, setText] = useState("Sphinx of black quartz, judge my vow")
  const [err, setErr] = useState("")
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <Panel title="Font file">
        <input type="file" accept=".ttf,.otf,.woff,.woff2,font/*" className="block w-full text-sm" onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          setErr("")
          const buf = await f.arrayBuffer()
          const name = `kit-font-${Date.now()}`
          try {
            const ff = new FontFace(name, buf)
            await ff.load()
            ;(document.fonts as any).add(ff)
            setFam(name)
          } catch {
            setErr("Your browser couldn't load that font file.")
          }
          const info = fontNames(buf)
          setRows([["File", `${f.name} · ${(f.size / 1024).toFixed(1)} KB`], ...(info.length ? info : [["Details", "Name table is only readable for TTF and OTF files (WOFF is compressed)."] as [string, string]])])
        }} />
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
        <input className={cn(field, "mt-3")} value={text} onChange={(e) => setText(e.target.value)} />
        {rows.length > 0 && <div className="mt-4"><Table head={["Property", "Value"]} rows={rows} /></div>}
      </Panel>
      <Panel title="Preview">
        {fam ? (
          <div style={{ fontFamily: fam }} className="space-y-3">
            {[64, 40, 28, 20, 15, 12].map((s) => <p key={s} style={{ fontSize: s }} className="leading-tight">{text}</p>)}
            <p className="break-all pt-4 text-2xl tracking-wide">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 !@#$%&amp;*()[]{"{}"}?</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Drop in a .ttf, .otf, .woff or .woff2 file to preview it and read its metadata.</p>
        )}
      </Panel>
    </div>
  )
}

/* ── SVG ─────────────────────────────────────────────────────────────────── */
export function optimizeSvg(s: string, o: Vals = { prec: 2 }) {
  let t = s
    .replace(/<\?xml[^>]*\?>/g, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, "")
    .replace(/<title>[\s\S]*?<\/title>/gi, o.keepTitle ? "$&" : "")
    .replace(/<desc>[\s\S]*?<\/desc>/gi, "")
    .replace(/<sodipodi:[^>]*\/>|<sodipodi:[\s\S]*?<\/sodipodi:[^>]*>/g, "")
    .replace(/<inkscape:[\s\S]*?<\/inkscape:[^>]*>/g, "")
    .replace(/\s(?:inkscape|sodipodi|sketch|serif|data-name|xmlns:(?:inkscape|sodipodi|sketch|serif|dc|cc|rdf))(?::[\w-]+)?="[^"]*"/g, "")
    .replace(/\s(?:id)="[^"]*"/g, (m) => (o.keepIds ? m : ""))
    .replace(/\sversion="1\.1"/g, "")
    .replace(/\s(?:xml:space)="[^"]*"/g, "")
    .replace(/<g>\s*<\/g>/g, "")
    .replace(/<defs\s*\/>|<defs>\s*<\/defs>/g, "")
  if (o.prec >= 0) t = t.replace(/(-?\d*\.\d+)/g, (m) => String(+Number(m).toFixed(o.prec)))
  t = t.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").replace(/\s*(\/?>)/g, "$1").trim()
  return t
}
const svgSample = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Created with Inkscape -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="120" height="120" viewBox="0 0 120 120" version="1.1" id="svg1">
  <metadata id="m"><rdf>stuff</rdf></metadata>
  <g id="layer1" inkscape:label="Layer 1">
    <circle id="c1" cx="60.000000" cy="60.000000" r="48.123456" fill="#f97316"/>
    <path id="p1" d="M 38.5000 62.2500 L 54.1230 76.8800 L 83.7500 44.1200" fill="none" stroke="#ffffff" stroke-width="9.000" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`
function SvgTools() {
  const [src, setSrc] = useState(svgSample)
  const opt = optimizeSvg(src)
  const uri = `data:image/svg+xml,${encodeURIComponent(opt).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/%22/g, "'")}`
  const jsx = opt.replace(/([a-z]+)-([a-z])([a-z]*)=/g, (_, a, b, c) => `${a}${b.toUpperCase()}${c}=`).replace(/\bclass=/g, "className=").replace(/<svg/, "<svg {...props}")
  const outs: [string, string][] = [["Optimised SVG", opt], ["Data URI", uri], ["CSS background", `background-image: url("${uri}");`], ["React component", `export function Icon(props) {\n  return (\n    ${jsx}\n  )\n}`], ["Base64 data URI", `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(opt)))}`]]
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="SVG code">
        <textarea rows={14} className={cn(field, "font-mono text-xs")} value={src} onChange={(e) => setSrc(e.target.value)} />
        <div className="mt-3 flex h-48 items-center justify-center rounded-xl border bg-[repeating-conic-gradient(#8881_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-4 [&_svg]:max-h-full [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: /<script|on\w+=/i.test(opt) ? "" : opt }} />
        <p className="mt-2 text-xs text-muted-foreground">{src.length.toLocaleString()} → {opt.length.toLocaleString()} bytes ({src.length ? Math.round((1 - opt.length / src.length) * 100) : 0}% smaller)</p>
      </Panel>
      <div className="space-y-4">
        {outs.map(([t, v]) => (
          <Panel key={t} title={t} action={<CopyBtn text={v} />}>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-xs">{v}</pre>
          </Panel>
        ))}
      </div>
    </div>
  )
}

/* ── canvas backgrounds ─────────────────────────────────────────────────── */
function seeded(seed: number) {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}
const SIZE_OPT: Opt = { key: "size", label: "Size", type: "select", def: "1920x1080", choices: ["1920x1080", "2560x1440", "1080x1080", "1080x1920", "1200x630", "3840x2160", "800x600"] }
const sz = (o: Vals): [number, number] => String(o.size).split("x").map(Number) as [number, number]

const mesh: CanvasSpec = {
  type: "canvas",
  fileName: "mesh-gradient.png",
  opts: [SIZE_OPT, C("c1", "Colour 1", "#ff9a8b"), C("c2", "Colour 2", "#ff6a88"), C("c3", "Colour 3", "#7f7fd5"), C("c4", "Colour 4", "#86fde8"), C("bg", "Base", "#fdf2e9"), N("seed", "Shuffle (seed)", 7), R("blur", "Softness", 60, 10, 100), { key: "grain", label: "Film grain", type: "bool", def: true }],
  size: sz,
  draw: (ctx, o) => {
    const [W, H] = sz(o)
    const rnd = seeded(o.seed)
    ctx.fillStyle = o.bg
    ctx.fillRect(0, 0, W, H)
    for (const c of [o.c1, o.c2, o.c3, o.c4, o.c1, o.c3]) {
      const x = rnd() * W
      const y = rnd() * H
      const r = (Math.max(W, H) * (0.3 + rnd() * 0.4) * o.blur) / 60
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, rgba(c, 0.9))
      g.addColorStop(1, rgba(c, 0))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    if (o.grain) grain(ctx, W, H, 18, o.seed)
  },
}
function grain(ctx: CanvasRenderingContext2D, W: number, H: number, amt: number, seed = 1, mono = true) {
  const d = ctx.getImageData(0, 0, W, H)
  const rnd = seeded(seed * 7919)
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (rnd() - 0.5) * amt * 2
    d.data[i] += n
    d.data[i + 1] += mono ? n : (rnd() - 0.5) * amt * 2
    d.data[i + 2] += mono ? n : (rnd() - 0.5) * amt * 2
  }
  ctx.putImageData(d, 0, 0)
}
const noiseTex: CanvasSpec = {
  type: "canvas",
  fileName: "noise.png",
  opts: [{ key: "size", label: "Tile size", type: "select", def: "256", choices: ["64", "128", "256", "512", "1024"] }, { key: "kind", label: "Type", type: "select", def: "grain", choices: [["grain", "Grain"], ["color", "Colour noise"], ["static", "TV static"], ["perlin", "Soft clouds"]] }, C("bg", "Base colour", "#f3efe6"), R("amt", "Strength", 30, 2, 128), { key: "alpha", label: "Transparent background (overlay)", type: "bool", def: false }, N("seed", "Seed", 3)],
  size: (o) => [+o.size, +o.size],
  draw: (ctx, o) => {
    const S = +o.size
    const rnd = seeded(o.seed)
    const base = parseColor(o.bg) ?? [240, 240, 240]
    const d = ctx.createImageData(S, S)
    let field: number[] | null = null
    if (o.kind === "perlin") {
      // value noise, 3 octaves, tileable
      field = new Array(S * S).fill(0)
      for (const [cells, amp] of [[4, 0.55], [8, 0.3], [16, 0.15]] as [number, number][]) {
        const g = Array.from({ length: cells * cells }, rnd)
        const at = (x: number, y: number) => g[((y % cells) + cells) % cells * cells + (((x % cells) + cells) % cells)]
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const fx = (x / S) * cells
            const fy = (y / S) * cells
            const x0 = Math.floor(fx)
            const y0 = Math.floor(fy)
            const sx = (fx - x0) ** 2 * (3 - 2 * (fx - x0))
            const sy = (fy - y0) ** 2 * (3 - 2 * (fy - y0))
            const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx
            const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
            field[y * S + x] += (top + (bot - top) * sy) * amp
          }
      }
    }
    for (let i = 0, p = 0; i < d.data.length; i += 4, p++) {
      const n = field ? (field[p] - 0.5) * 2 : rnd() * 2 - 1
      if (o.alpha) {
        const v = n > 0 ? 255 : 0
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v
        d.data[i + 3] = Math.abs(n) * o.amt * 2
        continue
      }
      if (o.kind === "static") {
        const v = rnd() * 255
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v
      } else if (o.kind === "color") {
        d.data[i] = base[0] + (rnd() * 2 - 1) * o.amt
        d.data[i + 1] = base[1] + (rnd() * 2 - 1) * o.amt
        d.data[i + 2] = base[2] + (rnd() * 2 - 1) * o.amt
      } else {
        d.data[i] = base[0] + n * o.amt
        d.data[i + 1] = base[1] + n * o.amt
        d.data[i + 2] = base[2] + n * o.amt
      }
      d.data[i + 3] = 255
    }
    ctx.putImageData(d, 0, 0)
  },
}
const pattern: CanvasSpec = {
  type: "canvas",
  fileName: "pattern.png",
  opts: [SIZE_OPT, { key: "kind", label: "Pattern", type: "select", def: "dots", choices: ["dots", "grid", "stripes", "checks", "zigzag", "waves", "triangles", "hexagons", "plus", "circles", "confetti", "memphis"] }, C("fg", "Shape colour", "#c2410c"), C("bg", "Background", "#f6f1e7"), R("scale", "Scale", 40, 8, 160), R("weight", "Line weight", 4, 1, 20), R("rot", "Rotation", 0, 0, 90, { suffix: "°" }), N("seed", "Seed (confetti)", 1)],
  size: sz,
  draw: (ctx, o) => {
    const [W, H] = sz(o)
    ctx.fillStyle = o.bg
    ctx.fillRect(0, 0, W, H)
    const s = o.scale
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.rotate((o.rot * Math.PI) / 180)
    const R = Math.hypot(W, H) / 2 + s
    ctx.fillStyle = ctx.strokeStyle = o.fg
    ctx.lineWidth = o.weight
    ctx.lineCap = "round"
    const rnd = seeded(o.seed)
    const each = (fn: (x: number, y: number, i: number, j: number) => void, dx = s, dy = s) => {
      for (let j = Math.floor(-R / dy); j <= R / dy; j++) for (let i = Math.floor(-R / dx); i <= R / dx; i++) fn(i * dx, j * dy, i, j)
    }
    switch (o.kind) {
      case "dots": each((x, y) => { ctx.beginPath(); ctx.arc(x, y, o.weight, 0, 7); ctx.fill() }); break
      case "grid": ctx.beginPath(); each((x, y) => { ctx.moveTo(x, -R); ctx.lineTo(x, R); ctx.moveTo(-R, y); ctx.lineTo(R, y) }); ctx.stroke(); break
      case "stripes": for (let x = -R; x < R; x += s) ctx.fillRect(x, -R, s / 2, 2 * R); break
      case "checks": each((x, y, i, j) => (i + j) % 2 === 0 && ctx.fillRect(x, y, s, s)); break
      case "plus": each((x, y) => { ctx.beginPath(); ctx.moveTo(x - s / 6, y); ctx.lineTo(x + s / 6, y); ctx.moveTo(x, y - s / 6); ctx.lineTo(x, y + s / 6); ctx.stroke() }); break
      case "circles": each((x, y) => { ctx.beginPath(); ctx.arc(x, y, s / 3, 0, 7); ctx.stroke() }); break
      case "zigzag": for (let y = -R; y < R; y += s / 2) { ctx.beginPath(); for (let x = -R, k = 0; x < R; x += s / 2, k++) ctx.lineTo(x, y + (k % 2 ? s / 4 : 0)); ctx.stroke() } break
      case "waves": for (let y = -R; y < R; y += s / 2) { ctx.beginPath(); for (let x = -R; x < R; x += 4) ctx.lineTo(x, y + Math.sin((x / s) * Math.PI * 2) * s * 0.15); ctx.stroke() } break
      case "triangles": each((x, y, i, j) => { ctx.beginPath(); const ox = j % 2 ? s / 2 : 0; ctx.moveTo(x + ox, y); ctx.lineTo(x + ox + s / 2, y + s * 0.8); ctx.lineTo(x + ox - s / 2, y + s * 0.8); ctx.closePath(); (i + j) % 2 ? ctx.fill() : ctx.stroke() }, s, s * 0.8); break
      case "hexagons": each((x, y, i, j) => { const r = s / 2; const cx = x + (j % 2 ? r * 0.866 : 0); ctx.beginPath(); for (let k = 0; k < 6; k++) ctx.lineTo(cx + r * Math.cos((k * Math.PI) / 3 + Math.PI / 6), y + r * Math.sin((k * Math.PI) / 3 + Math.PI / 6)); ctx.closePath(); ctx.stroke() }, s * 0.866, s * 0.75); break
      case "confetti": case "memphis": {
        const n = Math.round(((2 * R) ** 2 / (s * s)) * 0.6)
        const cols = o.kind === "memphis" ? [o.fg, "#2563eb", "#facc15", "#ec4899", "#10b981"] : [o.fg]
        for (let k = 0; k < n; k++) {
          const x = (rnd() * 2 - 1) * R
          const y = (rnd() * 2 - 1) * R
          ctx.fillStyle = ctx.strokeStyle = cols[Math.floor(rnd() * cols.length)]
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(rnd() * 6.28)
          const t = rnd()
          if (t < 0.3) ctx.fillRect(-s / 6, -s / 16, s / 3, s / 8)
          else if (t < 0.55) { ctx.beginPath(); ctx.arc(0, 0, s / 10, 0, 7); ctx.fill() }
          else if (t < 0.8) { ctx.beginPath(); ctx.moveTo(0, -s / 8); ctx.lineTo(s / 8, s / 8); ctx.lineTo(-s / 8, s / 8); ctx.closePath(); o.kind === "memphis" ? ctx.stroke() : ctx.fill() }
          else { ctx.beginPath(); for (let q = 0; q < 12; q++) ctx.lineTo(q * (s / 30) - s / 5, Math.sin(q) * s / 18); ctx.stroke() }
          ctx.restore()
        }
      }
    }
    ctx.restore()
  },
}
const background: CanvasSpec = {
  type: "canvas",
  fileName: "background.png",
  opts: [SIZE_OPT, { key: "kind", label: "Style", type: "select", def: "linear", choices: [["linear", "Linear gradient"], ["radial", "Radial glow"], ["conic", "Conic"], ["aurora", "Aurora"], ["solid", "Solid"]] }, C("c1", "Colour 1", "#0f172a"), C("c2", "Colour 2", "#7c3aed"), C("c3", "Colour 3", "#f472b6"), R("angle", "Angle", 135, 0, 360, { suffix: "°" }), R("grain", "Grain", 0, 0, 40), { key: "vignette", label: "Vignette", type: "bool", def: false }],
  size: sz,
  draw: (ctx, o) => {
    const [W, H] = sz(o)
    const a = (o.angle * Math.PI) / 180
    const L = (Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a))) / 2
    let g: CanvasGradient | string
    if (o.kind === "linear") g = ctx.createLinearGradient(W / 2 - Math.cos(a) * L, H / 2 - Math.sin(a) * L, W / 2 + Math.cos(a) * L, H / 2 + Math.sin(a) * L)
    else if (o.kind === "radial") g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2)
    else if (o.kind === "conic") g = ctx.createConicGradient(a, W / 2, H / 2)
    else g = o.c1
    if (typeof g !== "string") {
      g.addColorStop(0, o.c1)
      g.addColorStop(0.5, o.c2)
      g.addColorStop(1, o.kind === "conic" ? o.c1 : o.c3)
    }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    if (o.kind === "aurora") {
      ctx.filter = `blur(${Math.round(W / 14)}px)`
      ;[[o.c2, 0.25, 0.3], [o.c3, 0.7, 0.55], [o.c2, 0.5, 0.85]].forEach(([c, x, y]) => {
        ctx.fillStyle = rgba(c as string, 0.75)
        ctx.beginPath()
        ctx.ellipse(W * (x as number), H * (y as number), W * 0.35, H * 0.18, a, 0, 7)
        ctx.fill()
      })
      ctx.filter = "none"
    }
    if (o.vignette) {
      const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2)
      v.addColorStop(0, "rgba(0,0,0,0)")
      v.addColorStop(1, "rgba(0,0,0,.55)")
      ctx.fillStyle = v
      ctx.fillRect(0, 0, W, H)
    }
    if (o.grain) grain(ctx, W, H, o.grain)
  },
}
const placeholder: CanvasSpec = {
  type: "canvas",
  fileName: "placeholder.png",
  opts: [N("w", "Width", 1200, { min: 1, max: 4096 }), N("h", "Height", 630, { min: 1, max: 4096 }), C("bg", "Background", "#e7e5e4"), C("fg", "Text colour", "#78716c"), { key: "text", label: "Text (blank = size)", type: "text", def: "" }, { key: "cross", label: "Diagonal lines", type: "bool", def: false }],
  size: (o) => [Math.max(1, Math.min(4096, o.w || 1)), Math.max(1, Math.min(4096, o.h || 1))],
  draw: (ctx, o) => {
    const W = ctx.canvas.width
    const H = ctx.canvas.height
    ctx.fillStyle = o.bg
    ctx.fillRect(0, 0, W, H)
    if (o.cross) {
      ctx.strokeStyle = o.fg
      ctx.globalAlpha = 0.3
      ctx.lineWidth = Math.max(1, Math.min(W, H) / 300)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(W, H)
      ctx.moveTo(W, 0)
      ctx.lineTo(0, H)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    const t = o.text || `${W} × ${H}`
    let px = Math.min(W, H) / 5
    ctx.font = `600 ${px}px ui-sans-serif, system-ui, sans-serif`
    while (ctx.measureText(t).width > W * 0.85 && px > 6) ctx.font = `600 ${(px -= 2)}px ui-sans-serif, system-ui, sans-serif`
    ctx.fillStyle = o.fg
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(t, W / 2, H / 2)
  },
}

/* ── sprite sheet ────────────────────────────────────────────────────────── */
const sprite: FileSpec = {
  type: "file",
  accept: "image/*",
  multi: true,
  ordered: true,
  live: true,
  opts: [N("cols", "Columns (0 = auto)", 0, { min: 0 }), N("pad", "Padding", 2, { min: 0 }), { key: "prefix", label: "CSS class prefix", type: "text", def: "icon" }],
  run: async (files, o) => {
    if (!files.length) return {}
    const imgs = await Promise.all(files.map(async (f) => ({ name: f.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").toLowerCase(), bmp: await createImageBitmap(f) })))
    const cw = Math.max(...imgs.map((i) => i.bmp.width))
    const ch = Math.max(...imgs.map((i) => i.bmp.height))
    const cols = o.cols > 0 ? o.cols : Math.ceil(Math.sqrt(imgs.length))
    const rows = Math.ceil(imgs.length / cols)
    const c = document.createElement("canvas")
    c.width = cols * (cw + o.pad) - o.pad
    c.height = rows * (ch + o.pad) - o.pad
    const ctx = c.getContext("2d")!
    const cssRules: string[] = [`.${o.prefix} { background-image: url(sprite.png); background-repeat: no-repeat; display: inline-block; }`]
    imgs.forEach((im, k) => {
      const x = (k % cols) * (cw + o.pad)
      const y = Math.floor(k / cols) * (ch + o.pad)
      ctx.drawImage(im.bmp, x, y)
      cssRules.push(`.${o.prefix}-${im.name} { width: ${im.bmp.width}px; height: ${im.bmp.height}px; background-position: -${x}px -${y}px; }`)
    })
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"))
    const cssText = cssRules.join("\n")
    return { images: [{ url: URL.createObjectURL(blob), name: "sprite.png", blob }], text: cssText, textLang: "css", downloads: [{ blob, name: "sprite.png" }, { blob: new Blob([cssText], { type: "text/css" }), name: "sprite.css" }], stats: [{ label: "Sheet size", value: `${c.width} × ${c.height}` }, { label: "Sprites", value: imgs.length }] }
  },
}

/* ── SVG files ───────────────────────────────────────────────────────────── */
const svgToPng: FileSpec = {
  type: "file",
  accept: ".svg,image/svg+xml",
  multi: true,
  live: true,
  opts: [{ key: "scale", label: "Scale", type: "select", def: "2", choices: [["1", "1×"], ["2", "2×"], ["3", "3×"], ["4", "4×"], ["8", "8×"]] }, N("width", "Or exact width (0 = use scale)", 0), { key: "fmt", label: "Format", type: "select", def: "image/png", choices: [["image/png", "PNG"], ["image/jpeg", "JPG"], ["image/webp", "WebP"]] }, C("bg", "Background (JPG)", "#ffffff")],
  run: async (files, o) => {
    const images: { url: string; name: string; blob: Blob }[] = []
    for (const f of files) {
      let txt = await f.text()
      const doc = new DOMParser().parseFromString(txt, "image/svg+xml")
      const svg = doc.documentElement
      const vb = svg.getAttribute("viewBox")?.split(/[\s,]+/).map(Number)
      const w = parseFloat(svg.getAttribute("width") ?? "") || vb?.[2] || 300
      const h = parseFloat(svg.getAttribute("height") ?? "") || vb?.[3] || 150
      if (!svg.getAttribute("width")) {
        svg.setAttribute("width", String(w))
        svg.setAttribute("height", String(h))
        txt = new XMLSerializer().serializeToString(svg)
      }
      const k = o.width > 0 ? o.width / w : +o.scale
      const img = new Image()
      img.src = URL.createObjectURL(new Blob([txt], { type: "image/svg+xml" }))
      await img.decode()
      const c = document.createElement("canvas")
      c.width = Math.round(w * k)
      c.height = Math.round(h * k)
      const ctx = c.getContext("2d")!
      if (o.fmt === "image/jpeg") {
        ctx.fillStyle = o.bg
        ctx.fillRect(0, 0, c.width, c.height)
      }
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), o.fmt, 0.92))
      images.push({ url: URL.createObjectURL(blob), name: f.name.replace(/\.svg$/i, "") + "." + o.fmt.split("/")[1].replace("jpeg", "jpg"), blob })
    }
    return { images, downloads: images.map((i) => ({ blob: i.blob, name: i.name })) }
  },
}
const svgInspector: TextSpec = {
  type: "text",
  sample: svgSample,
  outName: "svg-report.txt",
  run: (s) => {
    const doc = new DOMParser().parseFromString(s, "image/svg+xml")
    if (doc.querySelector("parsererror")) throw new Error("That isn't valid SVG/XML")
    const svg = doc.documentElement
    const counts: Record<string, number> = {}
    doc.querySelectorAll("*").forEach((e) => (counts[e.tagName] = (counts[e.tagName] ?? 0) + 1))
    const colors = [...new Set(s.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? [])]
    const risks = [/<script/i.test(s) && "contains <script>", /\son\w+=/i.test(s) && "has inline event handlers (onload, onclick…)", /href="(?:https?:|javascript:)/i.test(s) && "links to external or javascript: URLs", /<foreignObject/i.test(s) && "uses <foreignObject>"].filter(Boolean)
    return [
      `Size: ${s.length.toLocaleString()} bytes (optimised ≈ ${optimizeSvg(s).length.toLocaleString()} bytes)`,
      `Width × height: ${svg.getAttribute("width") ?? "–"} × ${svg.getAttribute("height") ?? "–"}`,
      `viewBox: ${svg.getAttribute("viewBox") ?? "none"}`,
      `Elements: ${Object.values(counts).reduce((a, b) => a + b, 0)}`,
      ...Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `  ${k}: ${v}`),
      `Colours (${colors.length}): ${colors.join(", ") || "none"}`,
      `Security: ${risks.length ? "⚠ " + risks.join("; ") : "no scripts or event handlers found"}`,
    ].join("\n")
  },
}

/* ── colour blindness ────────────────────────────────────────────────────── */
export const cvdImage: ImageSpec = {
  type: "image",
  opts: [{ key: "type", label: "Simulate", type: "select", def: "deuteranopia", choices: [["protanopia", "Protanopia (no red)"], ["deuteranopia", "Deuteranopia (no green)"], ["tritanopia", "Tritanopia (no blue)"], ["achromatopsia", "Achromatopsia (no colour)"]] }, { key: "split", label: "Side by side with original", type: "bool", def: true }],
  rename: (n, o) => n.replace(/(\.[^.]+)$/, `-${o.type}$1`),
  run: (src, o) => {
    const w = src.width
    const h = src.height
    const c = document.createElement("canvas")
    c.width = o.split ? w * 2 : w
    c.height = h
    const ctx = c.getContext("2d")!
    const sctx = src.getContext("2d")!
    const d = sctx.getImageData(0, 0, w, h)
    simulate(d.data, CVD[o.type])
    if (o.split) {
      ctx.drawImage(src, 0, 0)
      ctx.putImageData(d, w, 0)
    } else ctx.putImageData(d, 0, 0)
    return c
  },
}
function CvdPalette() {
  const [list, setList] = useState("#e63946, #2a9d8f, #e9c46a, #457b9d, #f4a261")
  const cols = list.split(/[\s,]+/).map((x) => parseColor(x)).filter(Boolean) as RGB[]
  const sim = (c: RGB, m: number[]) => {
    const d = new Uint8ClampedArray([...c, 255])
    simulate(d, m)
    return hex([d[0], d[1], d[2]])
  }
  return (
    <div className="space-y-4">
      <Panel title="Your colours"><input className={cn(field, "font-mono")} value={list} onChange={(e) => setList(e.target.value)} /></Panel>
      <Panel title="How they look">
        <div className="space-y-3">
          <div><p className={kicker}>Normal vision</p><div className="mt-1"><Swatches list={cols.map((c) => ["", hex(c)])} /></div></div>
          {Object.keys(CVD).map((k) => <div key={k}><p className={kicker}>{k}</p><div className="mt-1"><Swatches list={cols.map((c) => ["", sim(c, CVD[k])])} /></div></div>)}
        </div>
      </Panel>
      <p className="text-sm text-muted-foreground">Want to test a screenshot or photo instead? Use the image version: drop an image into Image Colour Blindness in the Images tools.</p>
    </div>
  )
}

/* ── CSS generators ──────────────────────────────────────────────────────── */
const STAGE: Opt = C("stage", "Stage colour", "#f3efe6")
const specs: SpecMap = {
  "color-tools": { type: "custom", C: ColorTools },
  "palette-generator": { type: "custom", C: PaletteGen },
  "contrast-checker": { type: "custom", C: Contrast },
  "type-scale": { type: "custom", C: TypeScale },
  "font-pairing": { type: "custom", C: FontPairing },
  "font-inspector": { type: "custom", C: FontInspector },
  "svg-tools": { type: "custom", C: SvgTools },
  "color-blindness-simulator": { type: "custom", C: CvdPalette },
  "svg-optimizer": { type: "text", sample: svgSample, outName: "optimized.svg", opts: [{ key: "prec", label: "Decimal places", type: "range", def: 2, min: 0, max: 5 }, { key: "keepIds", label: "Keep ids", type: "bool", def: false }, { key: "keepTitle", label: "Keep <title> (accessibility)", type: "bool", def: true }], run: (s, o) => optimizeSvg(s, o) },
  "svg-to-png": svgToPng,
  "svg-inspector": svgInspector,
  "sprite-sheet-generator": sprite,
  "placeholder-image": placeholder,
  "mesh-gradient-generator": mesh,
  "noise-texture-generator": noiseTex,
  "pattern-generator": pattern,
  "background-generator": background,
  "lorem-ipsum": { type: "gen", mono: false, opts: [N("n", "How many", 3, { min: 1, max: 50 }), { key: "unit", label: "Of", type: "select", def: "p", choices: [["p", "Paragraphs"], ["s", "Sentences"], ["w", "Words"]] }, { key: "classic", label: "Start with “Lorem ipsum dolor sit amet”", type: "bool", def: true }, { key: "html", label: "Wrap in <p> tags", type: "bool", def: false }], run: (o) => {
    const n = Math.min(50, Math.max(1, o.n))
    if (o.unit === "w") return lorem(1, o.classic).split(/\s+/).concat(lorem(10).split(/\s+/)).slice(0, n).join(" ").replace(/[.,]$/, "") + "."
    if (o.unit === "s") return (lorem(Math.ceil(n / 4) + 1, o.classic).match(/[^.]+\./g) ?? []).slice(0, n).join("").trim()
    const ps = Array.from({ length: n }, (_, i) => lorem(1, o.classic && i === 0))
    return o.html ? ps.map((p) => `<p>${p}</p>`).join("\n") : ps.join("\n\n")
  } },

  "gradient-generator": css([{ key: "kind", label: "Type", type: "select", def: "linear", choices: ["linear", "radial", "conic"] }, R("angle", "Angle", 135, 0, 360, { suffix: "°" }), C("c1", "Colour 1", "#f97316"), R("p1", "Stop 1", 0, 0, 100, { suffix: "%" }), C("c2", "Colour 2", "#ec4899"), R("p2", "Stop 2", 50, 0, 100, { suffix: "%" }), C("c3", "Colour 3", "#8b5cf6"), R("p3", "Stop 3", 100, 0, 100, { suffix: "%" }), { key: "three", label: "Use 3 colours", type: "bool", def: true }], (o) => {
    const stops = `${o.c1} ${o.p1}%, ${o.c2} ${o.p2}%${o.three ? `, ${o.c3} ${o.p3}%` : ""}`
    return { ...box, width: 320, borderRadius: 20, background: o.kind === "linear" ? `linear-gradient(${o.angle}deg, ${stops})` : o.kind === "radial" ? `radial-gradient(circle at center, ${stops})` : `conic-gradient(from ${o.angle}deg, ${stops})` }
  }),
  "css-shadow": css([R("x", "Offset X", 0, -60, 60), R("y", "Offset Y", 18, -60, 60), R("blur", "Blur", 40, 0, 120), R("spread", "Spread", -8, -40, 40), C("color", "Colour", "#1c1917"), R("op", "Opacity", 25, 0, 100, { suffix: "%" }), { key: "inset", label: "Inset", type: "bool", def: false }, { key: "layers", label: "Layered (smoother)", type: "bool", def: true }, STAGE], (o) => {
    const one = (k: number) => `${o.inset ? "inset " : ""}${Math.round(o.x * k)}px ${Math.round(o.y * k)}px ${Math.round(o.blur * k)}px ${Math.round(o.spread * k)}px ${rgba(o.color, (o.op / 100) * (o.layers ? 0.6 : 1))}`
    return { ...box, borderRadius: 20, background: "#ffffff", boxShadow: o.layers ? [0.125, 0.25, 0.5, 1].map(one).join(", ") : one(1) }
  }, { stage: stageBg }),
  "border-radius": css([R("tl", "Top left", 24, 0, 200), R("tr", "Top right", 24, 0, 200), R("br", "Bottom right", 24, 0, 200), R("bl", "Bottom left", 24, 0, 200), { key: "blob", label: "Organic shape (8 values)", type: "bool", def: false }, R("v", "Organic variation", 30, 0, 50)], (o) => ({ ...box, background: "linear-gradient(135deg,#f97316,#db2777)", borderRadius: o.blob ? `${50 + o.v}% ${50 - o.v}% ${50 + o.v / 2}% ${50 - o.v / 2}% / ${50 - o.v}% ${50 + o.v / 2}% ${50 - o.v / 2}% ${50 + o.v}%` : `${o.tl}px ${o.tr}px ${o.br}px ${o.bl}px` })),
  "text-shadow-generator": css([{ key: "text", label: "Text", type: "text", def: "Shadow" }, { key: "style", label: "Preset", type: "select", def: "soft", choices: [["soft", "Soft"], ["hard", "Hard offset"], ["neon", "Neon glow"], ["3d", "3D extrude"], ["outline", "Outline"]] }, C("color", "Text colour", "#1c1917"), C("sh", "Shadow colour", "#f97316"), R("d", "Distance", 4, 0, 20), R("blur", "Blur", 8, 0, 40), STAGE], (o) => {
    const ts = o.style === "soft" ? `${o.d}px ${o.d}px ${o.blur}px ${rgba(o.sh, 0.5)}` : o.style === "hard" ? `${o.d}px ${o.d}px 0 ${o.sh}` : o.style === "neon" ? `0 0 ${o.blur / 2}px ${o.sh}, 0 0 ${o.blur}px ${o.sh}, 0 0 ${o.blur * 2}px ${o.sh}` : o.style === "3d" ? Array.from({ length: Math.max(1, o.d) }, (_, i) => `${i + 1}px ${i + 1}px 0 ${o.sh}`).join(", ") : `-${Math.max(1, o.d / 2)}px 0 ${o.sh}, ${Math.max(1, o.d / 2)}px 0 ${o.sh}, 0 -${Math.max(1, o.d / 2)}px ${o.sh}, 0 ${Math.max(1, o.d / 2)}px ${o.sh}`
    return { fontSize: 72, fontWeight: 800, fontFamily: "Georgia, serif", color: o.color, textShadow: ts }
  }, { content: (o) => o.text, stage: stageBg }, ".title"),
  "glassmorphism-generator": css([R("blur", "Blur", 16, 0, 40), R("op", "Transparency", 20, 0, 100, { suffix: "%" }), C("tint", "Tint", "#ffffff"), R("border", "Border opacity", 30, 0, 100, { suffix: "%" }), R("radius", "Radius", 20, 0, 60), R("sat", "Saturation", 180, 100, 300, { suffix: "%" })], (o) => ({ width: 300, height: 190, borderRadius: o.radius, background: rgba(o.tint, o.op / 100), backdropFilter: `blur(${o.blur}px) saturate(${o.sat}%)`, WebkitBackdropFilter: `blur(${o.blur}px) saturate(${o.sat}%)`, border: `1px solid ${rgba(o.tint, o.border / 100)}`, boxShadow: "0 8px 32px rgba(0, 0, 0, 0.15)" }), { stage: () => ({ background: "radial-gradient(circle at 25% 30%, #f97316 0 18%, transparent 19%), radial-gradient(circle at 75% 70%, #8b5cf6 0 22%, transparent 23%), linear-gradient(135deg,#0ea5e9,#ec4899)" }) }, ".glass"),
  "neumorphism-generator": css([C("bg", "Surface colour", "#e8e1d6"), R("size", "Size", 200, 80, 300), R("radius", "Radius", 40, 0, 150), R("d", "Distance", 18, 2, 50), R("blur", "Blur", 36, 0, 100), R("int", "Intensity", 18, 5, 50, { suffix: "%" }), { key: "shape", label: "Shape", type: "select", def: "flat", choices: ["flat", "concave", "convex", "pressed"] }], (o) => {
    const c = parseColor(o.bg) ?? [230, 230, 230]
    const dark = hex(mix(c, [0, 0, 0], o.int / 100))
    const light = hex(mix(c, [255, 255, 255], o.int / 100 * 2.5))
    const sh = o.shape === "pressed" ? `inset ${o.d}px ${o.d}px ${o.blur}px ${dark}, inset -${o.d}px -${o.d}px ${o.blur}px ${light}` : `${o.d}px ${o.d}px ${o.blur}px ${dark}, -${o.d}px -${o.d}px ${o.blur}px ${light}`
    const bg = o.shape === "concave" ? `linear-gradient(145deg, ${hex(mix(c, [0, 0, 0], 0.08))}, ${hex(mix(c, [255, 255, 255], 0.15))})` : o.shape === "convex" ? `linear-gradient(145deg, ${hex(mix(c, [255, 255, 255], 0.15))}, ${hex(mix(c, [0, 0, 0], 0.08))})` : o.bg
    return { width: o.size, height: o.size, borderRadius: o.radius, background: bg, boxShadow: sh }
  }, { stage: (o) => ({ background: o.bg }) }),
  "neo-brutalism-generator": css([C("bg", "Fill", "#facc15"), C("ink", "Border + shadow", "#111111"), R("bw", "Border", 3, 1, 8), R("off", "Shadow offset", 6, 0, 16), R("radius", "Radius", 8, 0, 30), { key: "label", label: "Label", type: "text", def: "Click me!" }], (o) => ({ padding: "16px 28px", fontWeight: 800, fontSize: 20, fontFamily: "ui-sans-serif, system-ui", background: o.bg, color: o.ink, border: `${o.bw}px solid ${o.ink}`, borderRadius: o.radius, boxShadow: `${o.off}px ${o.off}px 0 ${o.ink}` }), { content: (o) => o.label, stage: () => ({ background: "#fef3c7" }) }, ".btn"),
  "css-button-generator": css([{ key: "label", label: "Label", type: "text", def: "Get started" }, C("bg", "Background", "#1c1917"), C("fg", "Text", "#ffffff"), R("px", "Padding X", 24, 4, 60), R("py", "Padding Y", 12, 2, 30), R("radius", "Radius", 999, 0, 999), R("fs", "Font size", 16, 10, 28), { key: "weight", label: "Weight", type: "select", def: "600", choices: ["400", "500", "600", "700", "800"] }, { key: "border", label: "Outline style", type: "bool", def: false }, { key: "shadow", label: "Shadow", type: "bool", def: true }], (o) => ({ display: "inline-flex", alignItems: "center", gap: 8, padding: `${o.py}px ${o.px}px`, fontSize: o.fs, fontWeight: +o.weight, fontFamily: "inherit", color: o.border ? o.bg : o.fg, background: o.border ? "transparent" : o.bg, border: `2px solid ${o.bg}`, borderRadius: Math.min(o.radius, 999), boxShadow: o.shadow ? `0 6px 16px ${rgba(o.bg, 0.25)}` : "none", cursor: "pointer" }), { content: (o) => o.label }, ".button"),
  "css-blob-generator": css([N("seed", "Shape (seed)", 4), R("v", "Wobble", 25, 0, 45), C("c1", "Colour 1", "#fb7185"), C("c2", "Colour 2", "#f97316"), R("size", "Size", 240, 100, 320), { key: "anim", label: "Morph animation (copy includes keyframes)", type: "bool", def: false }], (o) => {
    const r = seeded(o.seed)
    const p = () => Math.round(50 + (r() * 2 - 1) * o.v)
    return { width: o.size, height: o.size, background: `linear-gradient(135deg, ${o.c1}, ${o.c2})`, borderRadius: `${p()}% ${100 - p()}% ${p()}% ${100 - p()}% / ${p()}% ${p()}% ${100 - p()}% ${100 - p()}%` }
  }, {}, ".blob"),
  "css-noise-generator": { type: "css", opts: [R("freq", "Grain size", 80, 20, 200, { suffix: "%" }), R("op", "Strength", 35, 5, 100, { suffix: "%" }), C("bg", "Base colour", "#f3efe6"), R("oct", "Detail", 3, 1, 6)], style: (o) => ({ width: 320, height: 220, borderRadius: 16, backgroundColor: o.bg, backgroundImage: noiseUrl(o) }), css: (o) => `.noise {\n  background-color: ${o.bg};\n  background-image: ${noiseUrl(o)};\n}` },
  "css-pattern-generator": css([{ key: "kind", label: "Pattern", type: "select", def: "dots", choices: ["dots", "grid", "diagonal", "checks", "zigzag", "plus"] }, C("fg", "Pattern colour", "#d6cfc2"), C("bg", "Background", "#f6f1e7"), R("s", "Size", 24, 6, 80), R("w", "Line / dot size", 2, 1, 12)], (o) => {
    const { fg, bg, s, w } = o
    const m: Record<string, Record<string, string>> = {
      dots: { backgroundImage: `radial-gradient(${fg} ${w}px, transparent ${w + 0.5}px)`, backgroundSize: `${s}px ${s}px` },
      grid: { backgroundImage: `linear-gradient(${fg} ${w}px, transparent ${w}px), linear-gradient(90deg, ${fg} ${w}px, transparent ${w}px)`, backgroundSize: `${s}px ${s}px` },
      diagonal: { backgroundImage: `repeating-linear-gradient(45deg, ${fg} 0 ${w}px, transparent ${w}px ${s / 2}px)` },
      checks: { backgroundImage: `conic-gradient(${fg} 25%, transparent 0 50%, ${fg} 0 75%, transparent 0)`, backgroundSize: `${s}px ${s}px` },
      zigzag: { backgroundImage: `linear-gradient(135deg, ${fg} 25%, transparent 25%), linear-gradient(225deg, ${fg} 25%, transparent 25%)`, backgroundSize: `${s}px ${s}px`, backgroundPosition: `0 0, ${s / 2}px 0` },
      plus: { backgroundImage: `linear-gradient(${fg} ${w}px, transparent ${w}px), linear-gradient(90deg, ${fg} ${w}px, transparent ${w}px)`, backgroundSize: `${s}px ${s}px`, backgroundPosition: `${s / 2 - w / 2}px ${s / 2 - s / 6}px` },
    }
    return { width: 340, height: 240, borderRadius: 16, backgroundColor: bg, ...m[o.kind] }
  }, {}, ".pattern"),

  "clamp-generator": calc([N("minF", "Min font size (px)", 18), N("maxF", "Max font size (px)", 40), N("minV", "Min viewport (px)", 375), N("maxV", "Max viewport (px)", 1440), N("root", "Root size (px)", 16)], (v) => clampOut(v)),
  "responsive-font-calculator": calc([N("minF", "Size on phones (px)", 16), N("maxF", "Size on desktops (px)", 20), N("minV", "Phone width (px)", 360), N("maxV", "Desktop width (px)", 1280), N("root", "Root size (px)", 16)], (v) => {
    const r = clampOut(v)
    const slope = (v.maxF - v.minF) / (v.maxV - v.minV)
    return { ...r, table: { head: ["Viewport", "Font size"], rows: [320, 375, 414, 768, 1024, 1280, 1440, 1920].map((w) => [`${w}px`, `${num(Math.min(v.maxF, Math.max(v.minF, v.minF + (w - v.minV) * slope)), 2)}px`]) } }
  }),
  "px-to-rem": calc([N("px", "Pixels", 24), N("root", "Root font size", 16)], (v) => ({ stats: [{ label: "rem", value: `${+(v.px / v.root).toFixed(4)}rem`, big: true }, { label: "em (same root)", value: `${+(v.px / v.root).toFixed(4)}em` }, { label: "pt", value: `${+(v.px * 0.75).toFixed(2)}pt` }, { label: "% of root", value: `${num((v.px / v.root) * 100)}%` }], table: { head: ["px", "rem"], rows: [4, 8, 12, 14, 16, 18, 20, 24, 32, 40, 48, 64, 80, 96].map((p) => [`${p}px`, `${+(p / v.root).toFixed(4)}rem`]) } })),
  "viewport-calculator": calc([N("px", "Size in px", 48), N("vw", "Viewport width", 1440), N("vh", "Viewport height", 900)], (v) => ({ stats: [{ label: "vw", value: `${+((v.px / v.vw) * 100).toFixed(3)}vw`, big: true }, { label: "vh", value: `${+((v.px / v.vh) * 100).toFixed(3)}vh` }, { label: "vmin", value: `${+((v.px / Math.min(v.vw, v.vh)) * 100).toFixed(3)}vmin` }, { label: "vmax", value: `${+((v.px / Math.max(v.vw, v.vh)) * 100).toFixed(3)}vmax` }] })),
  "grid-calculator": calc([N("w", "Container width", 1200), N("cols", "Columns", 12), N("gap", "Gutter", 24), N("margin", "Outer margin", 0)], (v) => {
    const inner = v.w - v.margin * 2
    const col = (inner - v.gap * (v.cols - 1)) / v.cols
    if (col <= 0) throw new Error("Gutters are wider than the container")
    return { stats: [{ label: "Column width", value: `${num(col, 2)}px`, big: true }, { label: "Column %", value: `${num((col / inner) * 100, 4)}%` }, { label: "Gutter %", value: `${num((v.gap / inner) * 100, 4)}%` }], table: { head: ["Span", "Width"], rows: Array.from({ length: v.cols }, (_, i) => [`${i + 1} col`, `${num(col * (i + 1) + v.gap * i, 2)}px`]) }, text: `.grid {\n  display: grid;\n  grid-template-columns: repeat(${v.cols}, 1fr);\n  gap: ${v.gap}px;\n  max-width: ${v.w}px;\n  padding-inline: ${v.margin}px;\n  margin-inline: auto;\n}`, textLang: "css" }
  }),
  "golden-ratio": calc([N("a", "Number", 16)], (v) => {
    const phi = (1 + Math.sqrt(5)) / 2
    return { stats: [{ label: "× φ (larger)", value: num(v.a * phi, 3), big: true }, { label: "÷ φ (smaller)", value: num(v.a / phi, 3) }, { label: "Split into a + b", value: `${num(v.a / phi, 3)} + ${num(v.a - v.a / phi, 3)}` }], table: { head: ["Step", "Value"], rows: [-3, -2, -1, 0, 1, 2, 3, 4, 5].map((k) => [k === 0 ? "base" : `φ^${k}`, num(v.a * phi ** k, 3)]) } }
  }),
  "dpi-calculator": calc([N("w", "Width (px)", 3000), N("h", "Height (px)", 2000), N("dpi", "DPI / PPI", 300), N("diag", "Screen diagonal (in), for PPI", 0)], (v) => ({ stats: [{ label: "Print size", value: `${num(v.w / v.dpi, 2)} × ${num(v.h / v.dpi, 2)} in`, big: true }, { label: "In cm", value: `${num((v.w / v.dpi) * 2.54, 1)} × ${num((v.h / v.dpi) * 2.54, 1)} cm` }, ...(v.diag ? [{ label: "Screen PPI", value: num(Math.hypot(v.w, v.h) / v.diag, 1) }] : []), { label: "Megapixels", value: num((v.w * v.h) / 1e6, 1) }], table: { head: ["Paper", "Pixels needed at this DPI"], rows: [["A6", 4.13, 5.83], ["A5", 5.83, 8.27], ["A4", 8.27, 11.69], ["A3", 11.69, 16.54], ["4×6 in", 4, 6], ["5×7 in", 5, 7], ["8×10 in", 8, 10]].map(([n, a, b]) => [n, `${Math.round((a as number) * v.dpi)} × ${Math.round((b as number) * v.dpi)}`]) } })),
  "spacing-calculator": calc([N("base", "Base unit (px)", 4), { key: "kind", label: "Scale", type: "select", def: "linear", choices: [["linear", "Linear (4, 8, 12…)"], ["double", "Doubling (4, 8, 16…)"], ["fib", "Fibonacci-like"], ["tshirt", "T-shirt (2xs to 3xl)"]] }, N("steps", "Steps", 12)], (v) => {
    const n = Math.min(24, Math.max(3, v.steps))
    let vals: number[] = []
    if (v.kind === "linear") vals = Array.from({ length: n }, (_, i) => v.base * (i + 1))
    if (v.kind === "double") vals = Array.from({ length: n }, (_, i) => v.base * 2 ** i)
    if (v.kind === "fib") { let [a, b] = [1, 2]; vals = Array.from({ length: n }, () => { const r = a * v.base; [a, b] = [b, a + b]; return r }) }
    if (v.kind === "tshirt") vals = [0.5, 1, 2, 3, 4, 6, 8, 12, 16].map((k) => k * v.base)
    const names = v.kind === "tshirt" ? ["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"] : vals.map((_, i) => String(i + 1))
    return { table: { head: ["Token", "px", "rem"], rows: vals.map((x, i) => [`--space-${names[i]}`, x, `${+(x / 16).toFixed(3)}rem`]) }, text: `:root {\n${vals.map((x, i) => `  --space-${names[i]}: ${+(x / 16).toFixed(3)}rem;`).join("\n")}\n}`, textLang: "css" }
  }),
}
function clampOut(v: Vals): Result {
  const slope = (v.maxF - v.minF) / (v.maxV - v.minV)
  const inter = v.minF - slope * v.minV
  const r = (x: number) => +(x / v.root).toFixed(4)
  const val = `clamp(${r(v.minF)}rem, ${r(inter)}rem + ${+(slope * 100).toFixed(4)}vw, ${r(v.maxF)}rem)`
  return { stats: [{ label: "CSS", value: val, big: true }], text: `font-size: ${val};`, textLang: "css" }
}
function noiseUrl(o: Vals) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${(o.freq / 100).toFixed(2)}' numOctaves='${o.oct}' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='${(o.op / 100).toFixed(2)}'/></svg>`
  return `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/</g, "%3C").replace(/>/g, "%3E")}")`
}

export default specs
