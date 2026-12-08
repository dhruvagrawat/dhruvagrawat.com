"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { PDFDocument, StandardFonts, degrees, rgb } from "@cantoo/pdf-lib"
import type { PDFDocumentProxy } from "pdfjs-dist"
import { marked } from "marked"
import { ChevronLeft, ChevronRight, Copy, Maximize, Plus, RotateCcw, RotateCw, Trash2, Type, Square, Highlighter, PenLine, Signature, Eraser, MousePointer2, CalendarDays, Check } from "lucide-react"
import { Btn, Dropzone, Panel, field, fmtBytes, kicker, save } from "@/components/kit/ui"
import { toBlob } from "@/components/kit/runner"
import { DiffTool } from "@/components/kit/diff-view"
import { cn } from "@/lib/utils"
import type { Spec } from "../types"
import { openPdf, pdfText, renderPage } from "../pdfjs"
import { loadPdf, pdfBlob, printable } from "../pdfcore"

const stem = (n: string) => n.replace(/\.pdf$/i, "")
const safe = (s: string) => s.replace(/₹/g, "Rs.").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/…/g, "...").replace(/[^\x20-\x7e\xa0-\xff€•\n]/g, "?")
const hexRgb = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255)

function PdfDrop({ onFile, label = "Choose a PDF" }: { onFile: (f: File) => void; label?: string }) {
  return <Dropzone accept="application/pdf,.pdf" label={label} onFiles={(f) => f[0] && onFile(f[0])} />
}
function useLoaded(file: File | null) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [err, setErr] = useState("")
  useEffect(() => {
    if (!file) return setDoc(null)
    let live = true
    setErr("")
    file.arrayBuffer().then((b) => openPdf(b)).then((d) => live && setDoc(d)).catch((e) => live && setErr(e.message))
    return () => {
      live = false
    }
  }, [file])
  return { doc, err }
}
function Thumb({ doc, n, scale = 0.35, rot = 0, className }: { doc: PDFDocumentProxy; n: number; scale?: number; rot?: number; className?: string }) {
  const [url, setUrl] = useState("")
  useEffect(() => {
    let live = true
    renderPage(doc, n, scale).then((c) => live && setUrl(c.toDataURL("image/jpeg", 0.8)))
    return () => {
      live = false
    }
  }, [doc, n, scale])
  return url ? <img src={url} alt={`Page ${n}`} className={cn("w-full transition-transform", className)} style={{ transform: `rotate(${rot}deg)` }} /> : <div className={cn("aspect-[1/1.4] w-full animate-pulse bg-muted", className)} />
}

