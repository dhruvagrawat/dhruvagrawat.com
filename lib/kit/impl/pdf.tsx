"use client"

import { PDFDocument, PDFName, PDFRawStream, PDFDict, PDFArray, PDFRef, PDFNumber, StandardFonts, degrees, rgb, decodePDFRawStream, type PDFPage, type PDFFont } from "@cantoo/pdf-lib"
import { fileToCanvas, toBlob } from "@/components/kit/runner"
import { fmtBytes } from "@/components/kit/ui"
import type { FileSpec, Opt, Result, SpecMap, Vals } from "../types"
import { openPdf, pageLines, pdfText, renderPage } from "../pdfjs"
import { Custom } from "./pdf-ui"
import { loadPdf, pdfBlob, printable } from "../pdfcore"

/* ── helpers ─────────────────────────────────────────────────────────────── */
const R = (key: string, label: string, def: number, min: number, max: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "range", def, min, max, ...extra }) as Opt
const N = (key: string, label: string, def: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "number", def, ...extra }) as Opt
const T = (key: string, label: string, def: string, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "text", def, ...extra }) as Opt
const S = (key: string, label: string, def: string, choices: (string | [string, string])[]): Opt => ({ key, label, type: "select", def, choices })
const B = (key: string, label: string, def: boolean): Opt => ({ key, label, type: "bool", def })
const C = (key: string, label: string, def: string): Opt => ({ key, label, type: "color", def })
const PDF = "application/pdf,.pdf"
const stem = (n: string) => n.replace(/\.pdf$/i, "")

const one = (blob: Blob, name: string, extra: Partial<Result> = {}): Result => ({ downloads: [{ blob, name }], stats: [{ label: "Output", value: fmtBytes(blob.size) }, ...(extra.stats ?? [])], ...extra, ...(extra.stats ? { stats: [{ label: "Output", value: fmtBytes(blob.size) }, ...extra.stats] } : {}) })

/** "1-3, 5, 8-" → zero-based indices (in order, duplicates kept). "all" or empty → every page. */
export function parseRanges(s: string, n: number): number[] {
  const t = s.trim().toLowerCase()
  if (!t || t === "all") return [...Array(n).keys()]
  const out: number[] = []
  for (const part of t.split(/[,;\s]+/).filter(Boolean)) {
    if (part === "odd" || part === "even") {
      for (let i = part === "odd" ? 0 : 1; i < n; i += 2) out.push(i)
      continue
    }
    const m = part.match(/^(\d+|last)?(?:(-)(\d+|last)?)?$/)
    if (!m) throw new Error(`"${part}" isn't a page range. Use things like 1-3, 5, 8-.`)
    const num = (x: string | undefined, d: number) => (x === undefined ? d : x === "last" ? n : +x)
    const a = num(m[1], 1)
    const b = m[2] ? num(m[3], n) : a
    if (a < 1 || b < 1 || a > n || b > n) throw new Error(`Page ${Math.max(a, b)} doesn't exist (this PDF has ${n} pages).`)
    const step = a <= b ? 1 : -1
    for (let i = a; step > 0 ? i <= b : i >= b; i += step) out.push(i - 1)
  }
  return out
}
async function pick(doc: PDFDocument, idx: number[]) {
  const out = await PDFDocument.create({ updateMetadata: false })
  const pages = await out.copyPages(doc, idx)
  pages.forEach((p) => out.addPage(p))
  return out
}
const safe = (s: string) => s.replace(/₹/g, "Rs.").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/…/g, "...").replace(/[^\x20-\x7e\xa0-\xff€•]/g, "?")
const hexRgb = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255)
const PAPER: Record<string, [number, number]> = { A3: [841.89, 1190.55], A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792], Legal: [612, 1008], Tabloid: [792, 1224] }
const paperName = (w: number, h: number) => {
  const [a, b] = [Math.min(w, h), Math.max(w, h)]
  for (const [n, [pw, ph]] of Object.entries(PAPER)) if (Math.abs(a - pw) < 3 && Math.abs(b - ph) < 3) return n + (w > h ? " landscape" : "")
  return "Custom"
}
const PDF_PERMS: Opt[] = [B("print", "Allow printing", true), B("copy", "Allow copying text", false), B("modify", "Allow editing", false), B("annot", "Allow comments & forms", true)]
const perms = (o: Vals) => ({ printing: o.print ? ("highResolution" as const) : false, copying: o.copy, modifying: o.modify, annotating: o.annot, fillingForms: o.annot, contentAccessibility: true, documentAssembly: o.modify })

/* ── stamping text on pages (numbers, headers, bates, dates, watermark) ──── */
type Pos = "tl" | "tc" | "tr" | "bl" | "bc" | "br"
function stamp(page: PDFPage, font: PDFFont, text: string, pos: Pos, size: number, margin: number, color = rgb(0.2, 0.2, 0.2)) {
  const { width, height } = page.getSize()
  const w = font.widthOfTextAtSize(text, size)
  const x = pos[1] === "l" ? margin : pos[1] === "c" ? (width - w) / 2 : width - margin - w
  const y = pos[0] === "t" ? height - margin - size : margin
  page.drawText(text, { x, y, size, font, color })
}
const POS: Opt = S("pos", "Position", "bc", [["bc", "Bottom centre"], ["br", "Bottom right"], ["bl", "Bottom left"], ["tc", "Top centre"], ["tr", "Top right"], ["tl", "Top left"]])
const fill = (tpl: string, i: number, n: number, f: File, date: string) => tpl.replace(/\{n\}/g, String(i + 1)).replace(/\{total\}/g, String(n)).replace(/\{file\}/g, stem(f.name)).replace(/\{date\}/g, date)

