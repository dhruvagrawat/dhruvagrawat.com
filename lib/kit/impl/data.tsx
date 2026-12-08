"use client"

import { useMemo, useState } from "react"
import * as yaml from "js-yaml"
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts"
import { DiffTool } from "@/components/kit/diff-view"
import { CopyBtn, DownloadBtn, Panel, Stats, Table, field, kicker } from "@/components/kit/ui"
import { cn } from "@/lib/utils"
import type { Opt, Result, SpecMap } from "../types"
import { csvToInserts, parseCsv } from "./dev"
import { mockRows, FIELDS } from "../mock"

/* ── CSV helpers ─────────────────────────────────────────────────────────── */
const cell = (v: unknown, d: string) => {
  const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)
  return /["\n\r]/.test(s) || s.includes(d) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (rows: unknown[][], d = ",") => rows.map((r) => r.map((c) => cell(c, d)).join(d)).join("\n")
const DELIMS: Opt = { key: "d", label: "Delimiter", type: "select", def: "auto", choices: [["auto", "Auto-detect"], [",", "Comma ,"], [";", "Semicolon ;"], ["\t", "Tab"], ["|", "Pipe |"]] }
export function sniff(text: string) {
  const first = text.split(/\r?\n/).slice(0, 5).join("\n")
  const c = [",", ";", "\t", "|"].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])
  return c[0][1] > 1 ? c[0][0] : ","
}
export function readCsv(text: string, d = "auto") {
  const delim = d === "auto" ? sniff(text) : d
  const rows = parseCsv(text, delim)
  return { delim, head: rows[0] ?? [], body: rows.slice(1) }
}
const typed = (v: string) => (v === "" ? null : /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(v) && !/^0\d/.test(v) ? Number(v) : /^(true|false)$/i.test(v) ? v.toLowerCase() === "true" : v === "null" ? null : v)

const SAMPLE_CSV = `name,email,city,age,joined
Ada Lovelace,ada@example.com,London,36,2021-04-02
Alan Turing,alan@example.com,Manchester,41,2020-11-19
Grace Hopper,grace@example.com,New York,,2022-01-07
Linus Torvalds,linus@example.com,Portland,54,2019-08-25
Ada Lovelace,ada@example.com,London,36,2021-04-02
Margaret Hamilton,margaret@example.com,Boston,88,2023-03-14`

const SAMPLE_JSON = `{
  "id": 42,
  "name": "Ada Lovelace",
  "active": true,
  "tags": ["math", "computing"],
  "address": { "city": "London", "zip": "W1" },
  "projects": [
    { "title": "Analytical Engine", "year": 1843 },
    { "title": "Notes", "year": 1842 }
  ]
}`

/* ── JSON helpers ────────────────────────────────────────────────────────── */
export function parseJsonLoose(s: string) {
  try {
    return JSON.parse(s)
  } catch (e) {
    const m = String((e as Error).message).match(/position (\d+)/)
    if (m) {
      const pos = Number(m[1])
      const before = s.slice(0, pos)
      const line = before.split("\n").length
      const col = pos - before.lastIndexOf("\n")
      throw new Error(`${(e as Error).message.replace(/ in JSON at position \d+.*/, "")} at line ${line}, column ${col}`)
    }
    throw e
  }
}
const sortKeys = (v: any): any => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v)
export function flatten(v: any, sep = ".", prefix = "", out: Record<string, any> = {}) {
  if (v && typeof v === "object" && !(Array.isArray(v) && v.length === 0) && !(Object.keys(v).length === 0)) {
    for (const [k, x] of Object.entries(v)) flatten(x, sep, prefix ? `${prefix}${Array.isArray(v) ? `[${k}]` : `${sep}${k}`}` : Array.isArray(v) ? `[${k}]` : k, out)
  } else out[prefix] = v
  return out
}
function unflatten(o: Record<string, any>, sep = ".") {
  const root: any = {}
  for (const [path, val] of Object.entries(o)) {
    const keys = path.replace(/\[(\d+)\]/g, `${sep}$1`).split(sep).filter((k) => k !== "")
    let cur = root
    keys.forEach((k, i) => {
      if (i === keys.length - 1) cur[k] = val
      else cur = cur[k] ??= /^\d+$/.test(keys[i + 1]) ? [] : {}
    })
  }
  return root
}
function rowsOf(v: any): Record<string, any>[] {
  const arr = Array.isArray(v) ? v : v && typeof v === "object" ? (Object.values(v).find(Array.isArray) as any[]) ?? [v] : [{ value: v }]
  return arr.map((x) => (x && typeof x === "object" && !Array.isArray(x) ? flatten(x) : { value: x }))
}
export function jsonToCsv(v: any, d = ",") {
  const rows = rowsOf(v)
  const head = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  return toCsv([head, ...rows.map((r) => head.map((h) => r[h]))], d)
}