/* ── organiser ───────────────────────────────────────────────────────────── */
type Item = { key: string; src: number; page: number; rot: number; blank?: [number, number] }
function Organizer({ title }: { title: string }) {
  const [files, setFiles] = useState<{ f: File; js: PDFDocumentProxy }[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [drag, setDrag] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState("")
  const add = async (list: File[]) => {
    setErr("")
    try {
      const loaded = await Promise.all(list.map(async (f) => ({ f, js: await openPdf(await f.arrayBuffer()) })))
      setFiles((old) => {
        const base = old.length
        setItems((it) => [...it, ...loaded.flatMap((l, k) => [...Array(l.js.numPages)].map((_, p) => ({ key: `${base + k}-${p}-${Math.random()}`, src: base + k, page: p + 1, rot: 0 })))])
        return [...old, ...loaded]
      })
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const upd = (i: number, p: Partial<Item>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)))
  async function exportPdf() {
    setBusy(true)
    try {
      const out = await PDFDocument.create()
      const srcs = await Promise.all(files.map((f) => loadPdf(f.f)))
      for (const it of items) {
        if (it.blank) {
          out.addPage(it.blank)
          continue
        }
        const [p] = await out.copyPages(srcs[it.src], [it.page - 1])
        p.setRotation(degrees((p.getRotation().angle + it.rot + 360) % 360))
        out.addPage(p)
      }
      save(await pdfBlob(out), `${stem(files[0]?.f.name ?? "document")}-organized.pdf`)
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
  }
  if (!files.length) return <div className="space-y-2"><Dropzone accept="application/pdf,.pdf" multi label="Choose one or more PDFs" onFiles={add} />{err && <p className="text-sm text-red-600">{err}</p>}</div>
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{items.length} pages · drag to reorder</span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm hover:bg-muted"><Plus className="size-4" /> Add PDF<input type="file" accept="application/pdf" multiple className="hidden" onChange={(e) => e.target.files && add([...e.target.files])} /></label>
        <Btn variant="ghost" onClick={() => setItems([...items, { key: `blank-${Math.random()}`, src: -1, page: 0, rot: 0, blank: [595.28, 841.89] }])}>+ Blank page</Btn>
        <Btn variant="ghost" onClick={() => setItems(items.map((x) => ({ ...x, rot: (x.rot + 90) % 360 })))}><RotateCw className="size-4" /> Rotate all</Btn>
        <Btn variant="ghost" onClick={() => setItems([...items].reverse())}>Reverse</Btn>
        <Btn variant="ghost" onClick={() => (setFiles([]), setItems([]))}>Start over</Btn>
        <Btn className="ml-auto" disabled={busy || !items.length} onClick={exportPdf}>{busy ? "Saving…" : `Download ${title}`}</Btn>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {items.map((it, i) => (
          <div
            key={it.key}
            draggable
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (drag === null || drag === i) return; const n = [...items]; const [m] = n.splice(drag, 1); n.splice(i, 0, m); setItems(n); setDrag(null) }}
            className={cn("group relative cursor-grab rounded-xl border bg-card p-2 active:cursor-grabbing", drag === i && "opacity-40")}
          >
            <div className="flex aspect-[1/1.3] items-center justify-center overflow-hidden rounded-md bg-muted/40">
              {it.blank ? <div className="aspect-[1/1.41] w-4/5 border bg-white" style={{ transform: `rotate(${it.rot}deg)` }} /> : <Thumb doc={files[it.src].js} n={it.page} rot={it.rot} className="shadow-sm" />}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="font-mono text-muted-foreground">{i + 1}{files.length > 1 && !it.blank ? ` · ${String.fromCharCode(65 + it.src)}${it.page}` : ""}</span>
              <span className="flex gap-0.5 opacity-60 group-hover:opacity-100">
                <button type="button" title="Rotate left" onClick={() => upd(i, { rot: (it.rot + 270) % 360 })} className="rounded p-1 hover:bg-muted"><RotateCcw className="size-3.5" /></button>
                <button type="button" title="Rotate right" onClick={() => upd(i, { rot: (it.rot + 90) % 360 })} className="rounded p-1 hover:bg-muted"><RotateCw className="size-3.5" /></button>
                <button type="button" title="Duplicate" onClick={() => setItems([...items.slice(0, i + 1), { ...it, key: `${it.key}-d${Math.random()}` }, ...items.slice(i + 1)])} className="rounded p-1 hover:bg-muted"><Copy className="size-3.5" /></button>
                <button type="button" title="Delete" onClick={() => setItems(items.filter((_, j) => j !== i))} className="rounded p-1 text-red-600 hover:bg-red-500/10"><Trash2 className="size-3.5" /></button>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── markup: edit, annotate, sign ────────────────────────────────────────── */
type Mark = { id: number; page: number; kind: "text" | "rect" | "highlight" | "whiteout" | "pen" | "image" | "check"; x: number; y: number; w: number; h: number; text?: string; size?: number; color: string; pts?: [number, number][]; src?: string }
type Tool = "move" | "text" | "rect" | "highlight" | "whiteout" | "pen" | "sign" | "date" | "check"
function SignaturePad({ onDone, onCancel }: { onDone: (url: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<"draw" | "type">("draw")
  const [name, setName] = useState("")
  const [font, setFont] = useState("'Brush Script MT', 'Segoe Script', cursive")
  const [color, setColor] = useState("#0b2a6b")
  const drawing = useRef(false)
  useEffect(() => {
    const c = ref.current!
    c.width = 600
    c.height = 200
  }, [])
  useEffect(() => {
    if (mode !== "type") return
    const c = ref.current!
    const x = c.getContext("2d")!
    x.clearRect(0, 0, 600, 200)
    x.fillStyle = color
    x.font = `64px ${font}`
    x.textBaseline = "middle"
    x.fillText(name || "Your name", 24, 105)
  }, [mode, name, font, color])
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 600, ((e.clientY - r.top) / r.height) * 200]
  }
  function trimmed() {
    const c = ref.current!
    const d = c.getContext("2d")!.getImageData(0, 0, 600, 200).data
    let [x0, y0, x1, y1] = [600, 200, 0, 0]
    for (let y = 0; y < 200; y++) for (let x = 0; x < 600; x++) if (d[(y * 600 + x) * 4 + 3] > 10) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y))
    if (x1 <= x0) return ""
    const t = document.createElement("canvas")
    t.width = x1 - x0 + 8
    t.height = y1 - y0 + 8
    t.getContext("2d")!.drawImage(c, x0 - 4, y0 - 4, t.width, t.height, 0, 0, t.width, t.height)
    return t.toDataURL("image/png")
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div className="w-full max-w-xl rounded-2xl border bg-card p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex gap-2">
          {(["draw", "type"] as const).map((m) => <button key={m} type="button" onClick={() => { setMode(m); ref.current!.getContext("2d")!.clearRect(0, 0, 600, 200) }} className={cn("rounded-full border px-3 py-1 text-sm", mode === m && "bg-foreground text-background")}>{m === "draw" ? "Draw" : "Type"}</button>)}
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="ml-auto h-8 w-10 cursor-pointer rounded border bg-background p-0.5" aria-label="Ink colour" />
        </div>
        {mode === "type" && (
          <div className="mb-3 flex gap-2">
            <input className={field} placeholder="Type your name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <select className={cn(field, "w-40")} value={font} onChange={(e) => setFont(e.target.value)}>
              <option value="'Brush Script MT', 'Segoe Script', cursive">Script</option>
              <option value="'Snell Roundhand', 'Apple Chancery', cursive">Elegant</option>
              <option value="'Bradley Hand', 'Comic Sans MS', cursive">Handwritten</option>
              <option value="Georgia, serif">Serif</option>
            </select>
          </div>
        )}
        <canvas
          ref={ref}
          className="aspect-[3/1] w-full touch-none rounded-xl border bg-[linear-gradient(transparent_75%,#0001_75%,#0001_76%,transparent_76%)] bg-white"
          onPointerDown={(e) => { if (mode !== "draw") return; drawing.current = true; const x = ref.current!.getContext("2d")!; const [px, py] = pos(e); x.beginPath(); x.moveTo(px, py); (e.target as Element).setPointerCapture(e.pointerId) }}
          onPointerMove={(e) => { if (!drawing.current) return; const x = ref.current!.getContext("2d")!; x.strokeStyle = color; x.lineWidth = 3.2; x.lineCap = x.lineJoin = "round"; const [px, py] = pos(e); x.lineTo(px, py); x.stroke() }}
          onPointerUp={() => (drawing.current = false)}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => ref.current!.getContext("2d")!.clearRect(0, 0, 600, 200)}>Clear</Btn>
          <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
          <Btn onClick={() => { const u = trimmed(); if (u) onDone(u) }}>Use signature</Btn>
        </div>
      </div>
    </div>
  )
}
function Markup({ start, label }: { start: Tool; label: string }) {
  const [file, setFile] = useState<File | null>(null)
  const { doc, err } = useLoaded(file)
  const [sizes, setSizes] = useState<[number, number][]>([])
  const [marks, setMarks] = useState<Mark[]>([])
  const [tool, setTool] = useState<Tool>(start)
  const [color, setColor] = useState("#111111")
  const [size, setSize] = useState(14)
  const [sel, setSel] = useState<number | null>(null)
  const [sig, setSig] = useState<string>("")
  const [pad, setPad] = useState(false)
  const [busy, setBusy] = useState(false)
  const draft = useRef<{ id: number; ox: number; oy: number; move?: boolean } | null>(null)
  const nextId = useRef(1)
  useEffect(() => {
    if (!doc) return
    Promise.all([...Array(doc.numPages)].map(async (_, i) => { const v = (await doc.getPage(i + 1)).getViewport({ scale: 1 }); return [v.width, v.height] as [number, number] })).then(setSizes)
  }, [doc])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && sel !== null && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setMarks((m) => m.filter((x) => x.id !== sel))
        setSel(null)
      }
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [sel])
  const pt = (e: React.PointerEvent, page: number): [number, number] => {
    const svg = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
    const [w, h] = sizes[page]
    return [((e.clientX - svg.left) / svg.width) * w, ((e.clientY - svg.top) / svg.height) * h]
  }
  const update = (id: number, p: Partial<Mark>) => setMarks((m) => m.map((x) => (x.id === id ? { ...x, ...p } : x)))
  function down(e: React.PointerEvent, page: number) {
    const [x, y] = pt(e, page)
    const id = nextId.current++
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    if (tool === "move") {
      const hit = [...marks].reverse().find((m) => m.page === page && x >= m.x - 4 && x <= m.x + m.w + 4 && y >= m.y - 4 && y <= m.y + m.h + 4)
      setSel(hit?.id ?? null)
      if (hit) draft.current = { id: hit.id, ox: x - hit.x, oy: y - hit.y, move: true }
      return
    }
    if (tool === "text" || tool === "date") {
      const t = tool === "date" ? new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "Type here"
      setMarks([...marks, { id, page, kind: "text", x, y: y - size, w: t.length * size * 0.5, h: size * 1.2, text: t, size, color }])
      setSel(id)
      setTool("move")
      return
    }
    if (tool === "check") {
      setMarks([...marks, { id, page, kind: "check", x: x - size / 2, y: y - size / 2, w: size, h: size, color }])
      return
    }
    if (tool === "sign") {
      if (!sig) return setPad(true)
      const img = new Image()
      img.src = sig
      const w = 150
      const h = (w * (img.height || 1)) / (img.width || 3)
      setMarks([...marks, { id, page, kind: "image", x: x - w / 2, y: y - h / 2, w, h, src: sig, color }])
      setSel(id)
      setTool("move")
      return
    }
    const kind = tool === "pen" ? "pen" : tool
    setMarks([...marks, { id, page, kind, x, y, w: 0, h: 0, color: tool === "highlight" ? "#facc15" : tool === "whiteout" ? "#ffffff" : color, size: tool === "pen" ? Math.max(1, size / 7) : 1.5, pts: tool === "pen" ? [[x, y]] : undefined }])
    draft.current = { id, ox: x, oy: y }
  }
  function move(e: React.PointerEvent, page: number) {
    const d = draft.current
    if (!d) return
    const [x, y] = pt(e, page)
    const m = marks.find((q) => q.id === d.id)
    if (!m) return
    if (d.move) return update(d.id, { x: x - d.ox, y: y - d.oy })
    if (m.kind === "pen") {
      const pts = [...(m.pts ?? []), [x, y] as [number, number]]
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      return update(d.id, { pts, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) })
    }
    update(d.id, { x: Math.min(d.ox, x), y: Math.min(d.oy, y), w: Math.abs(x - d.ox), h: Math.abs(y - d.oy) })
  }
  function up() {
    const d = draft.current
    draft.current = null
    if (d && !d.move) setMarks((ms) => ms.filter((m) => m.id !== d.id || m.kind === "pen" || (m.w > 3 && m.h > 3)))
  }
  async function exportPdf() {
    if (!file) return
    setBusy(true)
    try {
      const pdf = await loadPdf(file)
      const font = await pdf.embedFont(StandardFonts.Helvetica)
      const imgCache = new Map<string, Awaited<ReturnType<typeof pdf.embedPng>>>()
      for (const m of marks) {
        const page = pdf.getPage(m.page)
        const H = page.getHeight()
        const c = hexRgb(m.color)
        if (m.kind === "text") (m.text ?? "").split("\n").forEach((line, i) => page.drawText(safe(line), { x: m.x, y: H - m.y - (m.size ?? 14) * (i + 0.85) * 1.15, size: m.size, font, color: c }))
        if (m.kind === "rect") page.drawRectangle({ x: m.x, y: H - m.y - m.h, width: m.w, height: m.h, borderColor: c, borderWidth: 1.5 })
        if (m.kind === "whiteout") page.drawRectangle({ x: m.x, y: H - m.y - m.h, width: m.w, height: m.h, color: rgb(1, 1, 1) })
        if (m.kind === "highlight") page.drawRectangle({ x: m.x, y: H - m.y - m.h, width: m.w, height: m.h, color: c, opacity: 0.35, blendMode: "Multiply" as never })
        if (m.kind === "pen" && m.pts && m.pts.length > 1) page.drawSvgPath(`M ${m.pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L ")}`, { x: 0, y: H, borderColor: c, borderWidth: m.size, borderLineCap: 1 as never })
        if (m.kind === "check") page.drawSvgPath(`M ${m.x} ${m.y + m.h * 0.55} L ${m.x + m.w * 0.4} ${m.y + m.h} L ${m.x + m.w} ${m.y}`, { x: 0, y: H, borderColor: c, borderWidth: Math.max(1.5, m.w / 8) })
        if (m.kind === "image" && m.src) {
          if (!imgCache.has(m.src)) imgCache.set(m.src, await pdf.embedPng(m.src))
          page.drawImage(imgCache.get(m.src)!, { x: m.x, y: H - m.y - m.h, width: m.w, height: m.h })
        }
      }
      save(await pdfBlob(pdf), `${stem(file.name)}-${start === "sign" ? "signed" : "edited"}.pdf`)
    } catch (e) {
      alert((e as Error).message)
    }
    setBusy(false)
  }
  if (!file) return <PdfDrop onFile={setFile} />
  const tools: [Tool, string, React.ReactNode][] = [["move", "Select / move", <MousePointer2 key="m" className="size-4" />], ["text", "Text", <Type key="t" className="size-4" />], ["sign", "Signature", <Signature key="s" className="size-4" />], ["date", "Date", <CalendarDays key="d" className="size-4" />], ["check", "Tick", <Check key="c" className="size-4" />], ["highlight", "Highlight", <Highlighter key="h" className="size-4" />], ["rect", "Box", <Square key="r" className="size-4" />], ["pen", "Draw", <PenLine key="p" className="size-4" />], ["whiteout", "White-out", <Eraser key="w" className="size-4" />]]
  const selM = marks.find((m) => m.id === sel)
  return (
    <div className="space-y-4">
      <div className="sticky top-2 z-20 flex flex-wrap items-center gap-1.5 rounded-2xl border bg-card/95 p-2 shadow-sm backdrop-blur">
        {tools.map(([t, n, icon]) => (
          <button key={t} type="button" title={n} onClick={() => (t === "sign" && !sig ? (setTool("sign"), setPad(true)) : setTool(t))} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm", tool === t ? "bg-foreground text-background" : "hover:bg-muted")}>
            {icon}<span className="hidden sm:inline">{n}</span>
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-border" />
        <input type="color" value={color} onChange={(e) => { setColor(e.target.value); if (selM) update(selM.id, { color: e.target.value }) }} className="h-8 w-9 cursor-pointer rounded border bg-background p-0.5" aria-label="Colour" />
        <select className={cn(field, "w-20 py-1")} value={size} onChange={(e) => { setSize(+e.target.value); if (selM?.kind === "text") update(selM.id, { size: +e.target.value, h: +e.target.value * 1.2 }) }} aria-label="Size">
          {[8, 10, 12, 14, 18, 24, 32, 48].map((s) => <option key={s} value={s}>{s}pt</option>)}
        </select>
        {sig && <button type="button" className="text-xs underline" onClick={() => setPad(true)}>New signature</button>}
        <Btn className="ml-auto" disabled={busy} onClick={exportPdf}>{busy ? "Saving…" : label}</Btn>
      </div>
      {selM?.kind === "text" && (
        <div className="flex items-center gap-2 rounded-xl border bg-card p-2">
          <span className={kicker}>Text</span>
          <textarea rows={1} autoFocus className={field} value={selM.text} onChange={(e) => update(selM.id, { text: e.target.value, w: Math.max(...e.target.value.split("\n").map((l) => l.length)) * (selM.size ?? 14) * 0.5, h: e.target.value.split("\n").length * (selM.size ?? 14) * 1.2 })} />
          <Btn variant="ghost" onClick={() => { setMarks(marks.filter((m) => m.id !== selM.id)); setSel(null) }}><Trash2 className="size-4" /></Btn>
        </div>
      )}
      {selM && selM.kind !== "text" && <div className="flex items-center gap-2 text-sm text-muted-foreground">Selected {selM.kind}. Drag to move{selM.kind === "image" && <> · size <input type="range" min={40} max={400} value={selM.w} onChange={(e) => update(selM.id, { w: +e.target.value, h: (+e.target.value * selM.h) / selM.w })} /></>} · <button type="button" className="text-red-600 underline" onClick={() => { setMarks(marks.filter((m) => m.id !== selM.id)); setSel(null) }}>Delete</button></div>}
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="space-y-6">
        {doc && sizes.map(([w, h], i) => (
          <div key={i} className="mx-auto max-w-3xl">
            <p className={cn(kicker, "mb-1")}>Page {i + 1}</p>
            <div className="relative overflow-hidden rounded-lg border bg-white shadow-sm">
              <Thumb doc={doc} n={i + 1} scale={1.6} />
              <svg viewBox={`0 0 ${w} ${h}`} className={cn("absolute inset-0 h-full w-full touch-none", tool === "move" ? "cursor-default" : "cursor-crosshair")} onPointerDown={(e) => down(e, i)} onPointerMove={(e) => move(e, i)} onPointerUp={up}>
                {marks.filter((m) => m.page === i).map((m) => (
                  <g key={m.id} className={tool === "move" ? "cursor-move" : ""}>
                    {m.kind === "text" && <text x={m.x} y={m.y} fill={m.color} fontSize={m.size} fontFamily="Helvetica, Arial, sans-serif" dominantBaseline="hanging">{(m.text ?? "").split("\n").map((l, k) => <tspan key={k} x={m.x} dy={k ? (m.size ?? 14) * 1.15 : 0}>{l}</tspan>)}</text>}
                    {m.kind === "rect" && <rect x={m.x} y={m.y} width={m.w} height={m.h} fill="none" stroke={m.color} strokeWidth={1.5} />}
                    {m.kind === "whiteout" && <rect x={m.x} y={m.y} width={m.w} height={m.h} fill="#fff" stroke="#0002" strokeDasharray="3 2" />}
                    {m.kind === "highlight" && <rect x={m.x} y={m.y} width={m.w} height={m.h} fill={m.color} opacity={0.35} style={{ mixBlendMode: "multiply" }} />}
                    {m.kind === "pen" && <polyline points={m.pts?.map((p) => p.join(",")).join(" ")} fill="none" stroke={m.color} strokeWidth={m.size} strokeLinecap="round" strokeLinejoin="round" />}
                    {m.kind === "check" && <path d={`M ${m.x} ${m.y + m.h * 0.55} L ${m.x + m.w * 0.4} ${m.y + m.h} L ${m.x + m.w} ${m.y}`} fill="none" stroke={m.color} strokeWidth={Math.max(1.5, m.w / 8)} />}
                    {m.kind === "image" && <image href={m.src} x={m.x} y={m.y} width={m.w} height={m.h} />}
                    {sel === m.id && <rect x={m.x - 3} y={m.y - 3} width={m.w + 6} height={m.h + 6} fill="none" stroke="#2563eb" strokeDasharray="4 3" strokeWidth={1} />}
                  </g>
                ))}
              </svg>
            </div>
          </div>
        ))}
      </div>
      {pad && <SignaturePad onCancel={() => setPad(false)} onDone={(u) => { setSig(u); setPad(false); setTool("sign") }} />}
    </div>
  )
}

/* ── redact ──────────────────────────────────────────────────────────────── */
function Redact() {
  const [file, setFile] = useState<File | null>(null)
  const { doc, err } = useLoaded(file)
  const [sizes, setSizes] = useState<[number, number][]>([])
  const [boxes, setBoxes] = useState<{ page: number; x: number; y: number; w: number; h: number }[]>([])
  const [drag, setDrag] = useState<{ page: number; x: number; y: number; w: number; h: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [dpi, setDpi] = useState(150)
  useEffect(() => {
    if (doc) Promise.all([...Array(doc.numPages)].map(async (_, i) => { const v = (await doc.getPage(i + 1)).getViewport({ scale: 1 }); return [v.width, v.height] as [number, number] })).then(setSizes)
  }, [doc])
  const pt = (e: React.PointerEvent, i: number) => {
    const r = (e.currentTarget as Element).getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * sizes[i][0], ((e.clientY - r.top) / r.height) * sizes[i][1]]
  }
  async function exportPdf() {
    if (!file || !doc) return
    setBusy(true)
    try {
      const src = await loadPdf(file)
      const out = await PDFDocument.create()
      const hit = new Set(boxes.map((b) => b.page))
      for (let i = 0; i < doc.numPages; i++) {
        if (!hit.has(i)) {
          const [p] = await out.copyPages(src, [i])
          out.addPage(p)
          continue
        }
        const k = dpi / 72
        const c = await renderPage(doc, i + 1, k)
        const x = c.getContext("2d")!
        x.fillStyle = "#000"
        boxes.filter((b) => b.page === i).forEach((b) => x.fillRect(b.x * k, b.y * k, b.w * k, b.h * k))
        const img = await out.embedJpg(await (await toBlob(c, "image/jpeg", 0.9)).arrayBuffer())
        const [w, h] = sizes[i]
        out.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h })
      }
      save(await pdfBlob(out), `${stem(file.name)}-redacted.pdf`)
    } catch (e) {
      alert((e as Error).message)
    }
    setBusy(false)
  }
  if (!file) return <PdfDrop onFile={setFile} />
  return (
    <div className="space-y-4">
      <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border bg-card/95 p-2 shadow-sm backdrop-blur">
        <span className="px-2 text-sm">Drag boxes over anything private · {boxes.length} redaction{boxes.length === 1 ? "" : "s"}</span>
        <Btn variant="ghost" disabled={!boxes.length} onClick={() => setBoxes(boxes.slice(0, -1))}>Undo</Btn>
        <select className={cn(field, "w-auto py-1")} value={dpi} onChange={(e) => setDpi(+e.target.value)}><option value={100}>100 DPI</option><option value={150}>150 DPI</option><option value={200}>200 DPI</option><option value={300}>300 DPI</option></select>
        <Btn className="ml-auto" disabled={busy || !boxes.length} onClick={exportPdf}>{busy ? "Redacting…" : "Download redacted PDF"}</Btn>
      </div>
      <p className="text-sm text-muted-foreground">Pages with redactions are flattened into images, so the hidden text is truly gone, not just covered. Other pages stay exactly as they were.</p>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {doc && sizes.map(([w, h], i) => (
        <div key={i} className="mx-auto max-w-3xl">
          <p className={cn(kicker, "mb-1")}>Page {i + 1}</p>
          <div className="relative overflow-hidden rounded-lg border bg-white shadow-sm">
            <Thumb doc={doc} n={i + 1} scale={1.6} />
            <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
              onPointerDown={(e) => { const [x, y] = pt(e, i); (e.currentTarget as Element).setPointerCapture(e.pointerId); setDrag({ page: i, x, y, w: 0, h: 0 }) }}
              onPointerMove={(e) => { if (!drag || drag.page !== i) return; const [x, y] = pt(e, i); setDrag({ ...drag, w: x - drag.x, h: y - drag.y }) }}
              onPointerUp={() => { if (drag && Math.abs(drag.w) > 3 && Math.abs(drag.h) > 3) setBoxes([...boxes, { page: drag.page, x: Math.min(drag.x, drag.x + drag.w), y: Math.min(drag.y, drag.y + drag.h), w: Math.abs(drag.w), h: Math.abs(drag.h) }]); setDrag(null) }}>
              {[...boxes, ...(drag ? [{ ...drag, x: Math.min(drag.x, drag.x + drag.w), y: Math.min(drag.y, drag.y + drag.h), w: Math.abs(drag.w), h: Math.abs(drag.h) }] : [])].filter((b) => b.page === i).map((b, k) => <rect key={k} x={b.x} y={b.y} width={b.w} height={b.h} fill="#000" />)}
            </svg>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ── viewer & presentation ───────────────────────────────────────────────── */
function Viewer() {
  const [file, setFile] = useState<File | null>(null)
  const { doc, err } = useLoaded(file)
  const [zoom, setZoom] = useState(1.2)
  const [q, setQ] = useState("")
  const [hits, setHits] = useState<number[]>([])
  const refs = useRef<(HTMLDivElement | null)[]>([])
  useEffect(() => {
    if (!doc || q.length < 2) return setHits([])
    let live = true
    ;(async () => {
      const h: number[] = []
      for (let i = 1; i <= doc.numPages; i++) {
        const t = (await (await doc.getPage(i)).getTextContent()).items.map((x: any) => x.str).join(" ")
        if (t.toLowerCase().includes(q.toLowerCase())) h.push(i)
      }
      if (live) setHits(h)
    })()
    return () => {
      live = false
    }
  }, [doc, q])
  if (!file) return <PdfDrop onFile={setFile} label="Open a PDF to read it" />
  return (
    <div className="space-y-3">
      <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border bg-card/95 p-2 text-sm shadow-sm backdrop-blur">
        <span className="truncate px-2 font-medium">{file.name}</span>
        <span className="text-muted-foreground">{doc?.numPages ?? "…"} pages · {fmtBytes(file.size)}</span>
        <Btn variant="ghost" onClick={() => setZoom(Math.max(0.4, zoom - 0.2))}>−</Btn>
        <span className="w-12 text-center">{Math.round(zoom * 100)}%</span>
        <Btn variant="ghost" onClick={() => setZoom(Math.min(3, zoom + 0.2))}>+</Btn>
        <input className={cn(field, "w-44 py-1")} placeholder="Find in document" value={q} onChange={(e) => setQ(e.target.value)} />
        {q.length > 1 && <span className="text-xs text-muted-foreground">{hits.length ? `on page${hits.length > 1 ? "s" : ""} ` : "not found"}{hits.slice(0, 12).map((h) => <button key={h} type="button" className="mx-0.5 underline" onClick={() => refs.current[h - 1]?.scrollIntoView({ behavior: "smooth" })}>{h}</button>)}</span>}
        <Btn variant="ghost" className="ml-auto" onClick={() => setFile(null)}>Close</Btn>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="space-y-4 overflow-x-auto rounded-xl bg-muted/40 p-4">
        {doc && [...Array(doc.numPages)].map((_, i) => (
          <div key={i} ref={(el) => { refs.current[i] = el }} className="mx-auto bg-white shadow" style={{ width: `${zoom * 50}%`, minWidth: 280 }}>
            <Thumb doc={doc} n={i + 1} scale={Math.min(3, zoom * 1.4)} />
          </div>
        ))}
      </div>
    </div>
  )
}
function Presentation() {
  const [file, setFile] = useState<File | null>(null)
  const { doc, err } = useLoaded(file)
  const [n, setN] = useState(1)
  const [url, setUrl] = useState("")
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!doc) return
    let live = true
    renderPage(doc, n, 2.2).then((c) => live && setUrl(c.toDataURL("image/jpeg", 0.92)))
    if (n < doc.numPages) renderPage(doc, n + 1, 2.2)
    return () => {
      live = false
    }
  }, [doc, n])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!doc) return
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) (e.preventDefault(), setN((x) => Math.min(doc.numPages, x + 1)))
      if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) (e.preventDefault(), setN((x) => Math.max(1, x - 1)))
      if (e.key === "Home") setN(1)
      if (e.key === "End") setN(doc.numPages)
      if (e.key.toLowerCase() === "f") box.current?.requestFullscreen()
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [doc])
  if (!file) return <PdfDrop onFile={setFile} label="Open a PDF to present" />
  return (
    <div className="space-y-3">
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div ref={box} className="group relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl bg-black" onClick={(e) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setN((x) => (e.clientX - r.left > r.width / 3 ? Math.min(doc?.numPages ?? 1, x + 1) : Math.max(1, x - 1))) }}>
        {url && <img src={url} alt={`Slide ${n}`} className="max-h-full max-w-full object-contain" />}
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm text-white opacity-0 backdrop-blur transition group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => setN(Math.max(1, n - 1))}><ChevronLeft className="size-5" /></button>
          <span>{n} / {doc?.numPages ?? "…"}</span>
          <button type="button" onClick={() => setN(Math.min(doc?.numPages ?? 1, n + 1))}><ChevronRight className="size-5" /></button>
          <button type="button" onClick={() => box.current?.requestFullscreen()} title="Full screen"><Maximize className="size-4" /></button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Arrow keys or click to move · F for full screen · Esc to exit.</p>
      {doc && (
        <div className="flex gap-2 overflow-x-auto pb-2">
          {[...Array(doc.numPages)].map((_, i) => <button key={i} type="button" onClick={() => setN(i + 1)} className={cn("w-28 shrink-0 overflow-hidden rounded-md border-2", n === i + 1 ? "border-primary" : "border-transparent")}><Thumb doc={doc} n={i + 1} scale={0.25} /></button>)}
        </div>
      )}
    </div>
  )
}