/* ── text-based exports ──────────────────────────────────────────────────── */
async function toMarkdown(f: File) {
  const doc = await openPdf(await f.arrayBuffer())
  const all: { text: string; size: number; x: number; gap: number; page: number }[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const ls = await pageLines(doc, p)
    ls.forEach((l, i) => all.push({ text: l.text, size: l.size, x: l.x, gap: i ? l.y - ls[i - 1].y : 99, page: p }))
  }
  const sizes = all.map((l) => l.size).sort((a, b) => a - b)
  const body = sizes[Math.floor(sizes.length / 2)] || 10
  const out: string[] = []
  let para = ""
  const flush = () => {
    if (para) out.push(para.trim())
    para = ""
  }
  for (const l of all) {
    const t = l.text.trim()
    if (l.size > body * 1.6) (flush(), out.push(`# ${t}`))
    else if (l.size > body * 1.3) (flush(), out.push(`## ${t}`))
    else if (l.size > body * 1.12 && t.length < 90) (flush(), out.push(`### ${t}`))
    else if (/^([•●▪◦\-–*]|\d+[.)])\s+/.test(t)) (flush(), out.push(t.replace(/^[•●▪◦–*]\s+/, "- ")))
    else {
      if (l.gap > l.size * 1.8) flush()
      para = para.endsWith("-") ? para.slice(0, -1) + t : para ? `${para} ${t}` : t
    }
  }
  flush()
  return out.join("\n\n")
}
async function toHtml(f: File) {
  const doc = await openPdf(await f.arrayBuffer())
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)
  const pages: string[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const vp = page.getViewport({ scale: 1 })
    const ls = await pageLines(doc, p)
    pages.push(`<section class="page" style="width:${vp.width.toFixed(0)}px;height:${vp.height.toFixed(0)}px">\n${ls.map((l) => `  <p style="left:${l.x.toFixed(1)}px;top:${(l.y - l.size).toFixed(1)}px;font-size:${l.size.toFixed(1)}px">${esc(l.text)}</p>`).join("\n")}\n</section>`)
  }
  return `<!doctype html>\n<html><head><meta charset="utf-8"><title>${esc(stem(f.name))}</title>\n<style>body{background:#e7e5e4;margin:0;padding:24px;font-family:Helvetica,Arial,sans-serif}.page{position:relative;background:#fff;margin:0 auto 24px;box-shadow:0 2px 10px rgba(0,0,0,.15);overflow:hidden}.page p{position:absolute;margin:0;white-space:pre;line-height:1}</style>\n</head><body>\n${pages.join("\n")}\n</body></html>`
}
const xmlEsc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
export async function xlsx(sheets: { name: string; rows: (string | number)[][] }[]) {
  const JSZip = (await import("jszip")).default
  const z = new JSZip()
  const col = (i: number) => { let s = ""; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s }
  z.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`)
  z.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  z.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name.slice(0, 31).replace(/[\\/?*[\]:]/g, " "))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`)
  z.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`)
  sheets.forEach((s, i) => {
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      const ref = `${col(ci)}${ri + 1}`
      const n = typeof v === "number" ? v : /^-?\d+(\.\d+)?$/.test(String(v).replace(/,/g, "")) && String(v).length < 16 ? Number(String(v).replace(/,/g, "")) : null
      return n !== null && Number.isFinite(n) ? `<c r="${ref}"><v>${n}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(String(v))}</t></is></c>`
    }).join("")}</row>`).join("")
    z.file(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`)
  })
  return z.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
}
async function toExcel(f: File, o: Vals): Promise<Result> {
  const doc = await openPdf(await f.arrayBuffer())
  const sheets: { name: string; rows: string[][] }[] = []
  const all: string[][] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const ls = await pageLines(doc, p)
    const rows = ls.map((l) => {
      const cells: string[] = []
      let cur = ""
      let end = -Infinity
      for (const it of l.items) {
        if (cur && it.x - end > l.size * o.gap) (cells.push(cur.trim()), (cur = ""))
        cur += (cur && !cur.endsWith(" ") ? " " : "") + it.str
        end = it.x + it.w
      }
      cells.push(cur.trim())
      return cells
    })
    sheets.push({ name: `Page ${p}`, rows })
    all.push(...rows)
  }
  const blob = await xlsx(o.split ? sheets : [{ name: stem(f.name), rows: all }])
  const csv = all.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n")
  return { downloads: [{ blob, name: `${stem(f.name)}.xlsx` }, { blob: new Blob([csv], { type: "text/csv" }), name: `${stem(f.name)}.csv` }], table: { head: all[0]?.map((_, i) => `Col ${i + 1}`) ?? [], rows: all.slice(0, 200).map((r) => r) }, note: "Columns are detected from gaps between words. Works best on PDFs made from spreadsheets or with clear tables; scanned PDFs have no text to extract." }
}

/* ── raster helpers ──────────────────────────────────────────────────────── */
async function rasterPages(f: File, idx: number[] | null, dpi: number, type: string, q: number, prefix?: string) {
  const doc = await openPdf(await f.arrayBuffer())
  const list = idx ?? [...Array(doc.numPages).keys()]
  const images: { url: string; name: string; blob: Blob }[] = []
  const ext = type.split("/")[1].replace("jpeg", "jpg")
  for (const i of list) {
    const c = await renderPage(doc, i + 1, dpi / 72)
    const blob = await toBlob(c, type, q)
    images.push({ url: URL.createObjectURL(blob), name: `${prefix ?? stem(f.name)}-page-${String(i + 1).padStart(String(doc.numPages).length, "0")}.${ext}`, blob })
  }
  return images
}
const DPI: Opt = S("dpi", "Resolution", "150", [["72", "72 DPI (screen)"], ["150", "150 DPI (good)"], ["200", "200 DPI"], ["300", "300 DPI (print)"]])
const imgOut = (type: string): FileSpec => ({
  type: "file",
  accept: PDF,
  button: "Convert",
  opts: [DPI, T("pages", "Pages (blank = all)", "", { placeholder: "e.g. 1-3, 5" }), ...(type === "image/png" ? [] : [R("q", "Quality", 85, 30, 100, { suffix: "%" })])],
  run: async ([f], o) => {
    const doc = await loadPdf(f)
    const images = await rasterPages(f, parseRanges(o.pages, doc.getPageCount()), +o.dpi, type, (o.q ?? 90) / 100)
    return { images, downloads: images.map((i) => ({ blob: i.blob, name: i.name })) }
  },
})

/* ── inspectors ──────────────────────────────────────────────────────────── */
async function inspect(f: File): Promise<Result> {
  const buf = await f.arrayBuffer()
  const head = new TextDecoder().decode(new Uint8Array(buf, 0, 16)).match(/%PDF-(\d\.\d)/)?.[1] ?? "?"
  const enc = /\/Encrypt\b/.test(new TextDecoder("latin1").decode(new Uint8Array(buf, Math.max(0, buf.byteLength - 4096))))
  const doc = await loadPdf(buf)
  const pages = doc.getPages()
  const sizes = new Map<string, number>()
  pages.forEach((p) => { const { width, height } = p.getSize(); const k = `${paperName(width, height)} (${Math.round(width)}×${Math.round(height)} pt)`; sizes.set(k, (sizes.get(k) ?? 0) + 1) })
  let fields = 0
  try { fields = doc.getForm().getFields().length } catch {}
  const fonts = fontList(doc)
  const d = (x?: Date) => (x ? x.toLocaleString() : "–")
  return {
    stats: [{ label: "Pages", value: pages.length, big: true }, { label: "File size", value: fmtBytes(f.size) }, { label: "PDF version", value: head }, { label: "Form fields", value: fields }, { label: "Fonts", value: fonts.length }, { label: "Encrypted", value: enc ? "Yes" : "No" }],
    table: { head: ["Property", "Value"], rows: [["Title", doc.getTitle() ?? "–"], ["Author", doc.getAuthor() ?? "–"], ["Subject", doc.getSubject() ?? "–"], ["Keywords", doc.getKeywords() ?? "–"], ["Creator", doc.getCreator() ?? "–"], ["Producer", doc.getProducer() ?? "–"], ["Created", d(doc.getCreationDate())], ["Modified", d(doc.getModificationDate())], ...[...sizes].map(([k, v]) => [`Page size`, `${k} × ${v}`] as [string, string])] },
  }
}
function fontList(doc: PDFDocument) {
  const out = new Map<string, [string, string, string]>()
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || obj.get(PDFName.of("Type")) !== PDFName.of("Font")) continue
    const base = String(obj.get(PDFName.of("BaseFont")) ?? "?").replace(/^\//, "")
    const sub = String(obj.get(PDFName.of("Subtype")) ?? "").replace(/^\//, "")
    if (sub === "Type0") continue
    const desc = obj.lookup(PDFName.of("FontDescriptor"))
    const emb = desc instanceof PDFDict && (desc.has(PDFName.of("FontFile")) || desc.has(PDFName.of("FontFile2")) || desc.has(PDFName.of("FontFile3")))
    const name = base.replace(/^[A-Z]{6}\+/, "")
    out.set(base, [name, sub, emb ? (base.includes("+") ? "Embedded subset" : "Embedded") : "Not embedded"])
  }
  return [...out.values()]
}
async function sizeAnalysis(f: File): Promise<Result> {
  const doc = await loadPdf(f)
  const cats: Record<string, [number, number]> = {}
  const add = (k: string, n: number) => { cats[k] = cats[k] ?? [0, 0]; cats[k][0]++; cats[k][1] += n }
  const big: [string, number][] = []
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream) {
      const d = obj.dict
      const sub = String(d.get(PDFName.of("Subtype")) ?? "")
      const type = String(d.get(PDFName.of("Type")) ?? "")
      const n = obj.contents.length
      const k = sub === "/Image" ? "Images" : /FontFile/.test(String(d)) || d.has(PDFName.of("Length1")) || sub === "/Type1C" || sub === "/CIDFontType0C" || sub === "/OpenType" ? "Fonts" : type === "/XRef" ? "Cross-reference" : type === "/ObjStm" ? "Object streams" : type === "/Metadata" ? "Metadata (XMP)" : type === "/EmbeddedFile" ? "Attachments" : sub === "/Form" ? "Reusable graphics" : "Page content & other streams"
      add(k, n)
      if (n > 50000) big.push([`${k} · object ${ref.objectNumber}${sub === "/Image" ? ` · ${d.get(PDFName.of("Width"))}×${d.get(PDFName.of("Height"))}` : ""}`, n])
    } else add("Other objects", 40)
  }
  const total = Object.values(cats).reduce((a, [, n]) => a + n, 0) || 1
  return {
    stats: [{ label: "File size", value: fmtBytes(f.size), big: true }, { label: "Pages", value: doc.getPageCount() }],
    table: { head: ["What", "Objects", "Size", "Share"], rows: Object.entries(cats).sort((a, b) => b[1][1] - a[1][1]).map(([k, [c, n]]) => [k, c, fmtBytes(n), `${((n / total) * 100).toFixed(1)}%`]) },
    note: big.length ? `Largest items: ${big.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} (${fmtBytes(n)})`).join("; ")}. If images dominate, try PDF Compress.` : undefined,
  }
}
async function structure(f: File): Promise<Result> {
  const doc = await loadPdf(f)
  const js = await openPdf(await f.arrayBuffer())
  const outline = (await js.getOutline()) ?? []
  const lines: string[] = []
  const walk = (items: any[], d: number) => items.forEach((it) => { lines.push(`${"  ".repeat(d)}• ${it.title}`); if (it.items?.length) walk(it.items, d + 1) })
  walk(outline, 0)
  const cat = doc.catalog
  const keys = cat.keys().map((k) => String(k).slice(1))
  const counts: Record<string, number> = {}
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const d = obj instanceof PDFDict ? obj : obj instanceof PDFRawStream ? obj.dict : null
    const t = d ? String(d.get(PDFName.of("Type")) ?? d.get(PDFName.of("Subtype")) ?? (obj instanceof PDFRawStream ? "stream" : "dict")).replace(/^\//, "") : obj.constructor.name.replace(/^PDF/, "")
    counts[t] = (counts[t] ?? 0) + 1
  }
  return {
    stats: [{ label: "Pages", value: doc.getPageCount() }, { label: "Objects", value: doc.context.largestObjectNumber }, { label: "Bookmarks", value: lines.length }, { label: "Has forms", value: keys.includes("AcroForm") ? "Yes" : "No" }, { label: "Tagged (accessible)", value: keys.includes("StructTreeRoot") ? "Yes" : "No" }],
    table: { head: ["Object type", "Count"], rows: Object.entries(counts).sort((a, b) => b[1] - a[1]) },
    text: `Catalog entries: ${keys.join(", ")}\n\nBookmarks:\n${lines.join("\n") || "(none)"}`,
  }
}
async function colorSpaces(f: File): Promise<Result> {
  const doc = await loadPdf(f)
  const img: Record<string, number> = {}
  let cmykOps = 0
  let rgbOps = 0
  let grayOps = 0
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue
    const d = obj.dict
    if (String(d.get(PDFName.of("Subtype"))) === "/Image") {
      let cs = d.get(PDFName.of("ColorSpace"))
      if (cs instanceof PDFRef) cs = doc.context.lookup(cs)
      const name = cs instanceof PDFArray ? String(cs.get(0)) : String(cs ?? (d.get(PDFName.of("ImageMask")) ? "Mask" : "?"))
      img[name.replace(/^\//, "")] = (img[name.replace(/^\//, "")] ?? 0) + 1
    } else if (!d.has(PDFName.of("Type")) && !d.has(PDFName.of("Subtype"))) {
      try {
        const t = new TextDecoder("latin1").decode(decodePDFRawStream(obj).decode())
        cmykOps += (t.match(/\s[kK]\s/g) ?? []).length
        rgbOps += (t.match(/\s(rg|RG)\s/g) ?? []).length
        grayOps += (t.match(/\s[gG]\s/g) ?? []).length
      } catch {}
    }
  }
  const verdict = cmykOps || img.DeviceCMYK ? "Contains CMYK (print-ready colour)" : rgbOps || img.DeviceRGB || img.ICCBased ? "RGB (screen colour)" : "Greyscale / black only"
  return { stats: [{ label: "Overall", value: verdict, big: true }, { label: "RGB colour operations", value: rgbOps }, { label: "CMYK colour operations", value: cmykOps }, { label: "Grey operations", value: grayOps }], table: { head: ["Image colour space", "Images"], rows: Object.entries(img) } }
}
async function images(f: File): Promise<Result> {
  const doc = await loadPdf(f)
  const out: { url: string; name: string; blob: Blob }[] = []
  let skipped = 0
  let n = 0
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || String(obj.dict.get(PDFName.of("Subtype"))) !== "/Image") continue
    const d = obj.dict
    const filter = String(d.get(PDFName.of("Filter")) ?? "")
    const w = (d.get(PDFName.of("Width")) as PDFNumber)?.asNumber?.() ?? 0
    const h = (d.get(PDFName.of("Height")) as PDFNumber)?.asNumber?.() ?? 0
    if (w * h < 400) continue
    n++
    try {
      if (filter.includes("DCTDecode") && !filter.includes("[")) {
        const blob = new Blob([obj.contents as BlobPart], { type: "image/jpeg" })
        out.push({ url: URL.createObjectURL(blob), name: `image-${ref.objectNumber}.jpg`, blob })
        continue
      }
      let cs = d.get(PDFName.of("ColorSpace"))
      if (cs instanceof PDFRef) cs = doc.context.lookup(cs)
      const csn = String(cs instanceof PDFArray ? cs.get(0) : cs)
      const bpc = (d.get(PDFName.of("BitsPerComponent")) as PDFNumber)?.asNumber?.() ?? 8
      const ch = csn === "/DeviceRGB" ? 3 : csn === "/DeviceGray" ? 1 : csn === "/ICCBased" ? ((doc.context.lookup((cs as PDFArray).get(1)) as PDFRawStream)?.dict?.get(PDFName.of("N")) as PDFNumber)?.asNumber?.() ?? 3 : 0
      if (bpc !== 8 || !(ch === 1 || ch === 3)) { skipped++; continue }
      const raw = decodePDFRawStream(obj).decode()
      if (raw.length < w * h * ch) { skipped++; continue }
      const c = document.createElement("canvas")
      c.width = w
      c.height = h
      const x = c.getContext("2d")!
      const id = x.createImageData(w, h)
      for (let i = 0; i < w * h; i++) {
        id.data[i * 4] = raw[i * ch]
        id.data[i * 4 + 1] = raw[i * ch + (ch === 3 ? 1 : 0)]
        id.data[i * 4 + 2] = raw[i * ch + (ch === 3 ? 2 : 0)]
        id.data[i * 4 + 3] = 255
      }
      x.putImageData(id, 0, 0)
      const blob = await toBlob(c, "image/png")
      out.push({ url: URL.createObjectURL(blob), name: `image-${ref.objectNumber}.png`, blob })
    } catch {
      skipped++
    }
  }
  return { images: out, downloads: out.map((i) => ({ blob: i.blob, name: i.name })), stats: [{ label: "Images found", value: n }, { label: "Extracted", value: out.length }], note: skipped ? `${skipped} image(s) use formats this tool can't decode (like JPEG 2000, CMYK or 1-bit). Use PDF to Images to capture them as page renders.` : out.length ? undefined : "No embedded images found." }
}