function toTs(v: any, name = "Root"): string {
  const types: string[] = []
  const pascal = (s: string) => s.replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, __, c) => c.toUpperCase()).replace(/^\d/, "_$&") || "Item"
  const seen = new Map<string, string>()
  const walk = (x: any, n: string): string => {
    if (x === null) return "null"
    if (Array.isArray(x)) {
      if (!x.length) return "unknown[]"
      const items = [...new Set(x.map((i) => walk(i, n.replace(/s$/, "") || n)))]
      return items.length === 1 ? (items[0].includes(" ") ? `(${items[0]})[]` : `${items[0]}[]`) : `(${items.join(" | ")})[]`
    }
    if (typeof x === "object") {
      const body = Object.entries(x)
        .map(([k, val]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${val === null ? "?" : ""}: ${walk(val, pascal(k))}`)
        .join("\n")
      const key = body
      if (seen.has(key)) return seen.get(key)!
      let tn = pascal(n)
      while (types.some((t) => t.startsWith(`export interface ${tn} `))) tn += "Item"
      seen.set(key, tn)
      types.push(`export interface ${tn} {\n${body}\n}`)
      return tn
    }
    return typeof x === "number" ? "number" : typeof x === "boolean" ? "boolean" : "string"
  }
  const top = walk(v, name)
  if (!types.length || !types.some((t) => t.includes(`interface ${pascal(name)} `))) types.push(`export type ${pascal(name)} = ${top}`)
  return types.join("\n\n")
}

function schemaOf(v: any): any {
  if (v === null) return { type: "null" }
  if (Array.isArray(v)) return { type: "array", items: v.length ? schemaOf(v[0]) : {} }
  if (typeof v === "object")
    return { type: "object", properties: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, schemaOf(x)])), required: Object.keys(v).filter((k) => v[k] !== null) }
  if (typeof v === "number") return { type: Number.isInteger(v) ? "integer" : "number" }
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return { type: "string", format: "date-time" }
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { type: "string", format: "date" }
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return { type: "string", format: "email" }
    if (/^https?:\/\//.test(v)) return { type: "string", format: "uri" }
  }
  return { type: typeof v }
}

/** A practical JSONPath subset: $, .key, ['key'], [n], [*], ..key, [-1], [start:end] */
function jsonPath(root: any, path: string) {
  const p = path.trim().replace(/^\$/, "")
  const tokens = p.match(/\.\.[^.[\]]+|\.[^.[\]]+|\[[^\]]+\]/g) ?? []
  let cur: any[] = [root]
  for (const t of tokens) {
    const next: any[] = []
    if (t.startsWith("..")) {
      const key = t.slice(2)
      const walk = (x: any) => {
        if (x && typeof x === "object") {
          if (key === "*") Object.values(x).forEach((v) => next.push(v))
          else if (key in x) next.push(x[key])
          Object.values(x).forEach(walk)
        }
      }
      cur.forEach(walk)
    } else {
      const raw = t.startsWith(".") ? t.slice(1) : t.slice(1, -1).trim()
      for (const x of cur) {
        if (x === null || typeof x !== "object") continue
        if (raw === "*") next.push(...Object.values(x))
        else if (/^-?\d+$/.test(raw) && Array.isArray(x)) {
          const i = Number(raw)
          const v = x[i < 0 ? x.length + i : i]
          if (v !== undefined) next.push(v)
        } else if (/^-?\d*:-?\d*$/.test(raw) && Array.isArray(x)) {
          const [a, b] = raw.split(":").map((n) => (n === "" ? undefined : Number(n)))
          next.push(...x.slice(a, b))
        } else if (raw.startsWith("?")) {
          const m = raw.match(/^\?\(@\.([\w.]+)\s*(==|!=|>=|<=|>|<)\s*(.+)\)$/)
          if (!m) throw new Error("Filters look like [?(@.price > 10)]")
          const val = JSON.parse(m[3].replace(/^'(.*)'$/, '"$1"'))
          const list = Array.isArray(x) ? x : Object.values(x)
          list.forEach((it) => {
            const got = m[1].split(".").reduce((o: any, k) => o?.[k], it)
            const ok = { "==": got === val, "!=": got !== val, ">": got > val, "<": got < val, ">=": got >= val, "<=": got <= val }[m[2]]
            if (ok) next.push(it)
          })
        } else {
          const k = raw.replace(/^['"]|['"]$/g, "")
          if (k in x) next.push(x[k])
        }
      }
    }
    cur = next
  }
  return cur
}

function colStats(head: string[], body: string[][]) {
  return head.map((h, i) => {
    const vals = body.map((r) => (r[i] ?? "").trim())
    const filled = vals.filter((v) => v !== "")
    const nums = filled.map(Number).filter((n) => !Number.isNaN(n))
    const isNum = filled.length > 0 && nums.length === filled.length
    const isDate = !isNum && filled.length > 0 && filled.every((v) => !Number.isNaN(Date.parse(v)))
    const mean = nums.reduce((a, b) => a + b, 0) / (nums.length || 1)
    return [
      h,
      isNum ? "Number" : isDate ? "Date" : filled.every((v) => /^(true|false|yes|no)$/i.test(v)) && filled.length ? "Boolean" : "Text",
      filled.length,
      vals.length - filled.length,
      new Set(filled).size,
      isNum ? fmt(Math.min(...nums)) : filled.sort()[0] ?? "",
      isNum ? fmt(Math.max(...nums)) : filled.sort().at(-1) ?? "",
      isNum ? fmt(mean) : "",
    ]
  })
}
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 4 }))

export function numbersOf(s: string) {
  return (s.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) ?? []).map(Number)
}
export function describe(nums: number[]) {
  if (!nums.length) throw new Error("Enter some numbers, separated by commas, spaces or new lines")
  const n = nums.length
  const sorted = [...nums].sort((a, b) => a - b)
  const sum = nums.reduce((a, b) => a + b, 0)
  const mean = sum / n
  const q = (p: number) => {
    const i = (n - 1) * p
    const lo = Math.floor(i)
    return sorted[lo] + (sorted[Math.min(lo + 1, n - 1)] - sorted[lo]) * (i - lo)
  }
  const varP = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / n
  const varS = n > 1 ? (varP * n) / (n - 1) : 0
  const counts = new Map<number, number>()
  nums.forEach((x) => counts.set(x, (counts.get(x) ?? 0) + 1))
  const maxC = Math.max(...counts.values())
  const mode = maxC > 1 ? [...counts].filter(([, c]) => c === maxC).map(([v]) => v) : []
  return { n, sorted, sum, mean, median: q(0.5), q1: q(0.25), q3: q(0.75), min: sorted[0], max: sorted[n - 1], varP, varS, sdP: Math.sqrt(varP), sdS: Math.sqrt(varS), mode, q }
}

/* ── JSON tree + studio ──────────────────────────────────────────────────── */
function Tree({ v, name, depth = 0 }: { v: any; name?: string; depth?: number }) {
  const [open, setOpen] = useState(depth < 2)
  const isObj = v && typeof v === "object"
  const label = name !== undefined && <span className="text-primary">{name}: </span>
  if (!isObj)
    return (
      <div className="pl-4">
        {label}
        <span className={cn(typeof v === "string" ? "text-emerald-700 dark:text-emerald-400" : typeof v === "number" ? "text-sky-700 dark:text-sky-400" : "text-orange-700 dark:text-orange-400")}>{JSON.stringify(v)}</span>
      </div>
    )
  const entries = Object.entries(v)
  return (
    <div className="pl-4">
      <button type="button" onClick={() => setOpen(!open)} className="-ml-4 text-left hover:text-primary">
        <span className="inline-block w-4 text-muted-foreground">{open ? "▾" : "▸"}</span>
        {label}
        <span className="text-muted-foreground">{Array.isArray(v) ? `Array(${entries.length})` : `{${entries.length}}`}</span>
      </button>
      {open && entries.map(([k, x]) => <Tree key={k} v={x} name={Array.isArray(v) ? `[${k}]` : k} depth={depth + 1} />)}
    </div>
  )
}

function JsonStudio({ initialTab = "Formatted" }: { initialTab?: string }) {
  const [input, setInput] = useState(SAMPLE_JSON)
  const [tab, setTab] = useState(initialTab)
  const parsed = useMemo(() => {
    try {
      return { v: parseJsonLoose(input) }
    } catch (e) {
      return { err: (e as Error).message }
    }
  }, [input])
  const tabs = ["Formatted", "Tree", "Table", "Minified", "YAML", "CSV", "TypeScript"]
  const out = parsed.err
    ? ""
    : tab === "Formatted"
      ? JSON.stringify(parsed.v, null, 2)
      : tab === "Minified"
        ? JSON.stringify(parsed.v)
        : tab === "YAML"
          ? yaml.dump(parsed.v, { lineWidth: 120 })
          : tab === "CSV"
            ? jsonToCsv(parsed.v)
            : tab === "TypeScript"
              ? toTs(parsed.v)
              : ""
  const rows = !parsed.err && tab === "Table" ? rowsOf(parsed.v) : []
  const head = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="JSON input" action={<span className={cn("text-xs font-medium", parsed.err ? "text-red-600" : "text-emerald-600")}>{parsed.err ? "✗ Invalid" : "✓ Valid JSON"}</span>}>
        <textarea className={cn(field, "min-h-[28rem] font-mono text-[13px]")} value={input} spellCheck={false} onChange={(e) => setInput(e.target.value)} />
        {parsed.err && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 font-mono text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{parsed.err}</p>}
      </Panel>
      <Panel
        title="View"
        action={
          out ? (
            <>
              <CopyBtn text={out} />
              <DownloadBtn blob={new Blob([out])} name={`data.${{ YAML: "yaml", CSV: "csv", TypeScript: "ts" }[tab] ?? "json"}`} />
            </>
          ) : undefined
        }
      >
        <div className="mb-3 flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={cn("rounded-full border px-3 py-1 text-xs", tab === t ? "border-foreground bg-foreground text-background" : "bg-background hover:bg-muted")}>
              {t}
            </button>
          ))}
        </div>
        {parsed.err ? (
          <p className="text-sm text-muted-foreground">Fix the JSON to see it here.</p>
        ) : tab === "Tree" ? (
          <div className="max-h-[28rem] overflow-auto rounded-xl border bg-muted/30 p-3 font-mono text-xs leading-relaxed">
            <Tree v={parsed.v} />
          </div>
        ) : tab === "Table" ? (
          <Table head={head} rows={rows.map((r) => head.map((h) => (r[h] === undefined ? "" : typeof r[h] === "object" ? JSON.stringify(r[h]) : String(r[h]))))} />
        ) : (
          <pre className="max-h-[28rem] overflow-auto rounded-xl border bg-muted/30 p-3 font-mono text-xs leading-relaxed">{out}</pre>
        )}
      </Panel>
    </div>
  )
}

/* ── CSV chart ───────────────────────────────────────────────────────────── */
const COLORS = ["#c2410c", "#0f766e", "#7c3aed", "#ca8a04", "#2563eb", "#db2777", "#16a34a", "#64748b"]
function CsvChart() {
  const [input, setInput] = useState("month,revenue,costs\nJan,1200,800\nFeb,1900,950\nMar,1500,1000\nApr,2400,1200\nMay,2800,1300\nJun,3100,1250")
  const [kind, setKind] = useState("bar")
  const { head, body } = readCsv(input)
  const [x, setX] = useState(0)
  const ys = head.map((_, i) => i).filter((i) => i !== x && body.some((r) => !Number.isNaN(Number(r[i]))))
  const data = body.map((r) => Object.fromEntries([[head[x] ?? "x", r[x]], ...ys.map((i) => [head[i], Number(r[i]) || 0])]))
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,24rem)_1fr]">
      <Panel title="CSV data">
        <textarea className={cn(field, "min-h-72 font-mono text-xs")} value={input} onChange={(e) => setInput(e.target.value)} />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label>
            <span className={kicker}>Chart</span>
            <select className={cn(field, "mt-1")} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="bar">Bar</option>
              <option value="line">Line</option>
              <option value="pie">Pie (first series)</option>
            </select>
          </label>
          <label>
            <span className={kicker}>Label column</span>
            <select className={cn(field, "mt-1")} value={x} onChange={(e) => setX(Number(e.target.value))}>
              {head.map((h, i) => (
                <option key={i} value={i}>
                  {h}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Panel>
      <Panel title="Chart">
        <div className="h-96">
          <ResponsiveContainer>
            {kind === "line" ? (
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey={head[x]} fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                {ys.map((i, j) => (
                  <Line key={i} dataKey={head[i]} stroke={COLORS[j % COLORS.length]} strokeWidth={2.5} dot={false} />
                ))}
              </LineChart>
            ) : kind === "pie" ? (
              <PieChart>
                <Tooltip />
                <Pie data={data} dataKey={head[ys[0]] ?? ""} nameKey={head[x]} innerRadius="45%" outerRadius="80%" paddingAngle={2} label>
                  {data.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            ) : (
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey={head[x]} fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                {ys.map((i, j) => (
                  <Bar key={i} dataKey={head[i]} fill={COLORS[j % COLORS.length]} radius={[6, 6, 0, 0]} />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  )
}

const jsonText = (f: (v: any, o: any) => any, sample = SAMPLE_JSON, opts?: Opt[]) => ({
  type: "text" as const,
  sample,
  opts,
  run: (s: string, o: any) => {
    const r = f(parseJsonLoose(s), o)
    return typeof r === "string" ? r : JSON.stringify(r, null, 2)
  },
})
const csvText = (f: (c: ReturnType<typeof readCsv>, o: any) => string, extra: Opt[] = [], sample = SAMPLE_CSV) => ({
  type: "text" as const,
  sample,
  opts: [DELIMS, ...extra],
  run: (s: string, o: any) => f(readCsv(s, o.d), o),
  outName: "data.csv",
})
const colIndex = (head: string[], name: string) => {
  const i = head.findIndex((h) => h.trim().toLowerCase() === String(name).trim().toLowerCase())
  if (i < 0) throw new Error(`No column called "${name}". Columns: ${head.join(", ")}`)
  return i
}

const specs: SpecMap = {
  "json-studio": { type: "custom", C: () => <JsonStudio /> },
  "json-viewer": { type: "custom", C: () => <JsonStudio initialTab="Tree" /> },
  "csv-chart": { type: "custom", C: CsvChart },
  "json-diff": {
    type: "custom",
    C: () => <DiffTool a={SAMPLE_JSON} b={SAMPLE_JSON.replace('"active": true', '"active": false').replace('"computing"', '"computing", "poetry"')} normalize={(s) => JSON.stringify(sortKeys(parseJsonLoose(s)), null, 2)} labels={["Original JSON", "New JSON"]} />,
  },
  "json-validator": {
    type: "stats",
    mono: true,
    sample: '{\n  "name": "Ada",\n  "skills": ["math", "code"],\n  "age": 36,\n}',
    run: (s) => {
      try {
        const v = parseJsonLoose(s)
        const f = flatten(v)
        return { stats: [{ label: "Result", value: "✓ Valid JSON", big: true }, { label: "Top-level type", value: Array.isArray(v) ? "Array" : v === null ? "null" : typeof v }, { label: "Leaf values", value: Object.keys(f).length }, { label: "Size", value: `${new Blob([s]).size} B` }] }
      } catch (e) {
        return { stats: [{ label: "Result", value: "✗ Invalid JSON", big: true }], note: (e as Error).message + (/,\s*[}\]]/.test(s) ? " · Tip: JSON doesn't allow trailing commas." : /'/.test(s) ? " · Tip: JSON needs double quotes." : "") }
      }
    },
  },
  "yaml-json": {
    type: "text",
    sample: "name: demo\nversion: 2\nservices:\n  web:\n    image: nginx\n    ports: [80, 443]\n  db:\n    image: postgres\n",
    opts: [{ key: "dir", label: "Convert", type: "select", def: "auto", choices: [["auto", "Auto-detect"], ["y2j", "YAML → JSON"], ["j2y", "JSON → YAML"]] }],
    run: (s, o) => {
      const isJson = o.dir === "j2y" || (o.dir === "auto" && /^\s*[[{]/.test(s))
      return isJson ? yaml.dump(parseJsonLoose(s), { lineWidth: 120 }) : JSON.stringify(yaml.load(s), null, 2)
    },
  },
  "json-to-typescript": jsonText((v, o) => toTs(v, o.name || "Root"), SAMPLE_JSON, [{ key: "name", label: "Root type name", type: "text", def: "User" }]),
  "json-minifier": jsonText((v) => JSON.stringify(v)),
  "json-sort-keys": jsonText((v, o) => JSON.stringify(sortKeys(v), null, Number(o.i)), SAMPLE_JSON, [{ key: "i", label: "Indent", type: "select", def: "2", choices: ["2", "4"] }]),
  "json-flatten": jsonText((v, o) => flatten(v, o.sep), SAMPLE_JSON, [{ key: "sep", label: "Separator", type: "select", def: ".", choices: [".", "_", "/", "__"] }]),
  "json-unflatten": jsonText((v, o) => unflatten(v, o.sep), '{\n  "user.name": "Ada",\n  "user.tags[0]": "math",\n  "user.tags[1]": "code",\n  "user.address.city": "London"\n}', [{ key: "sep", label: "Separator", type: "select", def: ".", choices: [".", "_", "/", "__"] }]),
  "json-escape": { type: "text", sample: SAMPLE_JSON, opts: [{ key: "q", label: "Wrap in quotes", type: "bool", def: false }], run: (s, o) => { const e = JSON.stringify(s); return o.q ? e : e.slice(1, -1) } },
  "json-unescape": { type: "text", sample: '{\\"name\\":\\"Ada\\",\\n\\"tags\\":[\\"math\\"]}', run: (s) => { const t = s.trim(); const r = JSON.parse(t.startsWith('"') ? t : `"${t.replace(/(?<!\\)"/g, '\\"')}"`); try { return JSON.stringify(JSON.parse(r), null, 2) } catch { return r } } },
  "json-path": jsonText((v, o) => jsonPath(v, o.path), SAMPLE_JSON, [{ key: "path", label: "JSONPath", type: "text", def: "$.projects[*].title", hint: "Supports $.a.b, [0], [-1], [*], [1:3], ..key and [?(@.year > 1842)]" }]),
  "json-schema": jsonText((v, o) => ({ $schema: "https://json-schema.org/draft/2020-12/schema", title: o.title, ...schemaOf(v) }), SAMPLE_JSON, [{ key: "title", label: "Schema title", type: "text", def: "User" }]),
  "json-to-csv": { type: "text", sample: '[\n  {"name":"Ada","city":"London","tags":["math"]},\n  {"name":"Alan","city":"Manchester","address":{"zip":"M1"}}\n]', opts: [{ key: "d", label: "Delimiter", type: "select", def: ",", choices: [[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"]] }], run: (s, o) => jsonToCsv(parseJsonLoose(s), o.d), outName: "data.csv" },
  "json-to-sql": {
    type: "text",
    sample: '[\n  {"id": 1, "name": "Ada", "active": true},\n  {"id": 2, "name": "O\'Brien", "active": false}\n]',
    opts: [{ key: "table", label: "Table name", type: "text", def: "users" }, { key: "create", label: "Include CREATE TABLE", type: "bool", def: true }],
    run: (s, o) => {
      const csv = jsonToCsv(parseJsonLoose(s))
      return (o.create ? createTable(csv, o.table) + "\n\n" : "") + csvToInserts(csv, o.table, true)
    },
    outName: "data.sql",
  },
  "csv-to-sql": {
    type: "text",
    sample: SAMPLE_CSV,
    opts: [{ key: "table", label: "Table name", type: "text", def: "people" }, { key: "create", label: "Include CREATE TABLE", type: "bool", def: true }, { key: "batch", label: "One multi-row INSERT", type: "bool", def: true }],
    run: (s, o) => (o.create ? createTable(s, o.table) + "\n\n" : "") + csvToInserts(s, o.table, o.batch),
    outName: "data.sql",
  },
  "mock-data-generator": {
    type: "gen",
    mono: true,
    opts: [
      { key: "fields", label: "Fields (comma separated)", type: "text", def: "id, fullName, email, company, city, price, date", hint: `Available: ${FIELDS.join(", ")}` },
      { key: "n", label: "Rows", type: "number", def: 10, min: 1, max: 5000 },
      { key: "fmt", label: "Format", type: "select", def: "json", choices: [["json", "JSON"], ["csv", "CSV"], ["sql", "SQL INSERT"], ["ndjson", "NDJSON"]] },
    ],
    run: (o) => {
      const f = String(o.fields).split(",").map((x) => x.trim()).filter(Boolean)
      const rows = mockRows(f, Math.min(5000, Math.max(1, o.n || 1)))
      if (o.fmt === "json") return JSON.stringify(rows, null, 2)
      if (o.fmt === "ndjson") return rows.map((r) => JSON.stringify(r)).join("\n")
      const csv = toCsv([f, ...rows.map((r) => f.map((k) => r[k]))])
      return o.fmt === "csv" ? csv : csvToInserts(csv, "mock_data", true)
    },
  },
  "mock-csv": {
    type: "gen",
    mono: true,
    outName: "mock.csv",
    opts: [
      { key: "fields", label: "Columns", type: "text", def: "id, firstName, lastName, email, country, age, status", hint: `Available: ${FIELDS.join(", ")}` },
      { key: "n", label: "Rows", type: "number", def: 20, min: 1, max: 10000 },
    ],
    run: (o) => {
      const f = String(o.fields).split(",").map((x) => x.trim()).filter(Boolean)
      return toCsv([f, ...mockRows(f, Math.min(10000, Math.max(1, o.n || 1))).map((r) => f.map((k) => r[k]))])
    },
  },
  "csv-to-json": {
    type: "text",
    sample: SAMPLE_CSV,
    opts: [DELIMS, { key: "types", label: "Detect numbers & booleans", type: "bool", def: true }, { key: "shape", label: "Output", type: "select", def: "objects", choices: [["objects", "Array of objects"], ["arrays", "Array of arrays"], ["keyed", "Object keyed by first column"]] }],
    run: (s, o) => {
      const { head, body } = readCsv(s, o.d)
      const v = (x: string) => (o.types ? typed(x) : x)
      if (o.shape === "arrays") return JSON.stringify([head, ...body.map((r) => r.map(v))], null, 2)
      const objs = body.map((r) => Object.fromEntries(head.map((h, i) => [h, v(r[i] ?? "")])))
      return JSON.stringify(o.shape === "keyed" ? Object.fromEntries(objs.map((x) => [String(x[head[0]]), x])) : objs, null, 2)
    },
    outName: "data.json",
  },
  "csv-studio": {
    type: "stats",
    mono: true,
    sample: SAMPLE_CSV,
    opts: [DELIMS, { key: "q", label: "Filter rows containing", type: "text", def: "" }, { key: "sort", label: "Sort by column", type: "text", def: "" }, { key: "desc", label: "Descending", type: "bool", def: false }],
    run: (s, o) => {
      const { head, body } = readCsv(s, o.d)
      let rows = o.q ? body.filter((r) => r.join(" ").toLowerCase().includes(o.q.toLowerCase())) : body
      if (o.sort) {
        const i = colIndex(head, o.sort)
        rows = [...rows].sort((a, b) => (a[i] ?? "").localeCompare(b[i] ?? "", undefined, { numeric: true }) * (o.desc ? -1 : 1))
      }
      return { stats: [{ label: "Rows", value: `${rows.length} of ${body.length}` }, { label: "Columns", value: head.length }], table: { head, rows } }
    },
  },
  "csv-analyzer": {
    type: "stats",
    mono: true,
    sample: SAMPLE_CSV,
    opts: [DELIMS],
    run: (s, o) => {
      const { head, body, delim } = readCsv(s, o.d)
      return {
        stats: [{ label: "Rows", value: body.length, big: true }, { label: "Columns", value: head.length }, { label: "Delimiter", value: delim === "\t" ? "Tab" : delim }],
        table: { head: ["Column", "Type", "Filled", "Empty", "Unique", "Min", "Max", "Mean"], rows: colStats(head, body) },
      }
    },
  },
  "csv-cleaner": csvText(
    ({ head, body, delim }, o) => {
      const clean = (r: string[]) => r.map((c) => (o.trim ? c.trim().replace(/\s+/g, " ") : c))
      let rows = body.map(clean)
      if (o.empty) rows = rows.filter((r) => r.some((c) => c.trim()))
      if (o.dupes) {
        const seen = new Set<string>()
        rows = rows.filter((r) => !seen.has(r.join("\u0000")) && !!seen.add(r.join("\u0000")))
      }
      if (o.pad) rows = rows.map((r) => [...r, ...Array(Math.max(0, head.length - r.length)).fill("")].slice(0, head.length))
      const h = o.headers ? head.map((x) => x.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")) : clean(head)
      return toCsv([h, ...rows], o.out === "same" ? delim : ",")
    },
    [
      { key: "trim", label: "Trim spaces in cells", type: "bool", def: true },
      { key: "empty", label: "Remove empty rows", type: "bool", def: true },
      { key: "dupes", label: "Remove duplicate rows", type: "bool", def: true },
      { key: "pad", label: "Fix ragged rows", type: "bool", def: true },
      { key: "headers", label: "snake_case headers", type: "bool", def: false },
      { key: "out", label: "Output delimiter", type: "select", def: "same", choices: [["same", "Same as input"], [",", "Comma"]] },
    ]
  ),
  "csv-duplicates": {
    type: "stats",
    mono: true,
    sample: SAMPLE_CSV,
    opts: [DELIMS, { key: "col", label: "Compare by column (blank = whole row)", type: "text", def: "" }],
    run: (s, o) => {
      const { head, body } = readCsv(s, o.d)
      const i = o.col ? colIndex(head, o.col) : -1
      const key = (r: string[]) => (i >= 0 ? (r[i] ?? "").trim().toLowerCase() : r.join("\u0000"))
      const count = new Map<string, number>()
      body.forEach((r) => count.set(key(r), (count.get(key(r)) ?? 0) + 1))
      const dups = body.filter((r) => count.get(key(r))! > 1)
      const seen = new Set<string>()
      const unique = body.filter((r) => !seen.has(key(r)) && !!seen.add(key(r)))
      return {
        stats: [{ label: "Duplicate rows", value: body.length - unique.length, big: true }, { label: "Unique rows", value: unique.length }],
        table: { head, rows: dups },
        text: toCsv([head, ...unique]),
        textLang: "csv",
      }
    },
  },
  "csv-missing": {
    type: "stats",
    mono: true,
    sample: SAMPLE_CSV,
    opts: [DELIMS],
    run: (s, o) => {
      const { head, body } = readCsv(s, o.d)
      const missing = body.map((r, n) => [n + 2, head.filter((_, i) => !(r[i] ?? "").trim()).join(", ")]).filter((r) => r[1])
      return {
        stats: [{ label: "Rows with gaps", value: missing.length, big: true }, ...head.map((h, i) => ({ label: h, value: `${body.filter((r) => !(r[i] ?? "").trim()).length} empty` }))],
        table: { head: ["Line", "Missing columns"], rows: missing },
      }
    },
  },
  "csv-split-column": csvText(
    ({ head, body, delim }, o) => {
      const i = colIndex(head, o.col)
      const names = String(o.names).split(",").map((x) => x.trim()).filter(Boolean)
      const parts = body.map((r) => (r[i] ?? "").split(o.sep === "space" ? /\s+/ : o.sep))
      const n = Math.max(names.length, ...parts.map((p) => p.length))
      const newHead = Array.from({ length: n }, (_, k) => names[k] ?? `${head[i]}_${k + 1}`)
      const out = [[...head.slice(0, i), ...newHead, ...head.slice(i + 1)], ...body.map((r, j) => [...r.slice(0, i), ...Array.from({ length: n }, (_, k) => parts[j][k] ?? ""), ...r.slice(i + 1)])]
      return toCsv(out, delim)
    },
    [
      { key: "col", label: "Column to split", type: "text", def: "name" },
      { key: "sep", label: "Split on", type: "select", def: "space", choices: [["space", "Space"], [",", "Comma"], ["-", "Hyphen"], ["/", "Slash"], ["@", "@"], ["|", "Pipe"]] },
      { key: "names", label: "New column names", type: "text", def: "first_name, last_name" },
    ]
  ),
  "csv-merge-columns": csvText(
    ({ head, body, delim }, o) => {
      const idx = String(o.cols).split(",").map((c) => colIndex(head, c))
      const keep = head.map((_, i) => i).filter((i) => o.keep || !idx.includes(i))
      return toCsv([[...keep.map((i) => head[i]), o.name], ...body.map((r) => [...keep.map((i) => r[i] ?? ""), idx.map((i) => r[i] ?? "").filter(Boolean).join(o.sep)])], delim)
    },
    [
      { key: "cols", label: "Columns to merge (comma separated)", type: "text", def: "city, joined" },
      { key: "sep", label: "Join with", type: "text", def: " · " },
      { key: "name", label: "New column name", type: "text", def: "summary" },
      { key: "keep", label: "Keep original columns", type: "bool", def: false },
    ]
  ),
  "csv-sort-filter": csvText(
    ({ head, body, delim }, o) => {
      let rows = body
      if (o.fcol && o.fval) {
        const i = colIndex(head, o.fcol)
        rows = rows.filter((r) => {
          const c = r[i] ?? ""
          return o.op === "contains" ? c.toLowerCase().includes(o.fval.toLowerCase()) : o.op === "equals" ? c === o.fval : o.op === ">" ? Number(c) > Number(o.fval) : o.op === "<" ? Number(c) < Number(o.fval) : !c.toLowerCase().includes(o.fval.toLowerCase())
        })
      }
      if (o.sort) {
        const i = colIndex(head, o.sort)
        rows = [...rows].sort((a, b) => (a[i] ?? "").localeCompare(b[i] ?? "", undefined, { numeric: true }) * (o.desc ? -1 : 1))
      }
      return toCsv([head, ...rows], delim)
    },
    [
      { key: "sort", label: "Sort by column", type: "text", def: "age" },
      { key: "desc", label: "Descending", type: "bool", def: true },
      { key: "fcol", label: "Filter column", type: "text", def: "" },
      { key: "op", label: "Filter rule", type: "select", def: "contains", choices: ["contains", "not contains", "equals", ">", "<"] },
      { key: "fval", label: "Filter value", type: "text", def: "" },
    ]
  ),
  "tsv-to-csv": { type: "text", sample: "name\tcity\nAda\tLondon\nAlan, Jr.\tManchester", run: (s) => toCsv(parseCsv(s, "\t")), outName: "data.csv" },
  "csv-to-tsv": { type: "text", sample: SAMPLE_CSV, run: (s) => parseCsv(s, sniff(s)).map((r) => r.map((c) => c.replace(/[\t\n]/g, " ")).join("\t")).join("\n"), outName: "data.tsv" },
  "csv-delimiter-converter": csvText(({ head, body }, o) => toCsv([head, ...body], o.to === "tab" ? "\t" : o.to), [{ key: "to", label: "Convert to", type: "select", def: ";", choices: [[",", "Comma ,"], [";", "Semicolon ;"], ["tab", "Tab"], ["|", "Pipe |"]] }]),
  "csv-validator": {
    type: "stats",
    mono: true,
    sample: SAMPLE_CSV + '\nBroken Row,"unclosed,1',
    opts: [DELIMS],
    run: (s, o) => {
      const { head, body, delim } = readCsv(s, o.d)
      const bad = body.map((r, i) => [i + 2, r.length, head.length]).filter((r) => r[1] !== r[2])
      const dupHead = head.filter((h, i) => head.indexOf(h) !== i)
      const emptyHead = head.filter((h) => !h.trim()).length
      const ok = !bad.length && !dupHead.length && !emptyHead
      return {
        stats: [{ label: "Result", value: ok ? "✓ Looks valid" : "✗ Problems found", big: true }, { label: "Rows", value: body.length }, { label: "Columns", value: head.length }, { label: "Delimiter", value: delim === "\t" ? "Tab" : delim }, { label: "Ragged rows", value: bad.length }, { label: "Duplicate headers", value: dupHead.join(", ") || "None" }],
        table: bad.length ? { head: ["Line", "Fields found", "Expected"], rows: bad } : undefined,
      }
    },
  },
  "csv-formatter": csvText(
    ({ head, body, delim }, o) => {
      if (o.mode === "csv") return toCsv([head, ...body], delim)
      const all = [head, ...body]
      const w = head.map((_, i) => Math.max(...all.map((r) => (r[i] ?? "").length)))
      const line = (r: string[]) => (o.mode === "md" ? `| ${w.map((n, i) => (r[i] ?? "").padEnd(n)).join(" | ")} |` : w.map((n, i) => (r[i] ?? "").padEnd(n)).join("  ").trimEnd())
      const sep = o.mode === "md" ? `| ${w.map((n) => "-".repeat(Math.max(3, n))).join(" | ")} |` : w.map((n) => "-".repeat(n)).join("  ")
      return [line(head), sep, ...body.map(line)].join("\n")
    },
    [{ key: "mode", label: "Output", type: "select", def: "aligned", choices: [["aligned", "Aligned columns"], ["md", "Markdown table"], ["csv", "Clean CSV (consistent quoting)"]] }]
  ),
  "standard-deviation": {
    type: "stats",
    sample: "2, 4, 4, 4, 5, 5, 7, 9",
    run: (s) => {
      const d = describe(numbersOf(s))
      return { stats: [{ label: "Std dev (sample)", value: fmt(d.sdS), big: true }, { label: "Std dev (population)", value: fmt(d.sdP) }, { label: "Variance (sample)", value: fmt(d.varS) }, { label: "Variance (population)", value: fmt(d.varP) }, { label: "Mean", value: fmt(d.mean) }, { label: "Count", value: d.n }] }
    },
  },
  "percentile-calculator": {
    type: "stats",
    sample: "12, 15, 18, 20, 22, 25, 27, 30, 35, 41, 48, 55",
    opts: [{ key: "p", label: "Percentile", type: "number", def: 90, min: 0, max: 100 }, { key: "v", label: "Find the percentile rank of", type: "number", def: 30 }],
    run: (s, o) => {
      const d = describe(numbersOf(s))
      const rank = Number.isFinite(o.v) ? (d.sorted.filter((x) => x < o.v).length + 0.5 * d.sorted.filter((x) => x === o.v).length) / d.n * 100 : NaN
      return {
        stats: [{ label: `${o.p}th percentile`, value: fmt(d.q(Math.min(100, Math.max(0, o.p)) / 100)), big: true }, { label: `Rank of ${o.v}`, value: Number.isFinite(rank) ? `${fmt(rank)}%` : "–" }, { label: "Q1 (25th)", value: fmt(d.q1) }, { label: "Median", value: fmt(d.median) }, { label: "Q3 (75th)", value: fmt(d.q3) }, { label: "IQR", value: fmt(d.q3 - d.q1) }],
        table: { head: ["Percentile", "Value"], rows: [5, 10, 25, 50, 75, 90, 95, 99].map((p) => [`${p}th`, fmt(d.q(p / 100))]) },
      }
    },
  },
  "statistics-calculator": {
    type: "stats",
    sample: "23, 45, 12, 67, 34, 89, 21, 45, 56, 78, 45",
    run: (s): Result => {
      const d = describe(numbersOf(s))
      return {
        stats: [
          { label: "Mean", value: fmt(d.mean), big: true },
          { label: "Median", value: fmt(d.median) },
          { label: "Mode", value: d.mode.length ? d.mode.map(fmt).join(", ") : "None" },
          { label: "Count", value: d.n },
          { label: "Sum", value: fmt(d.sum) },
          { label: "Range", value: fmt(d.max - d.min) },
          { label: "Min", value: fmt(d.min) },
          { label: "Max", value: fmt(d.max) },
          { label: "Std dev (sample)", value: fmt(d.sdS) },
          { label: "Std dev (population)", value: fmt(d.sdP) },
          { label: "Variance (sample)", value: fmt(d.varS) },
          { label: "Q1 / Q3", value: `${fmt(d.q1)} / ${fmt(d.q3)}` },
          { label: "Geometric mean", value: d.sorted[0] > 0 ? fmt(Math.exp(d.sorted.reduce((a, b) => a + Math.log(b), 0) / d.n)) : "–" },
          { label: "Harmonic mean", value: d.sorted[0] > 0 ? fmt(d.n / d.sorted.reduce((a, b) => a + 1 / b, 0)) : "–" },
          { label: "Sorted", value: d.sorted.slice(0, 30).map(fmt).join(", ") + (d.n > 30 ? "…" : "") },
        ],
      }
    },
  },
}

function createTable(csv: string, table: string) {
  const { head, body } = readCsv(csv)
  const cols = head.map((h, i) => {
    const vals = body.map((r) => r[i] ?? "").filter((v) => v !== "" && !/^null$/i.test(v))
    const t = vals.length && vals.every((v) => /^-?\d+$/.test(v)) ? "INTEGER" : vals.length && vals.every((v) => /^-?\d+(\.\d+)?$/.test(v)) ? "NUMERIC" : vals.length && vals.every((v) => /^(true|false)$/i.test(v)) ? "BOOLEAN" : vals.length && vals.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)) ? "DATE" : "TEXT"
    return `  ${/^[a-z_][a-z0-9_]*$/i.test(h) ? h : `"${h}"`} ${t}`
  })
  return `CREATE TABLE ${table} (\n${cols.join(",\n")}\n);`
}

export { Stats }
export default specs