/* ── compare ─────────────────────────────────────────────────────────────── */
function Compare() {
  const [a, setA] = useState<File | null>(null)
  const [b, setB] = useState<File | null>(null)
  const [ta, setTa] = useState<string | null>(null)
  const [tb, setTb] = useState<string | null>(null)
  const [err, setErr] = useState("")
  useEffect(() => { if (a) a.arrayBuffer().then(openPdf).then((d) => pdfText(d, "\n\n")).then(setTa).catch((e) => setErr(e.message)) }, [a])
  useEffect(() => { if (b) b.arrayBuffer().then(openPdf).then((d) => pdfText(d, "\n\n")).then(setTb).catch((e) => setErr(e.message)) }, [b])
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Dropzone accept="application/pdf" compact label={a ? `Original: ${a.name}` : "Original PDF"} onFiles={(f) => setA(f[0])} />
        <Dropzone accept="application/pdf" compact label={b ? `Changed: ${b.name}` : "Changed PDF"} onFiles={(f) => setB(f[0])} />
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {ta !== null && tb !== null && <DiffTool a={ta} b={tb} labels={[a!.name, b!.name]} />}
      {(ta !== null && tb !== null && !ta.trim() && !tb.trim()) && <p className="text-sm text-muted-foreground">Neither file has a text layer (scanned PDFs). Try Image Compare on page images instead.</p>}
    </div>
  )
}

