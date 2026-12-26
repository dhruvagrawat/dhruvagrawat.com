"use client"

import { useEffect, useRef, useState } from "react"
import QRCode from "qrcode"
import JsBarcode from "jsbarcode"
import { Pause, Play, RotateCcw, Flag } from "lucide-react"
import { Btn, CopyBtn, DownloadBtn, Dropzone, Options, Panel, Stats, Table, defaults, field, kicker, save } from "@/components/kit/ui"
import { cn } from "@/lib/utils"
import type { CalcSpec, Opt, Result, SpecMap, Stat, Vals } from "../types"
import { FIRST_NAMES, LAST_NAMES, pick } from "../mock"
import { shuffle } from "./text"

/* ── formatting ──────────────────────────────────────────────────────────── */
export const num = (n: number, d = 2) => (Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d }) : "–")
export const money = (n: number, cur = "") => (Number.isFinite(n) ? `${cur}${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "–")
const N = (key: string, label: string, def: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "number", def, ...extra }) as Opt
const CUR: Opt = { key: "cur", label: "Currency symbol", type: "select", def: "₹", choices: ["₹", "$", "€", "£", "¥", "A$", "C$", "AED ", ""] }
const calc = (fields: Opt[], run: (v: Vals) => Result): CalcSpec => ({ type: "calc", fields, run })
const need = (...xs: number[]) => {
  if (xs.some((x) => !Number.isFinite(x))) throw new Error("Fill in all the numbers")
}

/* ── unit conversion ─────────────────────────────────────────────────────── */
const UNITS: Record<string, [string, string, number][]> = {
  length: [["mm", "Millimetre", 0.001], ["cm", "Centimetre", 0.01], ["m", "Metre", 1], ["km", "Kilometre", 1000], ["in", "Inch", 0.0254], ["ft", "Foot", 0.3048], ["yd", "Yard", 0.9144], ["mi", "Mile", 1609.344], ["nmi", "Nautical mile", 1852], ["µm", "Micrometre", 1e-6]],
  weight: [["mg", "Milligram", 1e-6], ["g", "Gram", 0.001], ["kg", "Kilogram", 1], ["t", "Tonne", 1000], ["oz", "Ounce", 0.028349523125], ["lb", "Pound", 0.45359237], ["st", "Stone", 6.35029318], ["ct", "Carat", 0.0002], ["tola", "Tola", 0.0116638]],
  speed: [["m/s", "Metres / second", 1], ["km/h", "Kilometres / hour", 1 / 3.6], ["mph", "Miles / hour", 0.44704], ["kn", "Knots", 0.514444], ["ft/s", "Feet / second", 0.3048], ["mach", "Mach (sea level)", 340.29]],
  area: [["mm²", "Square millimetre", 1e-6], ["cm²", "Square centimetre", 1e-4], ["m²", "Square metre", 1], ["km²", "Square kilometre", 1e6], ["ha", "Hectare", 1e4], ["in²", "Square inch", 0.00064516], ["ft²", "Square foot", 0.09290304], ["yd²", "Square yard", 0.83612736], ["ac", "Acre", 4046.8564224], ["mi²", "Square mile", 2589988.110336], ["bigha", "Bigha (approx.)", 2529.29]],
  volume: [["ml", "Millilitre", 0.001], ["l", "Litre", 1], ["m³", "Cubic metre", 1000], ["tsp", "Teaspoon (US)", 0.00492892], ["tbsp", "Tablespoon (US)", 0.0147868], ["fl oz", "Fluid ounce (US)", 0.0295735], ["cup", "Cup (US)", 0.236588], ["pt", "Pint (US)", 0.473176], ["qt", "Quart (US)", 0.946353], ["gal", "Gallon (US)", 3.78541], ["gal UK", "Gallon (UK)", 4.54609], ["ft³", "Cubic foot", 28.3168]],
  bytes: [["B", "Bytes", 1], ["KB", "Kilobytes (1000)", 1e3], ["MB", "Megabytes (1000²)", 1e6], ["GB", "Gigabytes (1000³)", 1e9], ["TB", "Terabytes (1000⁴)", 1e12], ["KiB", "Kibibytes (1024)", 1024], ["MiB", "Mebibytes (1024²)", 1024 ** 2], ["GiB", "Gibibytes (1024³)", 1024 ** 3], ["TiB", "Tebibytes (1024⁴)", 1024 ** 4], ["bit", "Bits", 1 / 8], ["Mbit", "Megabits", 1e6 / 8], ["Gbit", "Gigabits", 1e9 / 8]],
}
const converter = (kind: string, def: number, from: string) =>
  calc([N("v", "Value", def), { key: "from", label: "From", type: "select", def: from, choices: UNITS[kind].map(([k, l]) => [k, `${l} (${k})`]) }], (v) => {
    need(v.v)
    const base = v.v * UNITS[kind].find((u) => u[0] === v.from)![2]
    return { table: { head: ["Unit", "Value"], rows: UNITS[kind].map(([k, l, f]) => [`${l} (${k})`, num(base / f, 6)]) } }
  })

/* ── dates ───────────────────────────────────────────────────────────────── */
const today = () => new Date().toISOString().slice(0, 10)
const plusDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const D = (s: string) => {
  const d = new Date(s + (s.length === 10 ? "T00:00:00" : ""))
  if (Number.isNaN(+d)) throw new Error("Pick a valid date")
  return d
}
function ymd(a: Date, b: Date) {
  const [s, e] = a <= b ? [a, b] : [b, a]
  let y = e.getFullYear() - s.getFullYear()
  let m = e.getMonth() - s.getMonth()
  let d = e.getDate() - s.getDate()
  if (d < 0) {
    m--
    d += new Date(e.getFullYear(), e.getMonth(), 0).getDate()
  }
  if (m < 0) {
    y--
    m += 12
  }
  return { y, m, d }
}
const isoWeek = (d: Date) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return { week: Math.ceil(((+t - +y) / 864e5 + 1) / 7), year: t.getUTCFullYear() }
}
function workingDays(a: Date, b: Date, holidays: Set<string>, sat: boolean) {
  let n = 0
  const s = new Date(Math.min(+a, +b))
  const e = new Date(Math.max(+a, +b))
  for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay()
    if (wd === 0 || (wd === 6 && !sat)) continue
    if (holidays.has(d.toISOString().slice(0, 10))) continue
    n++
  }
  return n
}
const relTime = (ms: number) => new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(...(((): [number, Intl.RelativeTimeFormatUnit] => {
  const s = ms / 1000
  const a = Math.abs(s)
  if (a < 60) return [Math.round(s), "second"]
  if (a < 3600) return [Math.round(s / 60), "minute"]
  if (a < 86400) return [Math.round(s / 3600), "hour"]
  if (a < 86400 * 30) return [Math.round(s / 86400), "day"]
  if (a < 86400 * 365) return [Math.round(s / (86400 * 30.44)), "month"]
  return [Math.round(s / (86400 * 365.25)), "year"]
})()))

/* ── numbers ─────────────────────────────────────────────────────────────── */
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ")
const TENS = "  twenty thirty forty fifty sixty seventy eighty ninety".split(" ")
function words999(n: number): string {
  const h = Math.floor(n / 100)
  const r = n % 100
  const t = r < 20 ? (r ? ONES[r] : "") : TENS[Math.floor(r / 10)] + (r % 10 ? "-" + ONES[r % 10] : "")
  return [h ? `${ONES[h]} hundred` : "", t].filter(Boolean).join(" and ")
}
export function numberToWords(n: number, system: "intl" | "indian" = "intl"): string {
  if (!Number.isFinite(n)) return ""
  if (n < 0) return "minus " + numberToWords(-n, system)
  n = Math.floor(n)
  if (n === 0) return "zero"
  const parts: string[] = []
  if (system === "indian") {
    const units: [number, string][] = [[1e7, "crore"], [1e5, "lakh"], [1e3, "thousand"]]
    for (const [v, name] of units) {
      if (n >= v) {
        const q = Math.floor(n / v)
        parts.push(`${q >= 1000 ? numberToWords(q, system) : words999(q)} ${name}`)
        n %= v
      }
    }
    if (n) parts.push(words999(n))
    return parts.join(" ")
  }
  const scales = ["", "thousand", "million", "billion", "trillion", "quadrillion"]
  let i = 0
  while (n > 0 && i < scales.length) {
    const c = n % 1000
    if (c) parts.unshift(`${words999(c)}${scales[i] ? " " + scales[i] : ""}`)
    n = Math.floor(n / 1000)
    i++
  }
  return parts.join(" ")
}
const toRoman = (n: number) => {
  if (!(n >= 1 && n <= 3999)) throw new Error("Roman numerals cover 1 to 3,999")
  const t: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]
  let s = ""
  for (const [v, r] of t) while (n >= v) (s += r), (n -= v)
  return s
}
const fromRoman = (s: string) => {
  const m: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }
  const u = s.toUpperCase().trim()
  if (!/^[MDCLXVI]+$/.test(u)) throw new Error("Use the letters I V X L C D M")
  let n = 0
  for (let i = 0; i < u.length; i++) n += m[u[i]] < (m[u[i + 1]] ?? 0) ? -m[u[i]] : m[u[i]]
  if (toRoman(n) !== u) throw new Error(`"${s}" isn't a standard Roman numeral (did you mean ${toRoman(n)}?)`)
  return n
}
function frac(s: string): [number, number] {
  const t = s.trim()
  const mixed = t.match(/^(-?\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) {
    const w = +mixed[1]
    return [w * +mixed[3] + Math.sign(w || 1) * +mixed[2], +mixed[3]]
  }
  const f = t.match(/^(-?\d+)\s*\/\s*(\d+)$/)
  if (f) return [+f[1], +f[2]]
  const d = t.match(/^(-?\d+)(?:\.(\d+))?$/)
  if (d) {
    const den = 10 ** (d[2]?.length ?? 0)
    return [Math.round(Number(t) * den), den]
  }
  throw new Error(`"${s}" isn't a fraction like 3/4, 1 1/2 or 0.25`)
}
const simp = ([a, b]: [number, number]): [number, number] => {
  if (b === 0) throw new Error("Division by zero")
  const g = gcd(a, b) || 1
  const s = b < 0 ? -1 : 1
  return [(a / g) * s, (b / g) * s]
}
const fracStr = ([a, b]: [number, number]) => (b === 1 ? `${a}` : `${a}/${b}`)
const mixedStr = ([a, b]: [number, number]) => (Math.abs(a) > b && b !== 1 ? `${Math.trunc(a / b)} ${Math.abs(a % b)}/${b}` : fracStr([a, b]))

/* ── safe expression evaluator for the scientific calculator ─────────────── */
export function evaluate(expr: string, deg: boolean, ans = 0): number {
  const s = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/\s+/g, "")
  let i = 0
  const toRad = (x: number) => (deg ? (x * Math.PI) / 180 : x)
  const fromRad = (x: number) => (deg ? (x * 180) / Math.PI : x)
  const fns: Record<string, (x: number) => number> = {
    sin: (x) => Math.sin(toRad(x)), cos: (x) => Math.cos(toRad(x)), tan: (x) => Math.tan(toRad(x)),
    asin: (x) => fromRad(Math.asin(x)), acos: (x) => fromRad(Math.acos(x)), atan: (x) => fromRad(Math.atan(x)),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
    ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  }
  const fact = (n: number) => {
    if (n < 0 || !Number.isInteger(n)) throw new Error("Factorial needs a whole number ≥ 0")
    if (n > 170) return Infinity
    let r = 1
    for (let k = 2; k <= n; k++) r *= k
    return r
  }
  const peek = () => s[i]
  const expect = (c: string) => {
    if (s[i] !== c) throw new Error(`Expected "${c}"`)
    i++
  }
  function primary(): number {
    if (peek() === "(") {
      i++
      const v = add()
      expect(")")
      return v
    }
    if (peek() === "-") {
      i++
      return -power()
    }
    if (peek() === "+") {
      i++
      return power()
    }
    const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i)
    if (num) {
      i += num[0].length
      return Number(num[0])
    }
    const id = s.slice(i).match(/^[a-z][a-z0-9]*/i)
    if (id) {
      i += id[0].length
      const name = id[0].toLowerCase()
      if (name === "pi") return Math.PI
      if (name === "e") return Math.E
      if (name === "ans") return ans
      if (fns[name]) {
        if (peek() === "(") {
          i++
          const v = add()
          expect(")")
          return fns[name](v)
        }
        return fns[name](power())
      }
      throw new Error(`Unknown name "${id[0]}"`)
    }
    throw new Error(i >= s.length ? "Expression ends too soon" : `Unexpected "${s[i]}"`)
  }
  function postfix(): number {
    let v = primary()
    while (peek() === "!" || peek() === "%") {
      v = peek() === "!" ? fact(v) : v / 100
      i++
    }
    return v
  }
  function power(): number {
    const b = postfix()
    if (peek() === "^") {
      i++
      return b ** power()
    }
    return b
  }
  function mul(): number {
    let v = power()
    for (;;) {
      if (peek() === "*") {
        i++
        v *= power()
      } else if (peek() === "/") {
        i++
        v /= power()
      } else if (peek() === "(" || /[a-z]/i.test(peek() ?? "")) v *= power()
      else return v
    }
  }
  function add(): number {
    let v = mul()
    for (;;) {
      if (peek() === "+") {
        i++
        v += mul()
      } else if (peek() === "-") {
        i++
        v -= mul()
      } else return v
    }
  }
  if (!s) return 0
  const v = add()
  if (i < s.length) throw new Error(`Unexpected "${s[i]}"`)
  return v
}