/* ── layout operations ───────────────────────────────────────────────────── */
async function nUp(doc: PDFDocument, per: number, size: [number, number], landscape: boolean, gap: number, border: boolean) {
  const out = await PDFDocument.create()
  const [W, H] = landscape ? [size[1], size[0]] : size
  const cols = per === 2 ? (landscape ? 2 : 1) : per === 4 ? 2 : per === 6 ? (landscape ? 3 : 2) : per === 8 ? (landscape ? 4 : 2) : 3
  const rows = Math.ceil(per / cols)
  const cw = (W - gap * (cols + 1)) / cols
  const ch = (H - gap * (rows + 1)) / rows
  const emb = await out.embedPages(doc.getPages())
  for (let i = 0; i < emb.length; i += per) {
    const pg = out.addPage([W, H])
    emb.slice(i, i + per).forEach((e, k) => {
      const s = Math.min(cw / e.width, ch / e.height)
      const cx = gap + (k % cols) * (cw + gap)
      const cy = H - gap - (Math.floor(k / cols) + 1) * ch - Math.floor(k / cols) * gap
      const x = cx + (cw - e.width * s) / 2
      const y = cy + (ch - e.height * s) / 2
      pg.drawPage(e, { x, y, xScale: s, yScale: s })
      if (border) pg.drawRectangle({ x, y, width: e.width * s, height: e.height * s, borderColor: rgb(0.7, 0.7, 0.7), borderWidth: 0.5 })
    })
  }
  return out
}
async function booklet(doc: PDFDocument, size: [number, number]) {
  const n0 = doc.getPageCount()
  const n = Math.ceil(n0 / 4) * 4
  const out = await PDFDocument.create()
  const emb = await out.embedPages(doc.getPages())
  const [W, H] = [size[1], size[0]]
  const half = W / 2
  const place = (pg: PDFPage, idx: number, left: boolean) => {
    if (idx >= n0) return
    const e = emb[idx]
    const s = Math.min(half / e.width, H / e.height)
    pg.drawPage(e, { x: (left ? 0 : half) + (half - e.width * s) / 2, y: (H - e.height * s) / 2, xScale: s, yScale: s })
  }
  for (let i = 0; i < n / 2; i += 2) {
    const front = out.addPage([W, H])
    place(front, n - 1 - i, true)
    place(front, i, false)
    const back = out.addPage([W, H])
    place(back, i + 1, true)
    place(back, n - 2 - i, false)
  }
  return out
}