/* ── create PDFs from text, markdown, HTML ───────────────────────────────── */
function printHtml(html: string) {
  const f = document.createElement("iframe")
  f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"
  document.body.appendChild(f)
  f.contentDocument!.open()
  f.contentDocument!.write(html)
  f.contentDocument!.close()
  setTimeout(() => {
    f.contentWindow!.focus()
    f.contentWindow!.print()
    setTimeout(() => f.remove(), 1500)
  }, 400)
}
async function textPdf(src: string, o: { size: number; font: string; paper: string; margin: number; title: string }) {
  const PAPERS: Record<string, [number, number]> = { A4: [595.28, 841.89], Letter: [612, 792], A5: [419.53, 595.28] }
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(o.font === "mono" ? StandardFonts.Courier : o.font === "serif" ? StandardFonts.TimesRoman : StandardFonts.Helvetica)
  const [W, H] = PAPERS[o.paper]
  const m = o.margin
  const lh = o.size * 1.4
  const maxW = W - m * 2
  let page = doc.addPage([W, H])
  let y = H - m - o.size
  const lines: string[] = []
  for (const para of safe(src).replace(/\t/g, "    ").split("\n")) {
    if (!para) { lines.push(""); continue }
    let line = ""
    for (const word of para.split(/(\s+)/)) {
      if (font.widthOfTextAtSize(line + word, o.size) > maxW && line.trim()) {
        lines.push(line.trimEnd())
        line = word.trimStart()
      } else line += word
      while (font.widthOfTextAtSize(line, o.size) > maxW) {
        let k = line.length
        while (k > 1 && font.widthOfTextAtSize(line.slice(0, k), o.size) > maxW) k--
        lines.push(line.slice(0, k))
        line = line.slice(k)
      }
    }
    lines.push(line)
  }
  for (const l of lines) {
    if (y < m) {
      page = doc.addPage([W, H])
      y = H - m - o.size
    }
    if (l) page.drawText(l, { x: m, y, size: o.size, font, color: rgb(0.1, 0.1, 0.1) })
    y -= lh
  }
  doc.setTitle(o.title)
  return pdfBlob(doc)
}
function TextToPdf() {
  const [t, setT] = useState("Meeting notes, 8 December\n\n1. Ship the new tools page\n2. Review the invoice template\n3. Plan the January newsletter\n\nEverything here becomes a clean, selectable-text PDF, made right in your browser.")
  const [size, setSize] = useState(12)
  const [font, setFont] = useState("sans")
  const [paper, setPaper] = useState("A4")
  const [margin, setMargin] = useState(56)
  const [url, setUrl] = useState("")
  const [blob, setBlob] = useState<Blob | null>(null)
  useEffect(() => {
    const id = setTimeout(async () => {
      const b = await textPdf(t, { size, font, paper, margin, title: t.split("\n")[0].slice(0, 80) })
      setBlob(b)
      setUrl((old) => (old && URL.revokeObjectURL(old), URL.createObjectURL(b)))
    }, 400)
    return () => clearTimeout(id)
  }, [t, size, font, paper, margin])
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Text" action={<label className="cursor-pointer text-xs underline">Open .txt<input type="file" accept=".txt,.md,.csv,.log,text/*" className="hidden" onChange={async (e) => e.target.files?.[0] && setT(await e.target.files[0].text())} /></label>}>
        <textarea rows={18} className={cn(field, font === "mono" && "font-mono")} value={t} onChange={(e) => setT(e.target.value)} />
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select className={field} value={font} onChange={(e) => setFont(e.target.value)}><option value="sans">Sans</option><option value="serif">Serif</option><option value="mono">Mono</option></select>
          <select className={field} value={size} onChange={(e) => setSize(+e.target.value)}>{[9, 10, 11, 12, 14, 16, 18].map((s) => <option key={s} value={s}>{s} pt</option>)}</select>
          <select className={field} value={paper} onChange={(e) => setPaper(e.target.value)}><option>A4</option><option>Letter</option><option>A5</option></select>
          <select className={field} value={margin} onChange={(e) => setMargin(+e.target.value)}><option value={36}>Narrow</option><option value={56}>Normal</option><option value={72}>Wide</option></select>
        </div>
      </Panel>
      <Panel title="PDF" action={<Btn className="py-1 text-xs" disabled={!blob} onClick={() => blob && save(blob, "document.pdf")}>Download PDF</Btn>}>
        {url && <iframe title="PDF preview" src={url} className="aspect-[1/1.3] w-full rounded-xl border bg-white" />}
      </Panel>
    </div>
  )
}
const MD_SAMPLE = `# Project proposal\n\n**Prepared for:** Acme Co.  \n**Date:** ${new Date().toLocaleDateString()}\n\n## Summary\n\nWe'll rebuild the marketing site so it loads in under a second and is easy for your team to edit.\n\n## Scope\n\n- New design system\n- 12 page templates\n- CMS setup and training\n\n| Phase | Weeks | Cost |\n|---|---|---|\n| Design | 3 | ₹1,20,000 |\n| Build | 5 | ₹2,40,000 |\n\n> Prices valid for 30 days.\n\n\`\`\`js\nconsole.log("Hello, PDF")\n\`\`\`\n`
function DocToPdf({ kind }: { kind: "md" | "html" }) {
  const [src, setSrc] = useState(kind === "md" ? MD_SAMPLE : `<h1>Hello PDF</h1>\n<p>Write or paste <strong>HTML</strong> here. Styles in a &lt;style&gt; tag work too.</p>\n<ul><li>Lists</li><li>Tables</li><li>Images</li></ul>`)
  const html = useMemo(() => (kind === "md" ? printable("Document", marked.parse(src, { async: false }) as string) : /<html/i.test(src) ? src : printable("Document", src)), [src, kind])
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={kind === "md" ? "Markdown" : "HTML"} action={<label className="cursor-pointer text-xs underline">Open file<input type="file" accept={kind === "md" ? ".md,.markdown,.txt" : ".html,.htm"} className="hidden" onChange={async (e) => e.target.files?.[0] && setSrc(await e.target.files[0].text())} /></label>}>
        <textarea rows={22} className={cn(field, "font-mono text-xs")} value={src} onChange={(e) => setSrc(e.target.value)} />
      </Panel>
      <Panel title="Preview" action={<><Btn variant="ghost" className="py-1 text-xs" onClick={() => save(new Blob([html], { type: "text/html" }), "document.html")}>HTML</Btn><Btn className="py-1 text-xs" onClick={() => printHtml(html)}>Save as PDF</Btn></>}>
        <iframe title="Preview" srcDoc={html} sandbox="allow-same-origin allow-modals" className="aspect-[1/1.3] w-full rounded-xl border bg-white" />
        <p className="mt-2 text-xs text-muted-foreground">“Save as PDF” opens your browser&apos;s print dialog. Choose “Save as PDF” as the printer for a crisp, text-selectable PDF.</p>
      </Panel>
    </div>
  )
}

export const Custom: Record<string, Spec> = {
  "pdf-organizer": { type: "custom", C: () => <Organizer title="PDF" /> },
  "pdf-studio": { type: "custom", C: () => <Organizer title="PDF" /> },
  "pdf-editor": { type: "custom", C: () => <Markup start="text" label="Download PDF" /> },
  "pdf-annotate": { type: "custom", C: () => <Markup start="highlight" label="Download PDF" /> },
  "pdf-sign": { type: "custom", C: () => <Markup start="sign" label="Download signed PDF" /> },
  "pdf-redact": { type: "custom", C: Redact },
  "pdf-viewer": { type: "custom", C: Viewer },
  "pdf-presentation": { type: "custom", C: Presentation },
  "pdf-compare": { type: "custom", C: Compare },
  "text-to-pdf": { type: "custom", C: TextToPdf },
  "markdown-to-pdf": { type: "custom", C: () => <DocToPdf kind="md" /> },
  "html-to-pdf": { type: "custom", C: () => <DocToPdf kind="html" /> },
}