function SciCalc({ pro }: { pro?: boolean }) {
  const [expr, setExpr] = useState("")
  const [deg, setDeg] = useState(true)
  const [hist, setHist] = useState<[string, string][]>([])
  const [ans, setAns] = useState(0)
  let preview = ""
  try {
    preview = expr ? String(+evaluate(expr, deg, ans).toPrecision(12)) : ""
  } catch {
    preview = ""
  }
  const press = (k: string) => {
    if (k === "AC") return setExpr("")
    if (k === "⌫") return setExpr((e) => e.slice(0, -1))
    if (k === "=") {
      try {
        const r = String(+evaluate(expr, deg, ans).toPrecision(12))
        setHist((h) => [[expr, r] as [string, string], ...h].slice(0, 20))
        setAns(Number(r))
        setExpr(r)
      } catch (e) {
        setHist((h) => [[expr, `Error: ${(e as Error).message}`] as [string, string], ...h].slice(0, 20))
      }
      return
    }
    setExpr((e) => e + k)
  }
  const keys = pro
    ? ["sin(", "cos(", "tan(", "ln(", "log(", "asin(", "acos(", "atan(", "√(", "^", "π", "e", "(", ")", "!", "7", "8", "9", "÷", "⌫", "4", "5", "6", "×", "AC", "1", "2", "3", "-", "%", "0", ".", "ans", "+", "="]
    : ["sin(", "cos(", "tan(", "√(", "^", "(", ")", "π", "%", "÷", "7", "8", "9", "×", "⌫", "4", "5", "6", "-", "AC", "1", "2", "3", "+", "=", "0", ".", "e", "ln(", "log("]
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <Panel>
        <div className="rounded-2xl bg-zinc-950 p-4 text-right text-zinc-100">
          <div className="flex justify-between text-xs text-zinc-400">
            <button type="button" onClick={() => setDeg(!deg)} className="rounded-full border border-zinc-700 px-2 py-0.5 hover:bg-zinc-800">
              {deg ? "DEG" : "RAD"}
            </button>
            <span>ans = {num(ans, 8)}</span>
          </div>
          <input
            className="mt-2 w-full bg-transparent text-right font-mono text-2xl outline-none"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && press("=")}
            placeholder="0"
            aria-label="Expression"
          />
          <div className="h-6 font-mono text-sm text-zinc-400">{preview && preview !== expr ? `= ${preview}` : ""}</div>
        </div>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className={cn(
                "h-12 rounded-xl border text-sm font-medium transition active:scale-95",
                k === "=" ? "bg-primary text-primary-foreground" : /^[0-9.]$/.test(k) ? "bg-background hover:bg-muted" : k === "AC" || k === "⌫" ? "bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-300" : "bg-muted hover:bg-muted/70"
              )}
            >
              {k.replace("(", "")}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">You can also type: 2^10, 5!, sqrt(2), sin(30), log(1000), 15% , ans.</p>
      </Panel>
      <Panel title="History">
        {hist.length ? (
          <ul className="space-y-1 font-mono text-sm">
            {hist.map(([e, r], i) => (
              <li key={i} className="flex justify-between gap-3 border-b py-1.5 last:border-0">
                <button type="button" onClick={() => setExpr(e)} className="truncate text-left text-muted-foreground hover:text-foreground">
                  {e}
                </button>
                <span className="shrink-0">= {r}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Your calculations appear here.</p>
        )}
      </Panel>
    </div>
  )
}

/* ── clocks and timers ───────────────────────────────────────────────────── */
const ZONES = ["UTC", "Asia/Kolkata", "America/New_York", "America/Los_Angeles", "America/Chicago", "Europe/London", "Europe/Paris", "Europe/Berlin", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Asia/Shanghai", "Australia/Sydney", "Pacific/Auckland", "America/Sao_Paulo", "Africa/Lagos", "Africa/Johannesburg", "Asia/Hong_Kong", "America/Toronto", "Europe/Moscow"]
const allZones = () => (Intl as any).supportedValuesOf?.("timeZone") ?? ZONES
function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}
function WorldClock() {
  const now = useNow()
  const [zones, setZones] = useState(["Asia/Kolkata", "Europe/London", "America/New_York", "America/Los_Angeles", "Asia/Tokyo", "Australia/Sydney"])
  const [add, setAdd] = useState("Europe/Paris")
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select className={cn(field, "w-auto")} value={add} onChange={(e) => setAdd(e.target.value)}>
          {allZones().map((z: string) => (
            <option key={z}>{z}</option>
          ))}
        </select>
        <Btn onClick={() => !zones.includes(add) && setZones([...zones, add])}>Add city</Btn>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[local, ...zones.filter((z) => z !== local)].map((z) => {
          const t = now.toLocaleTimeString(undefined, { timeZone: z, hour: "2-digit", minute: "2-digit", second: "2-digit" })
          const d = now.toLocaleDateString(undefined, { timeZone: z, weekday: "short", day: "numeric", month: "short" })
          const h = Number(now.toLocaleString("en-GB", { timeZone: z, hour: "2-digit", hour12: false }))
          return (
            <div key={z} className={cn("relative rounded-2xl border p-5", h >= 7 && h < 19 ? "bg-card" : "bg-zinc-900 text-zinc-100")}>
              <p className={cn(kicker, h >= 7 && h < 19 ? "" : "text-zinc-400")}>
                {z.split("/").pop()!.replace(/_/g, " ")} {z === local && "· You"}
              </p>
              <p className="mt-2 font-display text-4xl tabular-nums">{t}</p>
              <p className="mt-1 text-sm opacity-70">
                {d} · {offset(z, now)}
              </p>
              {z !== local && (
                <button type="button" onClick={() => setZones(zones.filter((x) => x !== z))} className="absolute right-3 top-3 text-xs opacity-50 hover:opacity-100">
                  ✕
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
const offset = (z: string, d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "shortOffset" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? ""
function zoned(dateStr: string, timeStr: string, zone: string) {
  // find the UTC instant whose wall-clock time in `zone` equals the input
  const guess = new Date(`${dateStr}T${timeStr}:00Z`)
  const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((p) => [p.type, p.value]))
  const p = parts(guess)
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute)
  return new Date(+guess - (asUtc - +guess))
}
function TzConverter() {
  const [date, setDate] = useState(today())
  const [time, setTime] = useState("09:00")
  const [from, setFrom] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [to, setTo] = useState(["America/New_York", "Europe/London", "Asia/Tokyo", "Australia/Sydney"])
  let instant: Date | null = null
  try {
    instant = zoned(date, time, from)
  } catch {}
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <Panel title="Meeting time">
        <div className="space-y-3">
          <input type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} />
          <input type="time" className={field} value={time} onChange={(e) => setTime(e.target.value)} />
          <select className={field} value={from} onChange={(e) => setFrom(e.target.value)}>
            {allZones().map((z: string) => (
              <option key={z}>{z}</option>
            ))}
          </select>
          <span className={kicker}>Show in</span>
          {to.map((z, i) => (
            <select key={i} className={field} value={z} onChange={(e) => setTo(to.map((x, j) => (j === i ? e.target.value : x)))}>
              {allZones().map((zz: string) => (
                <option key={zz}>{zz}</option>
              ))}
            </select>
          ))}
          <Btn variant="ghost" onClick={() => setTo([...to, "UTC"])}>
            + Add time zone
          </Btn>
        </div>
      </Panel>
      <Panel title="Converted">
        {instant && (
          <Table
            head={["Time zone", "Local time", "Offset"]}
            rows={[from, ...to].map((z) => [z, instant!.toLocaleString(undefined, { timeZone: z, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), offset(z, instant!)])}
          />
        )}
      </Panel>
    </div>
  )
}
const pad = (n: number) => String(Math.floor(n)).padStart(2, "0")
const clock = (ms: number, cs = false) => {
  const s = Math.max(0, ms) / 1000
  const h = Math.floor(s / 3600)
  return `${h ? pad(h) + ":" : ""}${pad((s % 3600) / 60)}:${pad(s % 60)}${cs ? "." + pad((ms % 1000) / 10) : ""}`
}
function beep(times = 3) {
  try {
    const ctx = new AudioContext()
    for (let k = 0; k < times; k++) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      o.connect(g).connect(ctx.destination)
      g.gain.setValueAtTime(0.2, ctx.currentTime + k * 0.35)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + k * 0.35 + 0.3)
      o.start(ctx.currentTime + k * 0.35)
      o.stop(ctx.currentTime + k * 0.35 + 0.3)
    }
  } catch {}
}
function Stopwatch() {
  const [start, setStart] = useState<number | null>(null)
  const [acc, setAcc] = useState(0)
  const [laps, setLaps] = useState<number[]>([])
  const [, tick] = useState(0)
  useEffect(() => {
    if (start === null) return
    const t = setInterval(() => tick((x) => x + 1), 31)
    return () => clearInterval(t)
  }, [start])
  const el = acc + (start ? performance.now() - start : 0)
  return (
    <Panel>
      <p className="py-8 text-center font-display text-7xl tabular-nums sm:text-8xl">{clock(el, true)}</p>
      <div className="flex justify-center gap-3">
        <Btn className="px-6" onClick={() => (start ? (setAcc(el), setStart(null)) : setStart(performance.now()))}>
          {start ? <Pause className="size-4" /> : <Play className="size-4" />} {start ? "Pause" : "Start"}
        </Btn>
        <Btn variant="ghost" disabled={!start} onClick={() => setLaps([el, ...laps])}>
          <Flag className="size-4" /> Lap
        </Btn>
        <Btn variant="ghost" onClick={() => (setStart(null), setAcc(0), setLaps([]))}>
          <RotateCcw className="size-4" /> Reset
        </Btn>
      </div>
      {laps.length > 0 && (
        <div className="mx-auto mt-6 max-w-md">
          <Table head={["Lap", "Split", "Total"]} rows={laps.map((l, i) => [laps.length - i, clock(l - (laps[i + 1] ?? 0), true), clock(l, true)])} />
        </div>
      )}
    </Panel>
  )
}
function Countdown({ mode }: { mode: "timer" | "countdown" | "pomodoro" }) {
  const [mins, setMins] = useState(mode === "pomodoro" ? 25 : 5)
  const [secs, setSecs] = useState(0)
  const [target, setTarget] = useState(`${plusDays(30)}T00:00`)
  const [left, setLeft] = useState(mins * 60000)
  const [end, setEnd] = useState<number | null>(null)
  const [phase, setPhase] = useState<"Focus" | "Break">("Focus")
  const [rounds, setRounds] = useState(0)
  const now = useNow(200)
  useEffect(() => {
    if (!end) return
    const l = end - Date.now()
    if (l <= 0) {
      beep()
      setEnd(null)
      setLeft(0)
      if (mode === "pomodoro") {
        const next = phase === "Focus" ? "Break" : "Focus"
        if (phase === "Focus") setRounds((r) => r + 1)
        setPhase(next)
        const ms = (next === "Focus" ? mins : (rounds + 1) % 4 === 0 && phase === "Focus" ? 15 : 5) * 60000
        setLeft(ms)
        setEnd(Date.now() + ms)
      }
    } else setLeft(l)
  }, [now, end, mode, phase, mins, rounds])
  if (mode === "countdown") {
    const ms = new Date(target).getTime() - now.getTime()
    const s = Math.max(0, ms / 1000)
    return (
      <Panel>
        <label className="mx-auto block max-w-xs">
          <span className={kicker}>Count down to</span>
          <input type="datetime-local" className={cn(field, "mt-1")} value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <div className="mt-8 grid grid-cols-4 gap-3 text-center">
          {[
            [Math.floor(s / 86400), "Days"],
            [Math.floor((s % 86400) / 3600), "Hours"],
            [Math.floor((s % 3600) / 60), "Minutes"],
            [Math.floor(s % 60), "Seconds"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-2xl border bg-background py-6">
              <p className="font-display text-5xl tabular-nums sm:text-7xl">{v}</p>
              <p className={cn(kicker, "mt-2")}>{l}</p>
            </div>
          ))}
        </div>
        {ms <= 0 && <p className="mt-6 text-center text-lg font-medium">🎉 It&apos;s time!</p>}
      </Panel>
    )
  }
  const total = (mode === "pomodoro" ? (phase === "Focus" ? mins : 5) : mins) * 60000 + secs * 1000
  return (
    <Panel>
      {mode === "pomodoro" && (
        <p className="text-center">
          <span className={cn("rounded-full px-3 py-1 text-sm font-medium", phase === "Focus" ? "bg-red-500/15 text-red-700 dark:text-red-300" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300")}>
            {phase} · round {rounds + 1}
          </span>
        </p>
      )}
      <div className="relative mx-auto my-6 size-64">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r="45" fill="none" strokeWidth="5" className="stroke-muted" />
          <circle cx="50" cy="50" r="45" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-primary transition-all" strokeDasharray={283} strokeDashoffset={283 * (1 - left / (total || 1))} />
        </svg>
        <p className="absolute inset-0 flex items-center justify-center font-display text-5xl tabular-nums">{clock(left)}</p>
      </div>
      {!end && (
        <div className="mx-auto mb-4 flex max-w-xs gap-2">
          <label className="flex-1">
            <span className={kicker}>{mode === "pomodoro" ? "Focus minutes" : "Minutes"}</span>
            <input type="number" min={0} className={cn(field, "mt-1")} value={mins} onChange={(e) => (setMins(+e.target.value), setLeft(+e.target.value * 60000 + secs * 1000))} />
          </label>
          {mode === "timer" && (
            <label className="flex-1">
              <span className={kicker}>Seconds</span>
              <input type="number" min={0} max={59} className={cn(field, "mt-1")} value={secs} onChange={(e) => (setSecs(+e.target.value), setLeft(mins * 60000 + +e.target.value * 1000))} />
            </label>
          )}
        </div>
      )}
      <div className="flex justify-center gap-3">
        <Btn className="px-6" onClick={() => (end ? (setEnd(null)) : setEnd(Date.now() + (left || total)))}>
          {end ? <Pause className="size-4" /> : <Play className="size-4" />} {end ? "Pause" : "Start"}
        </Btn>
        <Btn variant="ghost" onClick={() => (setEnd(null), setLeft(total), setPhase("Focus"))}>
          <RotateCcw className="size-4" /> Reset
        </Btn>
      </div>
      {mode === "pomodoro" && <p className="mt-4 text-center text-sm text-muted-foreground">25 minutes focus, 5 minutes break, a 15-minute break every 4 rounds. A beep plays at each switch.</p>}
    </Panel>
  )
}

/* ── QR, barcodes, scanner ───────────────────────────────────────────────── */
function QrMaker({ fields, build, name }: { fields: Opt[]; build: (v: Vals) => string; name: string }) {
  const [v, setV] = useState<Vals>(() => defaults(fields))
  const [fg, setFg] = useState("#111111")
  const [bg, setBg] = useState("#ffffff")
  const [ec, setEc] = useState<"L" | "M" | "Q" | "H">("M")
  const [svg, setSvg] = useState("")
  const [png, setPng] = useState<Blob | null>(null)
  const text = build(v)
  useEffect(() => {
    if (!text) return
    const o = { errorCorrectionLevel: ec, margin: 2, color: { dark: fg, light: bg } }
    QRCode.toString(text, { ...o, type: "svg" }).then(setSvg).catch(() => setSvg(""))
    QRCode.toDataURL(text, { ...o, width: 1024 }).then(async (u) => setPng(await (await fetch(u)).blob())).catch(() => setPng(null))
  }, [text, fg, bg, ec])
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,24rem)_1fr]">
      <Panel title="Content">
        <Options opts={fields} vals={v} set={(k, x) => setV((p) => ({ ...p, [k]: x }))} cols={1} />
        <div className="mt-4 grid grid-cols-3 gap-3 border-t pt-4">
          <label>
            <span className={kicker}>Colour</span>
            <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="mt-1 h-9 w-full cursor-pointer rounded-lg border bg-background p-1" />
          </label>
          <label>
            <span className={kicker}>Background</span>
            <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="mt-1 h-9 w-full cursor-pointer rounded-lg border bg-background p-1" />
          </label>
          <label>
            <span className={kicker}>Error fix</span>
            <select className={cn(field, "mt-1")} value={ec} onChange={(e) => setEc(e.target.value as "M")}>
              <option value="L">Low</option>
              <option value="M">Medium</option>
              <option value="Q">High</option>
              <option value="H">Max</option>
            </select>
          </label>
        </div>
      </Panel>
      <Panel
        title="QR code"
        className="lg:sticky lg:top-6"
        action={
          <>
            <DownloadBtn blob={png} name={`${name}.png`} label="PNG" />
            <DownloadBtn blob={svg ? new Blob([svg], { type: "image/svg+xml" }) : null} name={`${name}.svg`} label="SVG" />
          </>
        }
      >
        <div className="mx-auto max-w-sm rounded-2xl border bg-white p-4" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-3 break-all text-center font-mono text-xs text-muted-foreground">{text}</p>
      </Panel>
    </div>
  )
}
const wifiEsc = (s: string) => s.replace(/([\;,:"])/g, "\\$1")

function Barcode({ format: fixed }: { format?: string }) {
  const [value, setValue] = useState(fixed === "EAN13" ? "590123412345" : fixed === "UPC" ? "03600029145" : "DHRUV-2026-0042")
  const [format, setFormat] = useState(fixed ?? "CODE128")
  const [text, setText] = useState(true)
  const [h, setH] = useState(100)
  const [color, setColor] = useState("#111111")
  const ref = useRef<SVGSVGElement>(null)
  const [err, setErr] = useState("")
  const [svg, setSvg] = useState("")
  useEffect(() => {
    if (!ref.current) return
    try {
      JsBarcode(ref.current, value, { format, displayValue: text, height: h, lineColor: color, background: "#ffffff", margin: 16, font: "monospace" })
      setErr("")
      setSvg(new XMLSerializer().serializeToString(ref.current))
    } catch (e) {
      setErr(String(e).includes("valid") || String(e).includes("invalid") ? `"${value}" isn't valid for ${format}.` : String(e))
      setSvg("")
    }
  }, [value, format, text, h, color])
  async function png() {
    const img = new Image()
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
    await img.decode()
    const c = document.createElement("canvas")
    c.width = img.width * 3
    c.height = img.height * 3
    const ctx = c.getContext("2d")!
    ctx.scale(3, 3)
    ctx.drawImage(img, 0, 0)
    c.toBlob((b) => b && save(b, `barcode-${value}.png`))
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <Panel title="Barcode">
        <div className="space-y-3">
          <label className="block">
            <span className={kicker}>Value</span>
            <input className={cn(field, "mt-1 font-mono")} value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          {!fixed && (
            <label className="block">
              <span className={kicker}>Format</span>
              <select className={cn(field, "mt-1")} value={format} onChange={(e) => setFormat(e.target.value)}>
                {["CODE128", "CODE39", "EAN13", "EAN8", "UPC", "ITF14", "MSI", "pharmacode", "codabar"].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className={kicker}>Height · {h}px</span>
            <input type="range" min={40} max={200} value={h} onChange={(e) => setH(+e.target.value)} className="w-full" />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={text} onChange={(e) => setText(e.target.checked)} /> Show text under the bars
          </label>
          <label className="block">
            <span className={kicker}>Bar colour</span>
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="mt-1 h-9 w-full cursor-pointer rounded-lg border bg-background p-1" />
          </label>
          {fixed === "EAN13" && <p className="text-xs text-muted-foreground">Enter 12 digits; the 13th check digit is added for you.</p>}
          {fixed === "UPC" && <p className="text-xs text-muted-foreground">Enter 11 digits; the check digit is added for you.</p>}
        </div>
      </Panel>
      <Panel title="Preview" action={<><Btn variant="ghost" className="py-1 text-xs" disabled={!svg} onClick={png}>PNG</Btn><DownloadBtn blob={svg ? new Blob([svg], { type: "image/svg+xml" }) : null} name={`barcode-${value}.svg`} label="SVG" /></>}>
        <div className="flex min-h-48 items-center justify-center overflow-auto rounded-xl border bg-white p-4">
          <svg ref={ref} className={err ? "hidden" : ""} />
          {err && <p className="text-sm text-red-600">{err}</p>}
        </div>
      </Panel>
    </div>
  )
}

function QrScanner() {
  const video = useRef<HTMLVideoElement>(null)
  const [result, setResult] = useState("")
  const [err, setErr] = useState("")
  const [on, setOn] = useState(false)
  const stream = useRef<MediaStream | null>(null)
  async function decode(c: HTMLCanvasElement) {
    const jsQR = (await import("jsqr")).default
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height)
    return jsQR(d.data, d.width, d.height)?.data ?? ""
  }
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), [])
  async function start() {
    setErr("")
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      video.current!.srcObject = stream.current
      await video.current!.play()
      setOn(true)
      const c = document.createElement("canvas")
      const loop = async () => {
        const v = video.current
        if (!v || !stream.current?.active) return
        c.width = v.videoWidth
        c.height = v.videoHeight
        c.getContext("2d")!.drawImage(v, 0, 0)
        const r = c.width ? await decode(c) : ""
        if (r) {
          setResult(r)
          stop()
        } else requestAnimationFrame(loop)
      }
      loop()
    } catch {
      setErr("Couldn't open the camera. Allow camera access, or upload a photo of the QR code instead.")
    }
  }
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop())
    setOn(false)
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Scan with camera" action={on ? <Btn variant="ghost" className="py-1 text-xs" onClick={stop}>Stop</Btn> : <Btn className="py-1 text-xs" onClick={start}>Start camera</Btn>}>
        <video ref={video} className={cn("aspect-video w-full rounded-xl bg-black object-cover", !on && "hidden")} muted playsInline />
        {!on && <p className="text-sm text-muted-foreground">Point your camera at a QR code. Video never leaves this page.</p>}
        <div className="mt-4">
          <Dropzone accept="image/*" compact label="…or drop a photo / screenshot of a QR code" onFiles={async (f) => {
            const { fileToCanvas } = await import("@/components/kit/runner")
            const r = await decode(await fileToCanvas(f[0]))
            setResult(r)
            setErr(r ? "" : "No QR code found in that image. Try a sharper or closer photo.")
          }} />
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      </Panel>
      <Panel title="Result" action={<CopyBtn text={result} />}>
        {result ? (
          <div className="space-y-3">
            <p className="break-all rounded-xl border bg-muted/40 p-3 font-mono text-sm">{result}</p>
            {/^https?:\/\//.test(result) && (
              <a href={result} target="_blank" rel="noopener noreferrer nofollow" className="inline-block rounded-full bg-foreground px-4 py-2 text-sm text-background">
                Open link ↗
              </a>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing scanned yet.</p>
        )}
      </Panel>
    </div>
  )
}

/* ── random ──────────────────────────────────────────────────────────────── */
const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n
function DiceRoller() {
  const [n, setN] = useState(2)
  const [sides, setSides] = useState(6)
  const [mod, setMod] = useState(0)
  const [rolls, setRolls] = useState<number[]>([])
  const [hist, setHist] = useState<string[]>([])
  const roll = () => {
    const r = Array.from({ length: n }, () => rnd(sides) + 1)
    setRolls(r)
    setHist((h) => [`${n}d${sides}${mod ? (mod > 0 ? "+" : "") + mod : ""} → ${r.join(" + ")}${mod ? ` ${mod > 0 ? "+" : "-"} ${Math.abs(mod)}` : ""} = ${r.reduce((a, b) => a + b, 0) + mod}`, ...h].slice(0, 15))
  }
  const face = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"]
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_1fr]">
      <Panel title="Dice">
        <div className="space-y-3">
          <label className="block">
            <span className={kicker}>How many dice</span>
            <input type="number" min={1} max={100} className={cn(field, "mt-1")} value={n} onChange={(e) => setN(Math.max(1, Math.min(100, +e.target.value)))} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {[4, 6, 8, 10, 12, 20, 100].map((s) => (
              <button key={s} type="button" onClick={() => setSides(s)} className={cn("rounded-full border px-3 py-1 text-sm", sides === s ? "bg-foreground text-background" : "bg-background")}>
                d{s}
              </button>
            ))}
          </div>
          <label className="block">
            <span className={kicker}>Modifier</span>
            <input type="number" className={cn(field, "mt-1")} value={mod} onChange={(e) => setMod(+e.target.value)} />
          </label>
          <Btn className="w-full py-3" onClick={roll}>
            Roll {n}d{sides}
          </Btn>
        </div>
      </Panel>
      <Panel title="Result">
        <div className="flex min-h-32 flex-wrap items-center justify-center gap-3">
          {rolls.map((r, i) => (
            <span key={`${i}-${r}-${hist.length}`} className="flex size-16 animate-in zoom-in-50 items-center justify-center rounded-2xl border-2 bg-background text-3xl font-bold shadow-sm">
              {sides === 6 ? face[r] : r}
            </span>
          ))}
        </div>
        {rolls.length > 0 && <p className="mt-4 text-center font-display text-5xl">{rolls.reduce((a, b) => a + b, 0) + mod}</p>}
        {hist.length > 0 && (
          <ul className="mt-6 space-y-1 border-t pt-4 font-mono text-xs text-muted-foreground">
            {hist.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

/* ── BMI etc. helpers ────────────────────────────────────────────────────── */
const bmiCat = (b: number) => (b < 18.5 ? "Underweight" : b < 25 ? "Healthy weight" : b < 30 ? "Overweight" : "Obese")

/* ── loans ───────────────────────────────────────────────────────────────── */
export function emi(p: number, annual: number, months: number) {
  const r = annual / 1200
  return r === 0 ? p / months : (p * r * (1 + r) ** months) / ((1 + r) ** months - 1)
}
export function schedule(p: number, annual: number, months: number) {
  const m = emi(p, annual, months)
  const r = annual / 1200
  let bal = p
  const rows: (string | number)[][] = []
  for (let k = 1; k <= months; k++) {
    const int = bal * r
    const prin = m - int
    bal = Math.max(0, bal - prin)
    rows.push([k, money(m), money(prin), money(int), money(bal)])
  }
  return { m, rows }
}

const specs: SpecMap = {
  "scientific-calculator": { type: "custom", C: () => <SciCalc /> },
  "scientific-calculator-pro": { type: "custom", C: () => <SciCalc pro /> },
  "world-clock": { type: "custom", C: WorldClock },
  "timezone-converter": { type: "custom", C: TzConverter },
  stopwatch: { type: "custom", C: Stopwatch },
  timer: { type: "custom", C: () => <Countdown mode="timer" /> },
  "countdown-timer": { type: "custom", C: () => <Countdown mode="countdown" /> },
  "pomodoro-timer": { type: "custom", C: () => <Countdown mode="pomodoro" /> },
  "qr-scanner": { type: "custom", C: QrScanner },
  "qr-generator": { type: "custom", C: () => <QrMaker name="qr-code" fields={[{ key: "t", label: "Text or URL", type: "textarea", def: "https://dhruvagrawat.com" }]} build={(v) => v.t} /> },
  "wifi-qr": {
    type: "custom",
    C: () => (
      <QrMaker
        name="wifi-qr"
        fields={[
          { key: "ssid", label: "Network name (SSID)", type: "text", def: "My Home WiFi" },
          { key: "pass", label: "Password", type: "text", def: "supersecret123" },
          { key: "sec", label: "Security", type: "select", def: "WPA", choices: [["WPA", "WPA/WPA2/WPA3"], ["WEP", "WEP"], ["nopass", "None (open)"]] },
          { key: "hidden", label: "Hidden network", type: "bool", def: false },
        ]}
        build={(v) => `WIFI:T:${v.sec};S:${wifiEsc(v.ssid)};${v.sec === "nopass" ? "" : `P:${wifiEsc(v.pass)};`}${v.hidden ? "H:true;" : ""};`}
      />
    ),
  },
  "vcard-qr": {
    type: "custom",
    C: () => (
      <QrMaker
        name="contact-qr"
        fields={[
          { key: "first", label: "First name", type: "text", def: "Ada" },
          { key: "last", label: "Last name", type: "text", def: "Lovelace" },
          { key: "org", label: "Company", type: "text", def: "Analytical Engines Ltd" },
          { key: "title", label: "Job title", type: "text", def: "Engineer" },
          { key: "tel", label: "Phone", type: "text", def: "+44 20 7946 0000" },
          { key: "email", label: "Email", type: "text", def: "ada@example.com" },
          { key: "url", label: "Website", type: "text", def: "https://example.com" },
        ]}
        build={(v) => ["BEGIN:VCARD", "VERSION:3.0", `N:${v.last};${v.first};;;`, `FN:${v.first} ${v.last}`, v.org && `ORG:${v.org}`, v.title && `TITLE:${v.title}`, v.tel && `TEL;TYPE=CELL:${v.tel}`, v.email && `EMAIL:${v.email}`, v.url && `URL:${v.url}`, "END:VCARD"].filter(Boolean).join("\n")}
      />
    ),
  },
  "barcode-generator": { type: "custom", C: () => <Barcode /> },
  "ean-barcode": { type: "custom", C: () => <Barcode format="EAN13" /> },
  "upc-barcode": { type: "custom", C: () => <Barcode format="UPC" /> },
  "dice-roller": { type: "custom", C: DiceRoller },

  "length-converter": converter("length", 1, "m"),
  "weight-converter": converter("weight", 1, "kg"),
  "speed-converter": converter("speed", 100, "km/h"),
  "area-converter": converter("area", 1000, "ft²"),
  "volume-converter": converter("volume", 1, "l"),
  "bytes-converter": converter("bytes", 1, "GB"),
  "temperature-converter": calc([N("v", "Temperature", 37), { key: "from", label: "From", type: "select", def: "C", choices: [["C", "Celsius"], ["F", "Fahrenheit"], ["K", "Kelvin"], ["R", "Rankine"]] }], (v) => {
    need(v.v)
    const c = v.from === "C" ? v.v : v.from === "F" ? ((v.v - 32) * 5) / 9 : v.from === "K" ? v.v - 273.15 : ((v.v - 491.67) * 5) / 9
    if (c < -273.15) throw new Error("That's below absolute zero")
    return { stats: [{ label: "Celsius", value: `${num(c)} °C` }, { label: "Fahrenheit", value: `${num((c * 9) / 5 + 32)} °F` }, { label: "Kelvin", value: `${num(c + 273.15)} K` }, { label: "Rankine", value: `${num(((c + 273.15) * 9) / 5)} °R` }] }
  }),
  "aspect-ratio": calc([N("w", "Width", 1920), N("h", "Height", 1080), N("nw", "New width (to scale)", 1280)], (v) => {
    need(v.w, v.h)
    const g = gcd(Math.round(v.w), Math.round(v.h)) || 1
    return { stats: [{ label: "Ratio", value: `${Math.round(v.w) / g}:${Math.round(v.h) / g}`, big: true }, { label: "Decimal", value: num(v.w / v.h, 4) }, { label: `Height at width ${v.nw}`, value: num((v.nw * v.h) / v.w, 1) }, { label: "Orientation", value: v.w > v.h ? "Landscape" : v.w < v.h ? "Portrait" : "Square" }] }
  }),
  "resolution-calculator": calc([N("w", "Width (px)", 3840), N("h", "Height (px)", 2160), N("s", "Scale %", 50)], (v) => {
    need(v.w, v.h, v.s)
    const W = Math.round((v.w * v.s) / 100)
    const H = Math.round((v.h * v.s) / 100)
    const mp = (v.w * v.h) / 1e6
    return { stats: [{ label: "Scaled size", value: `${W} × ${H}`, big: true }, { label: "Megapixels", value: num(mp, 2) }, { label: "Pixels", value: (v.w * v.h).toLocaleString() }, { label: "Print at 300 DPI", value: `${num(v.w / 300 * 2.54, 1)} × ${num(v.h / 300 * 2.54, 1)} cm` }], table: { head: ["Common size", "Resolution"], rows: [["720p HD", "1280 × 720"], ["1080p Full HD", "1920 × 1080"], ["1440p QHD", "2560 × 1440"], ["4K UHD", "3840 × 2160"], ["8K", "7680 × 4320"]] } }
  }),
  "roman-numerals": calc([{ key: "v", label: "Number or Roman numeral", type: "text", def: "2026" }], (v) => {
    const s = String(v.v).trim()
    return /^\d+$/.test(s) ? { stats: [{ label: "Roman numeral", value: toRoman(+s), big: true }] } : { stats: [{ label: "Number", value: fromRoman(s), big: true }] }
  }),
  "number-to-words": calc([N("v", "Number", 1234567), { key: "sys", label: "Grouping", type: "select", def: "intl", choices: [["intl", "International (million)"], ["indian", "Indian (lakh, crore)"]] }], (v) => {
    need(v.v)
    const w = numberToWords(v.v, v.sys)
    const dec = String(v.v).split(".")[1]
    return { stats: [{ label: "In words", value: (w + (dec ? ` point ${[...dec].map((d) => ONES[+d]).join(" ")}` : "")).replace(/^./, (c) => c.toUpperCase()), big: true }, { label: "Formatted", value: v.v.toLocaleString(v.sys === "indian" ? "en-IN" : "en-US") }] }
  }),
  "percentage-change": calc([N("a", "From", 80), N("b", "To", 100)], (v) => {
    need(v.a, v.b)
    const ch = ((v.b - v.a) / Math.abs(v.a)) * 100
    return { stats: [{ label: ch >= 0 ? "Increase" : "Decrease", value: `${num(Math.abs(ch))}%`, big: true }, { label: "Difference", value: num(v.b - v.a) }, { label: "Percentage difference", value: `${num((Math.abs(v.a - v.b) / ((v.a + v.b) / 2)) * 100)}%` }, { label: "Multiplier", value: `×${num(v.b / v.a, 4)}` }] }
  }),
  "ratio-calculator": calc([N("a", "A", 4), N("b", "B", 6), N("c", "C (to scale A)", 10)], (v) => {
    need(v.a, v.b)
    const g = gcd(Math.round(v.a * 1000), Math.round(v.b * 1000)) / 1000 || 1
    return { stats: [{ label: "Simplified", value: `${num(v.a / g)} : ${num(v.b / g)}`, big: true }, { label: `${v.c} : ?`, value: num((v.c * v.b) / v.a, 4) }, { label: "As decimal", value: num(v.a / v.b, 4) }, { label: "A share", value: `${num((v.a / (v.a + v.b)) * 100)}%` }] }
  }),
  "proportion-calculator": calc([N("a", "A", 3), N("b", "is to B", 4), N("c", "as C", 9)], (v) => {
    need(v.a, v.b, v.c)
    return { stats: [{ label: "D", value: num((v.b * v.c) / v.a, 6), big: true, hint: `${v.a} : ${v.b} = ${v.c} : D` }] }
  }),
  "cagr-calculator": calc([N("a", "Starting value", 10000), N("b", "Ending value", 25000), N("y", "Years", 5)], (v) => {
    need(v.a, v.b, v.y)
    const c = ((v.b / v.a) ** (1 / v.y) - 1) * 100
    return { stats: [{ label: "CAGR", value: `${num(c)}%`, big: true }, { label: "Total growth", value: `${num((v.b / v.a - 1) * 100)}%` }, { label: "Multiple", value: `×${num(v.b / v.a)}` }] }
  }),
  "compound-interest": calc([N("p", "Principal", 100000), N("r", "Annual rate", 8, { suffix: "%" }), N("y", "Years", 10), { key: "n", label: "Compounded", type: "select", def: "12", choices: [["1", "Yearly"], ["2", "Half-yearly"], ["4", "Quarterly"], ["12", "Monthly"], ["365", "Daily"]] }, N("m", "Monthly addition", 0), CUR], (v) => {
    need(v.p, v.r, v.y)
    const n = Number(v.n)
    const rows: (string | number)[][] = []
    let bal = v.p
    let paid = v.p
    for (let y = 1; y <= Math.min(100, v.y); y++) {
      for (let k = 0; k < n; k++) {
        bal *= 1 + v.r / 100 / n
        bal += (v.m * 12) / n
        paid += (v.m * 12) / n
      }
      rows.push([y, money(paid, v.cur), money(bal - paid, v.cur), money(bal, v.cur)])
    }
    return { stats: [{ label: "Final amount", value: money(bal, v.cur), big: true }, { label: "Total invested", value: money(paid, v.cur) }, { label: "Interest earned", value: money(bal - paid, v.cur) }], table: { head: ["Year", "Invested", "Interest", "Balance"], rows } }
  }),
  "loan-calculator": calc([N("p", "Loan amount", 500000), N("r", "Interest rate (yearly)", 10.5, { suffix: "%" }), N("y", "Term (years)", 5), CUR], (v) => {
    need(v.p, v.r, v.y)
    const { m, rows } = schedule(v.p, v.r, Math.round(v.y * 12))
    const total = m * Math.round(v.y * 12)
    return { stats: [{ label: "Monthly payment", value: money(m, v.cur), big: true }, { label: "Total interest", value: money(total - v.p, v.cur) }, { label: "Total paid", value: money(total, v.cur) }], table: { head: ["Month", "Payment", "Principal", "Interest", "Balance"], rows } }
  }),
  "simple-interest": calc([N("p", "Principal", 10000), N("r", "Rate per year", 6, { suffix: "%" }), N("t", "Time (years)", 3), CUR], (v) => {
    need(v.p, v.r, v.t)
    const i = (v.p * v.r * v.t) / 100
    return { stats: [{ label: "Interest", value: money(i, v.cur), big: true }, { label: "Total amount", value: money(v.p + i, v.cur) }, { label: "Per year", value: money(i / v.t, v.cur) }] }
  }),
  "inflation-calculator": calc([N("a", "Amount today", 100000), N("r", "Inflation rate", 6, { suffix: "%" }), N("y", "Years", 10), CUR], (v) => {
    need(v.a, v.r, v.y)
    const f = (1 + v.r / 100) ** v.y
    return { stats: [{ label: `Cost of the same things in ${v.y} years`, value: money(v.a * f, v.cur), big: true }, { label: `What ${money(v.a, v.cur)} will be worth then`, value: money(v.a / f, v.cur) }, { label: "Purchasing power lost", value: `${num((1 - 1 / f) * 100)}%` }] }
  }),
  "savings-goal": calc([N("goal", "Goal amount", 1000000), N("have", "Saved so far", 50000), N("y", "Years to goal", 5), N("r", "Expected return", 7, { suffix: "%" }), CUR], (v) => {
    need(v.goal, v.have, v.y, v.r)
    const n = v.y * 12
    const r = v.r / 1200
    const fvHave = v.have * (1 + r) ** n
    const need_ = Math.max(0, v.goal - fvHave)
    const m = r === 0 ? need_ / n : (need_ * r) / ((1 + r) ** n - 1)
    return { stats: [{ label: "Save each month", value: money(m, v.cur), big: true }, { label: "Total you put in", value: money(m * n + v.have, v.cur) }, { label: "Growth from returns", value: money(v.goal - (m * n + v.have), v.cur) }] }
  }),
  "rule-of-72": calc([N("r", "Annual return", 8, { suffix: "%" })], (v) => {
    need(v.r)
    return { stats: [{ label: "Years to double (rule of 72)", value: num(72 / v.r, 1), big: true }, { label: "Exact", value: `${num(Math.log(2) / Math.log(1 + v.r / 100), 2)} years` }, { label: "To triple", value: `${num(Math.log(3) / Math.log(1 + v.r / 100), 1)} years` }] }
  }),
  "unit-price": calc([N("p1", "Item A price", 120), N("q1", "Item A quantity", 500), N("p2", "Item B price", 210), N("q2", "Item B quantity", 1000), { key: "u", label: "Unit", type: "text", def: "g" }], (v) => {
    need(v.p1, v.q1, v.p2, v.q2)
    const a = v.p1 / v.q1
    const b = v.p2 / v.q2
    return { stats: [{ label: "Better value", value: a < b ? "Item A" : a > b ? "Item B" : "Same", big: true, hint: a !== b ? `${num((Math.abs(a - b) / Math.max(a, b)) * 100)}% cheaper per ${v.u}` : undefined }, { label: `A per ${v.u}`, value: num(a, 4) }, { label: `B per ${v.u}`, value: num(b, 4) }, { label: `A per 100 ${v.u}`, value: num(a * 100) }, { label: `B per 100 ${v.u}`, value: num(b * 100) }] }
  }),
  "split-bill": calc([N("bill", "Bill total", 2450), N("tip", "Tip", 10, { suffix: "%" }), N("n", "People", 4), { key: "round", label: "Round up each share", type: "bool", def: true }, CUR], (v) => {
    need(v.bill, v.tip, v.n)
    const total = v.bill * (1 + v.tip / 100)
    const each = total / v.n
    const r = v.round ? Math.ceil(each) : each
    return { stats: [{ label: "Each person pays", value: money(r, v.cur), big: true }, { label: "Tip", value: money(total - v.bill, v.cur) }, { label: "Total", value: money(total, v.cur) }, ...(v.round ? [{ label: "Extra from rounding", value: money(r * v.n - total, v.cur) }] : [])] }
  }),
  "tip-calculator": calc([N("bill", "Bill", 1200), N("tip", "Tip", 15, { suffix: "%" }), N("n", "Split between", 1), CUR], (v) => {
    need(v.bill, v.tip, v.n)
    const t = (v.bill * v.tip) / 100
    return { stats: [{ label: "Tip", value: money(t, v.cur), big: true }, { label: "Total", value: money(v.bill + t, v.cur) }, { label: "Per person", value: money((v.bill + t) / Math.max(1, v.n), v.cur) }], table: { head: ["Tip %", "Tip", "Total"], rows: [10, 12, 15, 18, 20, 25].map((p) => [`${p}%`, money((v.bill * p) / 100, v.cur), money(v.bill * (1 + p / 100), v.cur)]) } }
  }),
  "discount-calculator": calc([N("p", "Original price", 2999), N("d", "Discount", 25, { suffix: "%" }), N("extra", "Extra discount", 0, { suffix: "%" }), N("tax", "Tax", 0, { suffix: "%" }), CUR], (v) => {
    need(v.p, v.d)
    const after = v.p * (1 - v.d / 100) * (1 - (v.extra || 0) / 100)
    const final = after * (1 + (v.tax || 0) / 100)
    return { stats: [{ label: "You pay", value: money(final, v.cur), big: true }, { label: "You save", value: money(v.p - after, v.cur) }, { label: "Effective discount", value: `${num((1 - after / v.p) * 100)}%` }] }
  }),
  "fuel-cost-calculator": calc([N("d", "Distance", 350, { suffix: "km" }), N("e", "Fuel economy", 15, { suffix: "km/l" }), N("p", "Fuel price per litre", 103), N("n", "People sharing", 1), { key: "rt", label: "Return trip", type: "bool", def: false }, CUR], (v) => {
    need(v.d, v.e, v.p)
    const km = v.d * (v.rt ? 2 : 1)
    const l = km / v.e
    return { stats: [{ label: "Fuel cost", value: money(l * v.p, v.cur), big: true }, { label: "Fuel needed", value: `${num(l)} l` }, { label: "Per person", value: money((l * v.p) / Math.max(1, v.n), v.cur) }, { label: "Cost per km", value: money(v.p / v.e, v.cur) }] }
  }),
  "electricity-cost-calculator": calc([N("w", "Power", 1500, { suffix: "W" }), N("h", "Hours per day", 4), N("rate", "Price per kWh", 8), N("days", "Days", 30), CUR], (v) => {
    need(v.w, v.h, v.rate, v.days)
    const kwh = (v.w / 1000) * v.h
    return { stats: [{ label: `Cost for ${v.days} days`, value: money(kwh * v.days * v.rate, v.cur), big: true }, { label: "Per day", value: money(kwh * v.rate, v.cur) }, { label: "Per year", value: money(kwh * 365 * v.rate, v.cur) }, { label: "Energy per day", value: `${num(kwh)} kWh` }] }
  }),
  "average-calculator": { type: "stats", sample: "12, 18, 25, 31, 9", run: (s) => {
    const n = (s.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
    if (!n.length) throw new Error("Enter some numbers")
    const sum = n.reduce((a, b) => a + b, 0)
    const sorted = [...n].sort((a, b) => a - b)
    return { stats: [{ label: "Average (mean)", value: num(sum / n.length, 4), big: true }, { label: "Sum", value: num(sum, 4) }, { label: "Count", value: n.length }, { label: "Median", value: num(n.length % 2 ? sorted[(n.length - 1) / 2] : (sorted[n.length / 2 - 1] + sorted[n.length / 2]) / 2, 4) }, { label: "Min", value: num(sorted[0]) }, { label: "Max", value: num(sorted.at(-1)!) }] }
  } },
  "weighted-average": { type: "stats", sample: "85 30\n92 30\n78 40", placeholder: "One per line: value weight", run: (s) => {
    const rows = s.split("\n").map((l) => l.match(/-?\d+(?:\.\d+)?/g)?.map(Number)).filter((r): r is number[] => !!r && r.length >= 2)
    if (!rows.length) throw new Error("Enter one value and its weight per line")
    const w = rows.reduce((a, r) => a + r[1], 0)
    const ws = rows.reduce((a, r) => a + r[0] * r[1], 0)
    return { stats: [{ label: "Weighted average", value: num(ws / w, 4), big: true }, { label: "Total weight", value: num(w) }, { label: "Plain average", value: num(rows.reduce((a, r) => a + r[0], 0) / rows.length, 4) }], table: { head: ["Value", "Weight", "Share"], rows: rows.map((r) => [r[0], r[1], `${num((r[1] / w) * 100)}%`]) } }
  } },
  "prime-checker": calc([N("n", "Number", 97)], (v) => {
    need(v.n)
    const n = Math.floor(v.n)
    if (n > Number.MAX_SAFE_INTEGER) throw new Error("Too big")
    const f: number[] = []
    let x = n
    for (let d = 2; d * d <= x && f.length < 64; d++) while (x % d === 0) (f.push(d), (x /= d))
    if (x > 1) f.push(x)
    const prime = n > 1 && f.length === 1
    let next = n + 1
    const isP = (k: number) => { if (k < 2) return false; for (let d = 2; d * d <= k; d++) if (k % d === 0) return false; return true }
    while (!isP(next)) next++
    let prev = n - 1
    while (prev > 1 && !isP(prev)) prev--
    return { stats: [{ label: `Is ${n} prime?`, value: prime ? "Yes, it's prime" : n < 2 ? "No" : "No", big: true }, { label: "Prime factors", value: n > 1 ? f.join(" × ") : "–" }, { label: "Previous prime", value: prev > 1 ? prev : "–" }, { label: "Next prime", value: next }] }
  }),
  "gcd-lcm": { type: "stats", sample: "12, 18, 30", run: (s) => {
    const n = (s.match(/\d+/g) ?? []).map(Number).filter((x) => x > 0)
    if (n.length < 2) throw new Error("Enter at least two whole numbers")
    const g = n.reduce(gcd)
    const l = n.reduce((a, b) => (a / gcd(a, b)) * b)
    return { stats: [{ label: "GCD (HCF)", value: g, big: true }, { label: "LCM", value: l.toLocaleString() }] }
  } },
  "factorial-calculator": calc([N("n", "n", 20)], (v) => {
    const n = Math.floor(v.n)
    if (!(n >= 0 && n <= 1000)) throw new Error("Pick a whole number from 0 to 1000")
    let r = BigInt(1)
    for (let k = 2; k <= n; k++) r *= BigInt(k)
    const s = r.toString()
    return { stats: [{ label: `${n}!`, value: s.length > 40 ? `${s[0]}.${s.slice(1, 12)} × 10^${s.length - 1}` : BigInt(s).toLocaleString(), big: true }, { label: "Digits", value: s.length }, { label: "Trailing zeros", value: s.length - s.replace(/0+$/, "").length }], text: s }
  }),
  "exponent-calculator": calc([N("b", "Base", 2), N("e", "Exponent", 10)], (v) => {
    need(v.b, v.e)
    const r = v.b ** v.e
    return { stats: [{ label: `${v.b}^${v.e}`, value: Math.abs(r) >= 1e21 || (Math.abs(r) < 1e-6 && r !== 0) ? r.toExponential(8) : num(r, 10), big: true }, { label: "Scientific", value: r.toExponential(6) }, ...(v.e !== 0 ? [{ label: `${v.e}th root of ${v.b}`, value: num(v.b ** (1 / v.e), 10) }] : [])] }
  }),
  "logarithm-calculator": calc([N("x", "Number", 1000), N("b", "Base", 10)], (v) => {
    need(v.x, v.b)
    if (v.x <= 0) throw new Error("Logarithms need a positive number")
    return { stats: [{ label: `log${v.b}(${v.x})`, value: num(Math.log(v.x) / Math.log(v.b), 10), big: true }, { label: "Natural log (ln)", value: num(Math.log(v.x), 10) }, { label: "log₁₀", value: num(Math.log10(v.x), 10) }, { label: "log₂", value: num(Math.log2(v.x), 10) }] }
  }),
  "modulo-calculator": calc([N("a", "Dividend", 17), N("b", "Divisor", 5)], (v) => {
    need(v.a, v.b)
    if (v.b === 0) throw new Error("Can't divide by zero")
    return { stats: [{ label: `${v.a} mod ${v.b}`, value: ((v.a % v.b) + Math.abs(v.b)) % Math.abs(v.b), big: true, hint: "Always non-negative (mathematical modulo)" }, { label: "Remainder (JS %)", value: v.a % v.b }, { label: "Quotient", value: Math.trunc(v.a / v.b) }, { label: "Exact division", value: num(v.a / v.b, 8) }] }
  }),
  "quadratic-solver": calc([N("a", "a", 1), N("b", "b", -3), N("c", "c", 2)], (v) => {
    need(v.a, v.b, v.c)
    if (v.a === 0) throw new Error("a can't be 0 (that's a linear equation)")
    const D = v.b ** 2 - 4 * v.a * v.c
    const vx = -v.b / (2 * v.a)
    const roots = D >= 0 ? [num((-v.b + Math.sqrt(D)) / (2 * v.a), 8), num((-v.b - Math.sqrt(D)) / (2 * v.a), 8)] : [`${num(vx, 6)} + ${num(Math.sqrt(-D) / (2 * Math.abs(v.a)), 6)}i`, `${num(vx, 6)} − ${num(Math.sqrt(-D) / (2 * Math.abs(v.a)), 6)}i`]
    return { stats: [{ label: "Roots", value: D === 0 ? `x = ${roots[0]}` : `x₁ = ${roots[0]}, x₂ = ${roots[1]}`, big: true }, { label: "Discriminant", value: num(D, 6), hint: D > 0 ? "Two real roots" : D === 0 ? "One repeated root" : "Two complex roots" }, { label: "Vertex", value: `(${num(vx, 6)}, ${num(v.a * vx * vx + v.b * vx + v.c, 6)})` }, { label: "Equation", value: `${v.a}x² ${v.b < 0 ? "−" : "+"} ${Math.abs(v.b)}x ${v.c < 0 ? "−" : "+"} ${Math.abs(v.c)} = 0` }] }
  }),
  "fraction-calculator": calc([{ key: "a", label: "First fraction", type: "text", def: "3/4" }, { key: "op", label: "Operation", type: "select", def: "+", choices: [["+", "+ Add"], ["-", "− Subtract"], ["*", "× Multiply"], ["/", "÷ Divide"]] }, { key: "b", label: "Second fraction", type: "text", def: "1 1/2" }], (v) => {
    const [a, b] = [frac(v.a), frac(v.b)]
    const r = simp(v.op === "+" ? [a[0] * b[1] + b[0] * a[1], a[1] * b[1]] : v.op === "-" ? [a[0] * b[1] - b[0] * a[1], a[1] * b[1]] : v.op === "*" ? [a[0] * b[0], a[1] * b[1]] : [a[0] * b[1], a[1] * b[0]])
    return { stats: [{ label: "Result", value: fracStr(r), big: true }, { label: "Mixed number", value: mixedStr(r) }, { label: "Decimal", value: num(r[0] / r[1], 8) }, { label: "Percent", value: `${num((r[0] / r[1]) * 100, 4)}%` }] }
  }),
  "time-calculator": calc([{ key: "a", label: "Time", type: "text", def: "2:45:30", hint: "h:mm:ss or h:mm" }, { key: "op", label: "Operation", type: "select", def: "+", choices: [["+", "Add"], ["-", "Subtract"]] }, { key: "b", label: "Time", type: "text", def: "1:20:45" }], (v) => {
    const sec = (t: string) => {
      const p = t.trim().split(":").map(Number)
      if (p.some(Number.isNaN)) throw new Error(`"${t}" isn't a time like 1:30:00`)
      return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 3600 + p[1] * 60 : p[0] * 60
    }
    const r = v.op === "+" ? sec(v.a) + sec(v.b) : sec(v.a) - sec(v.b)
    const a = Math.abs(r)
    return { stats: [{ label: "Result", value: `${r < 0 ? "−" : ""}${Math.floor(a / 3600)}:${pad((a % 3600) / 60)}:${pad(a % 60)}`, big: true }, { label: "Total minutes", value: num(r / 60) }, { label: "Total hours", value: num(r / 3600, 4) }, { label: "Total seconds", value: r }] }
  }),
  "duration-calculator": calc([{ key: "a", label: "Start", type: "time", def: "09:15" }, { key: "b", label: "End", type: "time", def: "17:45" }, N("brk", "Break", 30, { suffix: "min" })], (v) => {
    const m = (t: string) => +t.split(":")[0] * 60 + +t.split(":")[1]
    let d = m(v.b) - m(v.a)
    if (d < 0) d += 1440
    d -= v.brk || 0
    return { stats: [{ label: "Duration", value: `${Math.floor(d / 60)} h ${d % 60} min`, big: true }, { label: "Decimal hours", value: num(d / 60) }, { label: "Minutes", value: d }] }
  }),
  "date-difference": calc([{ key: "a", label: "Start date", type: "date", def: "2026-01-01" }, { key: "b", label: "End date", type: "date", def: today() }, { key: "inc", label: "Include end date", type: "bool", def: false }], (v) => {
    const a = D(v.a)
    const b = D(v.b)
    const days = Math.round(Math.abs(+b - +a) / 864e5) + (v.inc ? 1 : 0)
    const { y, m, d } = ymd(a, b)
    return { stats: [{ label: "Difference", value: `${y ? `${y} y ` : ""}${m ? `${m} m ` : ""}${d} d`, big: true }, { label: "Days", value: days.toLocaleString() }, { label: "Weeks", value: `${Math.floor(days / 7)} w ${days % 7} d` }, { label: "Months (approx.)", value: num(days / 30.4375, 1) }, { label: "Hours", value: (days * 24).toLocaleString() }, { label: "Working days", value: workingDays(a, b, new Set(), false).toLocaleString() }] }
  }),
  "working-days": calc([{ key: "a", label: "From", type: "date", def: today() }, { key: "b", label: "To", type: "date", def: plusDays(30) }, { key: "sat", label: "Saturday is a working day", type: "bool", def: false }, { key: "hol", label: "Holidays (YYYY-MM-DD, comma separated)", type: "textarea", def: "" }], (v) => {
    const hol = new Set(String(v.hol).split(/[,\s]+/).filter(Boolean))
    const a = D(v.a)
    const b = D(v.b)
    const total = Math.round(Math.abs(+b - +a) / 864e5) + 1
    const w = workingDays(a, b, hol, v.sat)
    return { stats: [{ label: "Working days", value: w, big: true }, { label: "Calendar days", value: total }, { label: "Weekend / holidays", value: total - w }] }
  }),
  "add-days": calc([{ key: "a", label: "Start date", type: "date", def: today() }, N("n", "Add (use − to subtract)", 90), { key: "unit", label: "Unit", type: "select", def: "days", choices: ["days", "weeks", "months", "years", "working days"] }], (v) => {
    need(v.n)
    const d = D(v.a)
    if (v.unit === "days") d.setDate(d.getDate() + v.n)
    if (v.unit === "weeks") d.setDate(d.getDate() + v.n * 7)
    if (v.unit === "months") d.setMonth(d.getMonth() + v.n)
    if (v.unit === "years") d.setFullYear(d.getFullYear() + v.n)
    if (v.unit === "working days") {
      let left = Math.abs(v.n)
      const step = Math.sign(v.n) || 1
      while (left > 0) {
        d.setDate(d.getDate() + step)
        if (d.getDay() % 6 !== 0) left--
      }
    }
    return { stats: [{ label: "Result", value: d.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }), big: true }, { label: "ISO date", value: d.toISOString().slice(0, 10) }, { label: "Week number", value: isoWeek(d).week }] }
  }),
  "week-number": calc([{ key: "a", label: "Date", type: "date", def: today() }], (v) => {
    const d = D(v.a)
    const w = isoWeek(d)
    const doy = Math.floor((+d - +new Date(d.getFullYear(), 0, 0)) / 864e5)
    return { stats: [{ label: "ISO week", value: `Week ${w.week}`, big: true, hint: `${w.year}-W${String(w.week).padStart(2, "0")}` }, { label: "Day of year", value: doy }, { label: "Quarter", value: `Q${Math.floor(d.getMonth() / 3) + 1}` }, { label: "Weekday", value: d.toLocaleDateString(undefined, { weekday: "long" }) }, { label: "Days left in year", value: (new Date(d.getFullYear(), 11, 31).getTime() - +d) / 864e5 }] }
  }),
  "iso-8601-formatter": calc([{ key: "a", label: "Date & time (any format)", type: "text", def: new Date().toString().slice(0, 24) }], (v) => {
    const d = /^\d{9,13}$/.test(v.a.trim()) ? new Date(+v.a * (v.a.trim().length <= 10 ? 1000 : 1)) : new Date(v.a)
    if (Number.isNaN(+d)) throw new Error("Couldn't understand that date")
    const off = -d.getTimezoneOffset()
    const local = new Date(+d + off * 6e4).toISOString().slice(0, 19) + `${off >= 0 ? "+" : "-"}${pad(Math.abs(off) / 60)}:${pad(Math.abs(off) % 60)}`
    return { stats: [{ label: "ISO 8601 (UTC)", value: d.toISOString(), big: true }, { label: "ISO with your offset", value: local }, { label: "Date only", value: d.toISOString().slice(0, 10) }, { label: "Week date", value: `${isoWeek(d).year}-W${pad(isoWeek(d).week)}-${d.getDay() || 7}` }, { label: "RFC 2822", value: d.toUTCString() }, { label: "Unix seconds", value: Math.floor(+d / 1000) }] }
  }),
  "relative-time": calc([{ key: "a", label: "Date & time", type: "text", def: new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 16) }], (v) => {
    const d = /^\d{9,13}$/.test(v.a.trim()) ? new Date(+v.a * (v.a.trim().length <= 10 ? 1000 : 1)) : new Date(v.a)
    if (Number.isNaN(+d)) throw new Error("Couldn't understand that date")
    return { stats: [{ label: "Relative", value: relTime(+d - Date.now()), big: true }, { label: "Exact", value: d.toLocaleString() }] }
  }),
  "bmi-calculator": calc([{ key: "u", label: "Units", type: "select", def: "metric", choices: [["metric", "Metric (kg, cm)"], ["imperial", "Imperial (lb, in)"]] }, N("w", "Weight", 70), N("h", "Height", 175)], (v) => {
    need(v.w, v.h)
    const b = v.u === "metric" ? v.w / (v.h / 100) ** 2 : (703 * v.w) / v.h ** 2
    const hm = v.u === "metric" ? v.h / 100 : v.h * 0.0254
    return { stats: [{ label: "BMI", value: num(b, 1), big: true, hint: bmiCat(b) }, { label: "Healthy weight range", value: `${num(18.5 * hm * hm * (v.u === "metric" ? 1 : 2.20462), 1)} – ${num(24.9 * hm * hm * (v.u === "metric" ? 1 : 2.20462), 1)} ${v.u === "metric" ? "kg" : "lb"}` }], note: "BMI is a rough screening number. It doesn't account for muscle, age or build." }
  }),
  "calorie-calculator": calc([{ key: "sex", label: "Sex", type: "select", def: "m", choices: [["m", "Male"], ["f", "Female"]] }, N("age", "Age", 30), N("w", "Weight (kg)", 70), N("h", "Height (cm)", 175), { key: "act", label: "Activity", type: "select", def: "1.55", choices: [["1.2", "Sedentary"], ["1.375", "Light (1–3 days/week)"], ["1.55", "Moderate (3–5 days)"], ["1.725", "Active (6–7 days)"], ["1.9", "Very active"]] }], (v) => {
    need(v.age, v.w, v.h)
    const bmr = 10 * v.w + 6.25 * v.h - 5 * v.age + (v.sex === "m" ? 5 : -161)
    const tdee = bmr * Number(v.act)
    return { stats: [{ label: "Maintain weight", value: `${Math.round(tdee)} kcal/day`, big: true }, { label: "BMR (at rest)", value: `${Math.round(bmr)} kcal` }, { label: "Lose ~0.5 kg/week", value: `${Math.round(tdee - 500)} kcal` }, { label: "Gain ~0.5 kg/week", value: `${Math.round(tdee + 500)} kcal` }], note: "Mifflin–St Jeor estimate. Everyone is different; treat it as a starting point." }
  }),
  "pace-calculator": calc([N("d", "Distance", 10, { suffix: "km" }), { key: "t", label: "Time (h:mm:ss)", type: "text", def: "0:52:30" }], (v) => {
    need(v.d)
    const p = v.t.split(":").map(Number)
    const s = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + (p[1] ?? 0)
    const per = s / v.d
    const f = (x: number) => `${Math.floor(x / 60)}:${pad(x % 60)}`
    return { stats: [{ label: "Pace", value: `${f(per)} /km`, big: true }, { label: "Per mile", value: `${f(per * 1.609344)} /mi` }, { label: "Speed", value: `${num((v.d / s) * 3600)} km/h` }], table: { head: ["Race", "Predicted time"], rows: [["5K", 5], ["10K", 10], ["Half marathon", 21.0975], ["Marathon", 42.195]].map(([n, k]) => [n, clock(per * (k as number) * (((k as number) / v.d) ** 0.06) * 1000)]) } }
  }),
  "random-number": { type: "gen", opts: [N("min", "Min", 1), N("max", "Max", 100), N("n", "How many", 1, { min: 1, max: 1000 }), { key: "uniq", label: "No repeats", type: "bool", def: false }, { key: "sort", label: "Sort", type: "bool", def: false }], run: (o) => {
    const lo = Math.ceil(Math.min(o.min, o.max))
    const hi = Math.floor(Math.max(o.min, o.max))
    const n = Math.min(1000, Math.max(1, o.n || 1))
    if (o.uniq && n > hi - lo + 1) throw new Error("Not enough numbers in that range for no repeats")
    const out = new Set<number>()
    const arr: number[] = []
    while (arr.length < n) {
      const x = lo + rnd(hi - lo + 1)
      if (o.uniq) {
        if (out.has(x)) continue
        out.add(x)
      }
      arr.push(x)
    }
    if (o.sort) arr.sort((a, b) => a - b)
    return arr.join(n > 20 ? ", " : "\n")
  } },
  "random-picker": { type: "gen", mono: false, opts: [{ key: "list", label: "Options (one per line)", type: "textarea", def: "Pizza\nSushi\nTacos\nBiryani\nPasta" }, N("n", "Pick how many", 1, { min: 1 }), { key: "order", label: "Shuffle the whole list instead", type: "bool", def: false }], run: (o) => {
    const items = String(o.list).split("\n").map((x) => x.trim()).filter(Boolean)
    if (!items.length) return "Add some options"
    const s = shuffle(items)
    return o.order ? s.map((x, i) => `${i + 1}. ${x}`).join("\n") : `🎉 ${s.slice(0, Math.max(1, o.n)).join("\n🎉 ")}`
  } },
  "random-color": { type: "custom", C: RandomColors },
  "random-name": { type: "gen", mono: false, opts: [N("n", "How many", 10, { min: 1, max: 500 }), { key: "fmt", label: "Format", type: "select", def: "full", choices: [["full", "First Last"], ["first", "First only"], ["user", "username"], ["email", "Email"]] }], run: (o) => Array.from({ length: Math.min(500, Math.max(1, o.n || 1)) }, () => {
    const f = pick(FIRST_NAMES)
    const l = pick(LAST_NAMES)
    return o.fmt === "first" ? f : o.fmt === "user" ? `${f}${l}`.toLowerCase().normalize("NFKD").replace(/[^a-z]/g, "") + rnd(100) : o.fmt === "email" ? `${f}.${l}@example.com`.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "") : `${f} ${l}`
  }).join("\n") },
}

function RandomColors() {
  const [n, setN] = useState(0)
  const [cols, setCols] = useState<string[]>([])
  useEffect(() => {
    setCols(Array.from({ length: 12 }, () => "#" + rnd(0x1000000).toString(16).padStart(6, "0")))
  }, [n])
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const hsl = (h: string) => {
    const [r, g, b] = rgb(h).map((x) => x / 255)
    const mx = Math.max(r, g, b)
    const mn = Math.min(r, g, b)
    const l = (mx + mn) / 2
    const d = mx - mn
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
    const hh = !d ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
    return `hsl(${Math.round(((hh * 60) + 360) % 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`
  }
  return (
    <div className="space-y-4">
      <Btn onClick={() => setN(n + 1)}>New colours</Btn>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cols.map((c) => (
          <div key={c} className="overflow-hidden rounded-2xl border bg-card">
            <div className="h-28" style={{ background: c }} />
            <div className="space-y-1 p-3 font-mono text-xs">
              {[c.toUpperCase(), `rgb(${rgb(c).join(", ")})`, hsl(c)].map((t) => (
                <button key={t} type="button" className="block hover:text-primary" onClick={() => navigator.clipboard.writeText(t)} title="Copy">
                  {t}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export { Stats }
export default specs