/* ── docx / pptx ─────────────────────────────────────────────────────────── */
async function docxHtml(f: File) {
  const JSZip = (await import("jszip")).default
  const z = await JSZip.loadAsync(await f.arrayBuffer())
  const xml = await z.file("word/document.xml")?.async("string")
  if (!xml) throw new Error("That doesn't look like a .docx file")
  const rels = new DOMParser().parseFromString((await z.file("word/_rels/document.xml.rels")?.async("string")) ?? "<r/>", "application/xml")
  const relMap = new Map([...rels.getElementsByTagName("Relationship")].map((r) => [r.getAttribute("Id")!, r.getAttribute("Target")!]))
  const doc = new DOMParser().parseFromString(xml, "application/xml")
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)
  const imgCache = new Map<string, string>()
  const runs = async (p: Element) => {
    let h = ""
    for (const r of [...p.getElementsByTagNameNS(W, "r")]) {
      const pr = r.getElementsByTagNameNS(W, "rPr")[0]
      let t = [...r.childNodes].map((n) => ((n as Element).localName === "t" ? esc(n.textContent ?? "") : (n as Element).localName === "tab" ? "&emsp;" : (n as Element).localName === "br" ? "<br>" : "")).join("")
      const blip = r.getElementsByTagName("a:blip")[0]
      if (blip) {
        const id = blip.getAttribute("r:embed")!
        const target = relMap.get(id)
        if (target) {
          if (!imgCache.has(target)) {
            const b = await z.file(`word/${target.replace(/^\.?\//, "")}`)?.async("base64")
            imgCache.set(target, b ? `data:image/${target.split(".").pop()};base64,${b}` : "")
          }
          t += `<img src="${imgCache.get(target)}" style="max-width:100%">`
        }
      }
      if (pr?.getElementsByTagNameNS(W, "b")[0]) t = `<b>${t}</b>`
      if (pr?.getElementsByTagNameNS(W, "i")[0]) t = `<i>${t}</i>`
      if (pr?.getElementsByTagNameNS(W, "u")[0]) t = `<u>${t}</u>`
      h += t
    }
    return h
  }
  const body = doc.getElementsByTagNameNS(W, "body")[0]
  let html = ""
  let inList = false
  for (const el of [...body.children]) {
    if (el.localName === "p") {
      const style = el.getElementsByTagNameNS(W, "pStyle")[0]?.getAttributeNS(W, "val") ?? el.getElementsByTagNameNS(W, "pStyle")[0]?.getAttribute("w:val") ?? ""
      const list = !!el.getElementsByTagNameNS(W, "numPr")[0]
      const inner = await runs(el)
      const jc = el.getElementsByTagNameNS(W, "jc")[0]?.getAttribute("w:val")
      const align = jc === "center" ? ' style="text-align:center"' : jc === "right" ? ' style="text-align:right"' : ""
      if (list && !inList) (html += "<ul>"), (inList = true)
      if (!list && inList) (html += "</ul>"), (inList = false)
      const hm = style.match(/Heading(\d)|Title/i)
      if (list) html += `<li>${inner}</li>`
      else if (hm) html += `<h${hm[1] ?? 1}${align}>${inner}</h${hm[1] ?? 1}>`
      else html += inner ? `<p${align}>${inner}</p>` : "<p>&nbsp;</p>"
    } else if (el.localName === "tbl") {
      if (inList) (html += "</ul>"), (inList = false)
      html += "<table>"
      for (const tr of [...el.getElementsByTagNameNS(W, "tr")]) {
        html += "<tr>"
        for (const tc of [...tr.getElementsByTagNameNS(W, "tc")]) html += `<td>${(await Promise.all([...tc.getElementsByTagNameNS(W, "p")].map(runs))).join("<br>")}</td>`
        html += "</tr>"
      }
      html += "</table>"
    }
  }
  if (inList) html += "</ul>"
  return html
}
async function pptxPdf(f: File, o: Vals) {
  const JSZip = (await import("jszip")).default
  const z = await JSZip.loadAsync(await f.arrayBuffer())
  const pres = new DOMParser().parseFromString((await z.file("ppt/presentation.xml")?.async("string")) ?? "", "application/xml")
  const sz = pres.getElementsByTagName("p:sldSz")[0]
  if (!sz) throw new Error("That doesn't look like a .pptx file")
  const EMU = 12700
  const SW = +sz.getAttribute("cx")! / EMU
  const SH = +sz.getAttribute("cy")! / EMU
  const slides = Object.keys(z.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => +a.match(/\d+/)![0] - +b.match(/\d+/)![0])
  const out = await PDFDocument.create()
  const scale = 2
  for (const path of slides) {
    const xml = new DOMParser().parseFromString(await z.file(path)!.async("string"), "application/xml")
    const relXml = new DOMParser().parseFromString((await z.file(path.replace("slides/", "slides/_rels/") + ".rels")?.async("string")) ?? "<r/>", "application/xml")
    const rel = new Map([...relXml.getElementsByTagName("Relationship")].map((r) => [r.getAttribute("Id")!, r.getAttribute("Target")!]))
    const c = document.createElement("canvas")
    c.width = SW * scale
    c.height = SH * scale
    const x = c.getContext("2d")!
    x.scale(scale, scale)
    const bg = xml.getElementsByTagName("p:bg")[0]?.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val")
    x.fillStyle = bg ? `#${bg}` : "#ffffff"
    x.fillRect(0, 0, SW, SH)
    const shapes = [...xml.getElementsByTagName("p:spTree")[0]?.children ?? []]
    for (const sp of shapes) {
      const off = sp.getElementsByTagName("a:off")[0]
      const ext = sp.getElementsByTagName("a:ext")[0]
      if (!off || !ext) continue
      const [sx, sy, sw, sh] = [+off.getAttribute("x")! / EMU, +off.getAttribute("y")! / EMU, +ext.getAttribute("cx")! / EMU, +ext.getAttribute("cy")! / EMU]
      if (sp.localName === "pic") {
        const id = sp.getElementsByTagName("a:blip")[0]?.getAttribute("r:embed")
        const target = id && rel.get(id)
        const file = target && z.file(`ppt/${target.replace(/^\.\.\//, "")}`)
        if (file) {
          try {
            const bmp = await createImageBitmap(await file.async("blob"))
            x.drawImage(bmp, sx, sy, sw, sh)
          } catch {}
        }
        continue
      }
      const fillc = sp.getElementsByTagName("p:spPr")[0]?.getElementsByTagName("a:solidFill")[0]?.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val")
      if (fillc) {
        x.fillStyle = `#${fillc}`
        x.fillRect(sx, sy, sw, sh)
      }
      let ty = sy + 6
      const isTitle = /title|ctrTitle/.test(sp.getElementsByTagName("p:ph")[0]?.getAttribute("type") ?? "")
      for (const p of [...sp.getElementsByTagName("a:p")]) {
        const text = [...p.getElementsByTagName("a:t")].map((t) => t.textContent).join("")
        const rPr = p.getElementsByTagName("a:rPr")[0] ?? p.getElementsByTagName("a:defRPr")[0]
        const size = rPr?.getAttribute("sz") ? +rPr.getAttribute("sz")! / 100 : isTitle ? 36 : 18
        const col = rPr?.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val")
        const algn = p.getElementsByTagName("a:pPr")[0]?.getAttribute("algn")
        x.font = `${rPr?.getAttribute("b") === "1" || isTitle ? "700" : "400"} ${size}px Calibri, Arial, sans-serif`
        x.fillStyle = col ? `#${col}` : "#222"
        x.textAlign = algn === "ctr" ? "center" : algn === "r" ? "right" : "left"
        x.textBaseline = "top"
        const ax = algn === "ctr" ? sx + sw / 2 : algn === "r" ? sx + sw - 6 : sx + 6
        const bullet = p.getElementsByTagName("a:buChar")[0] || (!isTitle && p.getElementsByTagName("a:pPr")[0]?.getAttribute("lvl"))
        const words = ((bullet ? "• " : "") + text).split(" ")
        let line = ""
        for (const w of words) {
          const t2 = line ? line + " " + w : w
          if (x.measureText(t2).width > sw - 12 && line) {
            x.fillText(line, ax, ty)
            ty += size * 1.2
            line = w
          } else line = t2
        }
        if (line) x.fillText(line, ax, ty)
        ty += size * (text ? 1.35 : 0.8)
      }
    }
    const png = await (await toBlob(c, "image/jpeg", o.q / 100)).arrayBuffer()
    const img = await out.embedJpg(png)
    out.addPage([SW, SH]).drawImage(img, { x: 0, y: 0, width: SW, height: SH })
  }
  return { out, count: slides.length }
}

/* ── spec map ────────────────────────────────────────────────────────────── */
const op = (run: (doc: PDFDocument, o: Vals, f: File) => Promise<PDFDocument | void>, opts: Opt[] = [], suffix = "edited", button = "Apply"): FileSpec => ({
  type: "file",
  accept: PDF,
  button,
  opts,
  run: async ([f], o) => {
    if (!f) return {}
    const doc = await loadPdf(f)
    const before = doc.getPageCount()
    const out = (await run(doc, o, f)) ?? doc
    const blob = await pdfBlob(out)
    return one(blob, `${stem(f.name)}-${suffix}.pdf`, { stats: [{ label: "Pages", value: before === out.getPageCount() ? before : `${before} → ${out.getPageCount()}` }] })
  },
})
const RANGE = (def = "", label = "Pages"): Opt => T("pages", label, def, { placeholder: "e.g. 1-3, 5, 8-  (odd, even and last work too)" })
const text = (run: (f: File, o: Vals) => Promise<string>, ext: string, opts: Opt[] = []): FileSpec => ({ type: "file", accept: PDF, live: true, opts, run: async ([f], o) => { if (!f) return {}; const t = await run(f, o); const mime = ext === "html" ? "text/html" : ext === "md" ? "text/markdown" : "text/plain"; return { text: t, textLang: ext === "md" ? "markdown" : ext, downloads: [{ blob: new Blob([t], { type: mime }), name: `${stem(f.name)}.${ext}` }], note: t.trim() ? undefined : "No text found. This is probably a scanned PDF (pictures of pages), which has no text layer." } } })

const specs: SpecMap = {
  ...Custom,
  "pdf-merge": { type: "file", accept: PDF, multi: true, ordered: true, button: "Merge PDFs", opts: [B("blank", "Add a blank page after odd-length files (for double-sided printing)", false)], run: async (files, o) => {
    if (files.length < 2) throw new Error("Add at least two PDFs")
    const out = await PDFDocument.create()
    for (const f of files) {
      const d = await loadPdf(f)
      ;(await out.copyPages(d, d.getPageIndices())).forEach((p) => out.addPage(p))
      if (o.blank && d.getPageCount() % 2) out.addPage(d.getPage(0).getSize() ? [d.getPage(0).getWidth(), d.getPage(0).getHeight()] : undefined)
    }
    return one(await pdfBlob(out), "merged.pdf", { stats: [{ label: "Pages", value: out.getPageCount() }, { label: "Files", value: files.length }] })
  } },
  "pdf-split": { type: "file", accept: PDF, button: "Split", opts: [S("mode", "Split", "each", [["each", "Every page into its own PDF"], ["every", "Every N pages"], ["ranges", "By ranges (separate with ;)"], ["half", "Into two halves"]]), N("n", "N (for every N pages)", 2, { min: 1 }), T("ranges", "Ranges", "1-3; 4-6; 7-", { placeholder: "1-3; 4-6; 7-" })], run: async ([f], o) => {
    const doc = await loadPdf(f)
    const n = doc.getPageCount()
    let groups: number[][] = []
    if (o.mode === "each") groups = [...Array(n).keys()].map((i) => [i])
    else if (o.mode === "every") for (let i = 0; i < n; i += Math.max(1, o.n)) groups.push([...Array(Math.min(o.n, n - i)).keys()].map((k) => i + k))
    else if (o.mode === "half") groups = [[...Array(Math.ceil(n / 2)).keys()], [...Array(Math.floor(n / 2)).keys()].map((k) => k + Math.ceil(n / 2))]
    else groups = String(o.ranges).split(";").map((r) => r.trim()).filter(Boolean).map((r) => parseRanges(r, n))
    const downloads = []
    for (const [gi, g] of groups.entries()) downloads.push({ blob: await pdfBlob(await pick(doc, g)), name: `${stem(f.name)}-${o.mode === "each" ? `page-${g[0] + 1}` : `part-${gi + 1}`}.pdf` })
    return { downloads, stats: [{ label: "Files", value: downloads.length }, { label: "Source pages", value: n }] }
  } },
  "pdf-extract": op(async (d, o) => pick(d, parseRanges(o.pages, d.getPageCount())), [RANGE("1-2", "Pages to keep")], "extract", "Extract pages"),
  "pdf-delete-pages": op(async (d, o) => { const del = new Set(parseRanges(o.pages, d.getPageCount())); if (del.size >= d.getPageCount()) throw new Error("That would delete every page"); return pick(d, d.getPageIndices().filter((i) => !del.has(i))) }, [RANGE("2", "Pages to delete")], "trimmed", "Delete pages"),
  "pdf-reorder": op(async (d, o) => pick(d, parseRanges(o.pages, d.getPageCount())), [RANGE("3, 1, 2, 4-", "New order")], "reordered", "Reorder"),
  "pdf-reverse": op(async (d) => pick(d, d.getPageIndices().reverse()), [], "reversed", "Reverse pages"),
  "pdf-duplicate": op(async (d, o) => { const sel = new Set(parseRanges(o.pages, d.getPageCount())); return pick(d, d.getPageIndices().flatMap((i) => (sel.has(i) ? Array(1 + Math.max(1, o.times)).fill(i) : [i]))) }, [RANGE("1", "Pages to duplicate"), N("times", "Extra copies", 1, { min: 1, max: 50 })], "duplicated", "Duplicate"),
  "pdf-extract-odd-even": op(async (d, o) => pick(d, d.getPageIndices().filter((i) => (o.which === "odd" ? i % 2 === 0 : i % 2 === 1))), [S("which", "Keep", "odd", [["odd", "Odd pages (1, 3, 5…)"], ["even", "Even pages (2, 4, 6…)"]])], "odd-even", "Extract"),
  "pdf-rotate": op(async (d, o) => { for (const i of parseRanges(o.pages, d.getPageCount())) { const p = d.getPage(i); p.setRotation(degrees((p.getRotation().angle + +o.deg) % 360)) } }, [S("deg", "Rotate", "90", [["90", "90° clockwise"], ["180", "180°"], ["270", "90° anticlockwise"]]), RANGE("", "Pages (blank = all)")], "rotated", "Rotate"),
  "pdf-interleave": { type: "file", accept: PDF, multi: true, ordered: true, button: "Interleave", opts: [B("rev", "Second file is in reverse order (scanned backs)", true)], note: "Scanned the fronts and backs of double-sided pages separately? Add the fronts PDF first and the backs PDF second.", run: async (files, o) => {
    if (files.length !== 2) throw new Error("Add exactly two PDFs: fronts, then backs")
    const [a, b] = [await loadPdf(files[0]), await loadPdf(files[1])]
    const out = await PDFDocument.create()
    const pa = await out.copyPages(a, a.getPageIndices())
    let pb = await out.copyPages(b, b.getPageIndices())
    if (o.rev) pb = pb.reverse()
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      if (pa[i]) out.addPage(pa[i])
      if (pb[i]) out.addPage(pb[i])
    }
    return one(await pdfBlob(out), "interleaved.pdf", { stats: [{ label: "Pages", value: out.getPageCount() }] })
  } },
  "pdf-n-up": op(async (d, o) => nUp(d, +o.per, PAPER[o.paper], o.land, o.gap, o.border), [S("per", "Pages per sheet", "2", ["2", "4", "6", "8", "9"]), S("paper", "Sheet size", "A4", Object.keys(PAPER)), B("land", "Landscape sheet", true), R("gap", "Spacing", 12, 0, 60), B("border", "Thin border around pages", true)], "n-up", "Combine"),
  "pdf-booklet": op(async (d, o) => booklet(d, PAPER[o.paper]), [S("paper", "Sheet size", "A4", Object.keys(PAPER))], "booklet", "Make booklet"),
  "pdf-crop": op(async (d, o) => { for (const i of parseRanges(o.pages, d.getPageCount())) { const p = d.getPage(i); const { width, height } = p.getSize(); const u = o.unit === "%" ? [width / 100, height / 100] : o.unit === "mm" ? [2.835, 2.835] : [1, 1]; const [l, r, t, b] = [o.l * u[0], o.r * u[0], o.t * u[1], o.b * u[1]]; if (l + r >= width || t + b >= height) throw new Error("Those margins remove the whole page"); p.setCropBox(l, b, width - l - r, height - t - b); p.setMediaBox(l, b, width - l - r, height - t - b) } }, [S("unit", "Units", "mm", ["mm", "pt", "%"]), N("t", "Top", 10), N("r", "Right", 10), N("b", "Bottom", 10), N("l", "Left", 10), RANGE("", "Pages (blank = all)")], "cropped", "Crop"),
  "pdf-resize": op(async (d, o) => { const out = await PDFDocument.create(); const [W0, H0] = PAPER[o.paper]; const emb = await out.embedPages(d.getPages()); for (const e of emb) { const land = o.orient === "auto" ? e.width > e.height : o.orient === "land"; const [W, H] = land ? [H0, W0] : [W0, H0]; const pg = out.addPage([W, H]); const s = Math.min(W / e.width, H / e.height) * (o.fit === "fit" ? 1 : 1); pg.drawPage(e, { x: (W - e.width * s) / 2, y: (H - e.height * s) / 2, xScale: s, yScale: s }) } return out }, [S("paper", "New size", "A4", Object.keys(PAPER)), S("orient", "Orientation", "auto", [["auto", "Match each page"], ["port", "Portrait"], ["land", "Landscape"]]), S("fit", "Scaling", "fit", [["fit", "Fit page (keep proportions)"]])], "resized", "Resize"),
  "pdf-margins": op(async (d, o) => { const out = await PDFDocument.create(); const m = o.m * (o.unit === "mm" ? 2.835 : 1); const emb = await out.embedPages(d.getPages()); for (const e of emb) { const pg = out.addPage(o.keep ? [e.width, e.height] : [e.width + m * 2, e.height + m * 2]); const s = o.keep ? Math.min((e.width - m * 2) / e.width, (e.height - m * 2) / e.height) : 1; pg.drawPage(e, { x: (pg.getWidth() - e.width * s) / 2, y: (pg.getHeight() - e.height * s) / 2, xScale: s, yScale: s }) } return out }, [N("m", "Margin", 15), S("unit", "Units", "mm", ["mm", "pt"]), B("keep", "Keep page size (shrink content)", true)], "margins", "Add margins"),
  "pdf-watermark": op(async (d, o) => { const font = await d.embedFont(o.bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica); const t = safe(o.text); for (const i of parseRanges(o.pages, d.getPageCount())) { const p = d.getPage(i); const { width, height } = p.getSize(); const size = (Math.min(width, height) * o.size) / 100; const w = font.widthOfTextAtSize(t, size); const a = o.angle * (Math.PI / 180); if (o.tile) { for (let y = -height; y < height * 2; y += size * 4) for (let x = -width; x < width * 2; x += w + size * 3) p.drawText(t, { x, y, size, font, color: hexRgb(o.color), opacity: o.op / 100, rotate: degrees(o.angle) }) } else p.drawText(t, { x: width / 2 - (w / 2) * Math.cos(a) + (size / 3) * Math.sin(a), y: height / 2 - (w / 2) * Math.sin(a) - (size / 3) * Math.cos(a), size, font, color: hexRgb(o.color), opacity: o.op / 100, rotate: degrees(o.angle) }) } }, [T("text", "Watermark text", "CONFIDENTIAL"), R("size", "Size (% of page)", 12, 2, 30), R("angle", "Angle", 45, -90, 90, { suffix: "°" }), R("op", "Opacity", 18, 3, 100, { suffix: "%" }), C("color", "Colour", "#dc2626"), B("bold", "Bold", true), B("tile", "Repeat across the page", false), RANGE("", "Pages (blank = all)")], "watermarked", "Add watermark"),
  "pdf-page-numbers": op(async (d, o, f) => { const font = await d.embedFont(StandardFonts.Helvetica); const idx = parseRanges(o.pages, d.getPageCount()); idx.forEach((i, k) => stamp(d.getPage(i), font, safe(fill(o.fmt, k + o.start - 1, idx.length + o.start - 1, f, "")), o.pos, o.size, o.margin)) }, [S("fmt", "Format", "{n}", [["{n}", "1"], ["Page {n}", "Page 1"], ["{n} / {total}", "1 / 10"], ["Page {n} of {total}", "Page 1 of 10"], ["- {n} -", "- 1 -"]]), POS, N("start", "Start at", 1), N("size", "Font size", 10), N("margin", "Margin (pt)", 28), RANGE("", "Pages to number (blank = all)")], "numbered", "Add numbers"),
  "pdf-header-footer": op(async (d, o, f) => { const font = await d.embedFont(StandardFonts.Helvetica); const n = d.getPageCount(); const date = new Date().toLocaleDateString(); d.getPages().forEach((p, i) => { if (o.skip && i === 0) return; ;(["tl", "tc", "tr", "bl", "bc", "br"] as Pos[]).forEach((k) => { const t = o[k] as string; if (t) stamp(p, font, safe(fill(t, i, n, f, date)), k, o.size, o.margin, rgb(0.3, 0.3, 0.3)) }) }) }, [T("tl", "Header left", "{file}"), T("tc", "Header centre", ""), T("tr", "Header right", "{date}"), T("bl", "Footer left", "Confidential"), T("bc", "Footer centre", ""), T("br", "Footer right", "Page {n} of {total}"), N("size", "Font size", 9), N("margin", "Margin (pt)", 24), B("skip", "Skip the first page", false)], "header-footer", "Apply"),
  "pdf-add-date": op(async (d, o) => { const font = await d.embedFont(StandardFonts.Helvetica); const dt = new Date(o.date + "T00:00:00"); const s = o.fmt === "iso" ? o.date : dt.toLocaleDateString(o.fmt === "us" ? "en-US" : "en-GB", { day: "numeric", month: o.fmt === "long" ? "long" : "short", year: "numeric" }); for (const i of parseRanges(o.pages, d.getPageCount())) stamp(d.getPage(i), font, safe(`${o.prefix}${s}`), o.pos, o.size, o.margin) }, [{ key: "date", label: "Date", type: "date", def: new Date().toISOString().slice(0, 10) }, S("fmt", "Format", "long", [["long", "8 December 2026"], ["short", "8 Dec 2026"], ["us", "Dec 8, 2026"], ["iso", "2026-12-08"]]), T("prefix", "Text before", "Date: "), { ...POS, def: "tr" } as Opt, N("size", "Font size", 10), N("margin", "Margin (pt)", 28), RANGE("1", "Pages")], "dated", "Add date"),
  "pdf-bates": { type: "file", accept: PDF, multi: true, ordered: true, button: "Apply Bates numbers", opts: [T("prefix", "Prefix", "ABC"), N("start", "Start number", 1), N("digits", "Digits", 6, { min: 1, max: 12 }), T("suffix", "Suffix", ""), { ...POS, def: "br" } as Opt, N("size", "Font size", 9)], note: "Numbers continue across files in the order shown, as in a document production.", run: async (files, o) => {
    let k = o.start
    const downloads = []
    const rows: (string | number)[][] = []
    for (const f of files) {
      const d = await loadPdf(f)
      const font = await d.embedFont(StandardFonts.HelveticaBold)
      const first = k
      d.getPages().forEach((p) => stamp(p, font, safe(`${o.prefix}${String(k++).padStart(o.digits, "0")}${o.suffix}`), o.pos, o.size, 24, rgb(0, 0, 0)))
      downloads.push({ blob: await pdfBlob(d), name: `${stem(f.name)}-bates.pdf` })
      rows.push([f.name, `${o.prefix}${String(first).padStart(o.digits, "0")}${o.suffix}`, `${o.prefix}${String(k - 1).padStart(o.digits, "0")}${o.suffix}`])
    }
    return { downloads, table: { head: ["File", "First", "Last"], rows } }
  } },
  "pdf-flatten": op(async (d, o, f) => { if (o.mode === "forms") { try { d.getForm().flatten() } catch {} return } const js = await openPdf(await f.arrayBuffer()); const out = await PDFDocument.create(); for (let i = 1; i <= js.numPages; i++) { const c = await renderPage(js, i, +o.dpi / 72); const img = await out.embedJpg(await (await toBlob(c, "image/jpeg", 0.9)).arrayBuffer()); const p = d.getPage(i - 1); const { width, height } = p.getSize(); out.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height }) } return out }, [S("mode", "Flatten", "forms", [["forms", "Form fields only (keeps text selectable)"], ["all", "Everything into images (annotations, layers)"]]), DPI], "flattened", "Flatten"),
  "pdf-remove-metadata": op(async (d) => { d.setTitle(""); d.setAuthor(""); d.setSubject(""); d.setKeywords([]); d.setCreator(""); d.setProducer(""); d.catalog.delete(PDFName.of("Metadata")); d.context.trailerInfo.Info = undefined; d.catalog.delete(PDFName.of("PieceInfo")) }, [], "clean", "Remove metadata"),
  "pdf-compress": { type: "file", accept: PDF, button: "Compress", opts: [S("mode", "Method", "light", [["light", "Lossless: rebuild and pack objects"], ["strong", "Strong: re-render pages as JPG (text no longer selectable)"]]), S("dpi", "Strong: resolution", "120", [["72", "72 DPI (smallest)"], ["100", "100 DPI"], ["120", "120 DPI"], ["150", "150 DPI"], ["200", "200 DPI"]]), R("q", "Strong: quality", 60, 20, 95, { suffix: "%" })], run: async ([f], o) => {
    let blob: Blob
    if (o.mode === "light") {
      const d = await loadPdf(f)
      blob = await pdfBlob(d, { objectStreams: true })
    } else {
      const js = await openPdf(await f.arrayBuffer())
      const out = await PDFDocument.create()
      for (let i = 1; i <= js.numPages; i++) {
        const pg = await js.getPage(i)
        const vp = pg.getViewport({ scale: 1 })
        const c = await renderPage(js, i, +o.dpi / 72)
        const img = await out.embedJpg(await (await toBlob(c, "image/jpeg", o.q / 100)).arrayBuffer())
        out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height })
      }
      blob = await pdfBlob(out)
    }
    const saved = 1 - blob.size / f.size
    return { downloads: [{ blob, name: `${stem(f.name)}-compressed.pdf` }], stats: [{ label: "Before", value: fmtBytes(f.size) }, { label: "After", value: fmtBytes(blob.size), big: true }, { label: "Saved", value: saved > 0 ? `${(saved * 100).toFixed(0)}%` : "Already compact" }], note: saved <= 0.02 && o.mode === "light" ? "This PDF was already well packed. Try the Strong method for scanned or image-heavy files." : undefined }
  } },
  "pdf-protect": op(async (d, o) => { if (!o.pass) throw new Error("Enter a password"); if (o.pass !== o.confirm) throw new Error("The passwords don't match"); d.encrypt({ userPassword: o.pass, ownerPassword: o.owner || o.pass + "-owner-" + Math.random().toString(36).slice(2), permissions: perms(o), algorithm: "AES-256" }) }, [T("pass", "Password to open", ""), T("confirm", "Repeat password", ""), T("owner", "Owner password (optional, to change permissions)", ""), ...PDF_PERMS], "protected", "Protect PDF"),
  "pdf-restrict": op(async (d, o) => { if (!o.owner) throw new Error("Enter an owner password"); d.encrypt({ userPassword: "", ownerPassword: o.owner, permissions: perms(o), algorithm: "AES-256" }) }, [T("owner", "Owner password (needed to lift restrictions)", ""), ...PDF_PERMS], "restricted", "Apply restrictions"),
  "pdf-unlock": { type: "file", accept: PDF, button: "Unlock", opts: [T("pass", "Password", "")], note: "You need the password. This removes it so the file opens without one.", run: async ([f], o) => {
    const d = await loadPdf(f, o.pass || undefined)
    return one(await pdfBlob(d), `${stem(f.name)}-unlocked.pdf`, { stats: [{ label: "Pages", value: d.getPageCount() }] })
  } },
  "pdf-change-password": { type: "file", accept: PDF, button: "Change password", opts: [T("old", "Current password", ""), T("pass", "New password", ""), T("confirm", "Repeat new password", ""), ...PDF_PERMS], run: async ([f], o) => {
    if (!o.pass || o.pass !== o.confirm) throw new Error(o.pass ? "The new passwords don't match" : "Enter a new password")
    const d = await loadPdf(f, o.old || undefined)
    d.encrypt({ userPassword: o.pass, ownerPassword: o.pass + "-owner-" + Math.random().toString(36).slice(2), permissions: perms(o), algorithm: "AES-256" })
    return one(await pdfBlob(d), `${stem(f.name)}-new-password.pdf`)
  } },
  "images-to-pdf": { type: "file", accept: "image/*", multi: true, ordered: true, button: "Create PDF", opts: [S("paper", "Page size", "fit", [["fit", "Same as each image"], ...Object.keys(PAPER).map((k) => [k, k] as [string, string])]), S("orient", "Orientation", "auto", [["auto", "Auto"], ["port", "Portrait"], ["land", "Landscape"]]), R("margin", "Margin (pt)", 0, 0, 72), R("q", "JPG quality", 85, 30, 100, { suffix: "%" })], run: async (files, o) => {
    const out = await PDFDocument.create()
    for (const f of files) {
      const c = await fileToCanvas(f)
      const isPng = f.type === "image/png"
      const bytes = await (await toBlob(c, isPng ? "image/png" : "image/jpeg", o.q / 100)).arrayBuffer()
      const img = isPng ? await out.embedPng(bytes) : await out.embedJpg(bytes)
      let [W, H] = o.paper === "fit" ? [img.width * 0.75 + o.margin * 2, img.height * 0.75 + o.margin * 2] : PAPER[o.paper]
      const land = o.orient === "auto" ? img.width > img.height : o.orient === "land"
      if (o.paper !== "fit" && land) [W, H] = [H, W]
      const s = Math.min((W - o.margin * 2) / img.width, (H - o.margin * 2) / img.height)
      out.addPage([W, H]).drawImage(img, { x: (W - img.width * s) / 2, y: (H - img.height * s) / 2, width: img.width * s, height: img.height * s })
    }
    return one(await pdfBlob(out), "images.pdf", { stats: [{ label: "Pages", value: out.getPageCount() }] })
  } },
  "pdf-to-images": { ...imgOut("image/jpeg"), opts: [S("fmt", "Format", "image/jpeg", [["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"]]), DPI, T("pages", "Pages (blank = all)", ""), R("q", "Quality", 85, 30, 100, { suffix: "%" })], run: async ([f]: File[], o: Vals) => { const d = await loadPdf(f); const imgs = await rasterPages(f, parseRanges(o.pages, d.getPageCount()), +o.dpi, o.fmt, o.q / 100); return { images: imgs, downloads: imgs.map((i) => ({ blob: i.blob, name: i.name })) } } },
  "pdf-to-jpg": imgOut("image/jpeg"),
  "pdf-to-png": imgOut("image/png"),
  "pdf-to-webp": imgOut("image/webp"),
  "pdf-screenshot": { type: "file", accept: PDF, live: true, opts: [N("page", "Page", 1, { min: 1 }), S("dpi", "Resolution", "200", [["100", "100 DPI"], ["200", "200 DPI"], ["300", "300 DPI"], ["600", "600 DPI (huge)"]]), B("transparent", "Transparent background", false)], run: async ([f], o) => { const js = await openPdf(await f.arrayBuffer()); if (o.page > js.numPages) throw new Error(`This PDF has ${js.numPages} pages`); const c = await renderPage(js, o.page, +o.dpi / 72, o.transparent ? "rgba(0,0,0,0)" : "#ffffff"); const blob = await toBlob(c, "image/png"); return { images: [{ url: URL.createObjectURL(blob), name: `${stem(f.name)}-page-${o.page}.png`, blob }], stats: [{ label: "Size", value: `${c.width} × ${c.height}` }] } } },
  "pdf-images": { type: "file", accept: PDF, live: true, run: async ([f]) => images(f) },
  "pdf-delete-blank": { type: "file", accept: PDF, button: "Find and remove blank pages", opts: [R("t", "Sensitivity", 99.5, 95, 100, { step: 0.1, suffix: "% white" })], run: async ([f], o) => {
    const js = await openPdf(await f.arrayBuffer())
    const blank: number[] = []
    for (let i = 1; i <= js.numPages; i++) {
      const c = await renderPage(js, i, 0.4)
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data
      let white = 0
      for (let k = 0; k < d.length; k += 4) if (d[k] > 235 && d[k + 1] > 235 && d[k + 2] > 235) white++
      if ((white / (d.length / 4)) * 100 >= o.t) blank.push(i - 1)
    }
    if (!blank.length) return { stats: [{ label: "Blank pages", value: 0, big: true }], note: "No blank pages found. Lower the sensitivity if a page has faint marks." }
    if (blank.length === js.numPages) throw new Error("Every page looks blank")
    const d = await loadPdf(f)
    const out = await pick(d, d.getPageIndices().filter((i) => !blank.includes(i)))
    return one(await pdfBlob(out), `${stem(f.name)}-no-blanks.pdf`, { stats: [{ label: "Removed", value: `${blank.length} (page ${blank.map((b) => b + 1).join(", ")})` }] })
  } },
  "pdf-to-text": text(async (f) => pdfText(await openPdf(await f.arrayBuffer())), "txt"),
  "pdf-to-markdown": text(toMarkdown, "md"),
  "pdf-to-html": text(toHtml, "html"),
  "pdf-to-excel": { type: "file", accept: PDF, button: "Convert", opts: [R("gap", "Column gap sensitivity", 1, 0.3, 4, { step: 0.1 }), B("split", "One sheet per page", false)], run: async ([f], o) => toExcel(f, o) },
  "pdf-inspector": { type: "file", accept: PDF, live: true, run: async ([f]) => inspect(f) },
  "pdf-size-analyzer": { type: "file", accept: PDF, live: true, run: async ([f]) => sizeAnalysis(f) },
  "pdf-structure": { type: "file", accept: PDF, live: true, run: async ([f]) => structure(f) },
  "pdf-color-space": { type: "file", accept: PDF, live: true, run: async ([f]) => colorSpaces(f) },
  "pdf-fonts": { type: "file", accept: PDF, live: true, run: async ([f]) => { const fl = fontList(await loadPdf(f)); return { stats: [{ label: "Fonts", value: fl.length }, { label: "Not embedded", value: fl.filter((x) => x[2] === "Not embedded").length }], table: { head: ["Font", "Type", "Embedding"], rows: fl }, note: fl.some((x) => x[2] === "Not embedded") ? "Fonts that aren't embedded may look different on other computers or at the printer." : undefined } } },
  "pdf-version": { type: "file", accept: PDF, multi: true, live: true, run: async (files) => ({ table: { head: ["File", "Header version", "Catalog version", "Size"], rows: await Promise.all(files.map(async (f) => { const buf = await f.arrayBuffer(); const h = new TextDecoder().decode(new Uint8Array(buf, 0, 16)).match(/%PDF-(\d\.\d)/)?.[1] ?? "?"; let cv = "–"; try { cv = String((await loadPdf(buf)).catalog.get(PDFName.of("Version")) ?? "–").replace("/", "") } catch {} return [f.name, h, cv, fmtBytes(f.size)] })) } }) },
  "pdf-page-counter": { type: "file", accept: PDF, multi: true, live: true, run: async (files) => { const rows = await Promise.all(files.map(async (f) => { try { return [f.name, (await openPdf(await f.arrayBuffer())).numPages] } catch (e) { return [f.name, (e as Error).message] } })); return { stats: [{ label: "Total pages", value: rows.reduce((a, r) => a + (typeof r[1] === "number" ? r[1] : 0), 0), big: true }, { label: "Files", value: files.length }], table: { head: ["File", "Pages"], rows } } } },
  "pdf-page-dimensions": { type: "file", accept: PDF, live: true, run: async ([f]) => { const d = await loadPdf(f); return { table: { head: ["Page", "Points", "Millimetres", "Inches", "Paper", "Rotation"], rows: d.getPages().map((p, i) => { const { width: w, height: h } = p.getSize(); return [i + 1, `${w.toFixed(1)} × ${h.toFixed(1)}`, `${(w / 2.835).toFixed(1)} × ${(h / 2.835).toFixed(1)}`, `${(w / 72).toFixed(2)} × ${(h / 72).toFixed(2)}`, paperName(w, h), `${p.getRotation().angle}°`] }) } } } },
  "pdf-word-counter": { type: "file", accept: PDF, live: true, run: async ([f]) => { const js = await openPdf(await f.arrayBuffer()); const rows: (string | number)[][] = []; let all = ""; for (let i = 1; i <= js.numPages; i++) { const t = (await pageLines(js, i)).map((l) => l.text).join("\n"); all += t + "\n"; rows.push([i, (t.match(/\S+/g) ?? []).length, t.replace(/\s/g, "").length]) } const words = (all.match(/\S+/g) ?? []).length; return { stats: [{ label: "Words", value: words.toLocaleString(), big: true }, { label: "Characters (no spaces)", value: all.replace(/\s/g, "").length.toLocaleString() }, { label: "Pages", value: js.numPages }, { label: "Reading time", value: `${Math.max(1, Math.round(words / 230))} min` }], table: { head: ["Page", "Words", "Characters"], rows }, note: words ? undefined : "No text found. Scanned PDFs have no text layer." } } },
  "pdf-attachments": { type: "file", accept: PDF, live: true, run: async ([f]) => { const js = await openPdf(await f.arrayBuffer()); const raw = (await js.getAttachments()) as any; const list: any[] = !raw ? [] : raw instanceof Map ? [...raw.values()] : Object.values(raw); const downloads = list.map((a) => ({ blob: new Blob([a.content as BlobPart]), name: a.filename ?? "attachment" })); return { downloads, table: { head: ["File", "Size", "Description"], rows: list.map((a) => [a.filename, fmtBytes(a.content?.length ?? 0), a.description ?? ""]) }, note: list.length ? undefined : "This PDF has no attached files." } } },
  "docx-to-pdf": { type: "file", accept: ".docx", live: true, note: "Converts text, headings, lists, tables and images. Complex layouts (columns, text boxes) are simplified.", run: async ([f]) => { const h = await docxHtml(f); return { html: h, downloads: [{ blob: new Blob([printable(stem(f.name), h)], { type: "text/html" }), name: `${stem(f.name)}.html` }], note: "Use “Print → Save as PDF” on the preview below, or download the HTML. Converted entirely in your browser." } } },
  "pptx-to-pdf": { type: "file", accept: ".pptx", button: "Convert to PDF", opts: [R("q", "Image quality", 88, 50, 100, { suffix: "%" })], note: "A best-effort conversion: text, shapes with solid fills and pictures. Themes, charts and SmartArt aren't drawn.", run: async ([f], o) => { const { out, count } = await pptxPdf(f, o); return one(await pdfBlob(out), `${stem(f.name)}.pdf`, { stats: [{ label: "Slides", value: count }] }) } },
}

export default specs
