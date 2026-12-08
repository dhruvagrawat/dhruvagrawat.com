"use client"

import { useEffect, useMemo, useState } from "react"
import { FolderOpen } from "lucide-react"
import { Btn, CopyBtn, Dropzone, Panel, Table, field, fmtBytes, kicker, save } from "@/components/kit/ui"
import { cn } from "@/lib/utils"
import type { FileSpec, Result, SpecMap } from "../types"
import { encryptBytes, decryptBytes } from "./security"
import { toHex } from "./dev"

/* ── signatures ──────────────────────────────────────────────────────────── */
const SIGS: [string, number[] | string, string, number?][] = [
  ["PNG image", [0x89, 0x50, 0x4e, 0x47], "image/png"], ["JPEG image", [0xff, 0xd8, 0xff], "image/jpeg"], ["GIF image", "GIF8", "image/gif"], ["WebP image", "WEBP", "image/webp", 8],
  ["BMP image", "BM", "image/bmp"], ["TIFF image", [0x49, 0x49, 0x2a, 0], "image/tiff"], ["TIFF image", [0x4d, 0x4d, 0, 0x2a], "image/tiff"], ["ICO icon", [0, 0, 1, 0], "image/x-icon"],
  ["AVIF image", "ftypavif", "image/avif", 4], ["HEIC image", "ftypheic", "image/heic", 4], ["HEIC image", "ftypmif1", "image/heic", 4], ["PDF document", "%PDF", "application/pdf"],
  ["ZIP archive (also DOCX, XLSX, PPTX, JAR, APK, EPUB)", [0x50, 0x4b, 0x03, 0x04], "application/zip"], ["Empty ZIP", [0x50, 0x4b, 0x05, 0x06], "application/zip"], ["RAR archive", "Rar!", "application/vnd.rar"], ["7-Zip archive", [0x37, 0x7a, 0xbc, 0xaf], "application/x-7z-compressed"],
  ["GZIP archive", [0x1f, 0x8b], "application/gzip"], ["BZIP2 archive", "BZh", "application/x-bzip2"], ["XZ archive", [0xfd, 0x37, 0x7a, 0x58, 0x5a], "application/x-xz"], ["TAR archive", "ustar", "application/x-tar", 257],
  ["MP3 audio", "ID3", "audio/mpeg"], ["MP3 audio", [0xff, 0xfb], "audio/mpeg"], ["FLAC audio", "fLaC", "audio/flac"], ["OGG media", "OggS", "audio/ogg"], ["WAV audio", "WAVE", "audio/wav", 8], ["AVI video", "AVI ", "video/x-msvideo", 8],
  ["MP4 / MOV video", "ftyp", "video/mp4", 4], ["WebM / MKV video", [0x1a, 0x45, 0xdf, 0xa3], "video/webm"], ["MIDI", "MThd", "audio/midi"], ["Windows executable", "MZ", "application/x-msdownload"], ["ELF executable (Linux)", [0x7f, 0x45, 0x4c, 0x46], "application/x-elf"],
  ["Mach-O executable (macOS)", [0xcf, 0xfa, 0xed, 0xfe], "application/x-mach-binary"], ["Java class", [0xca, 0xfe, 0xba, 0xbe], "application/java-vm"], ["WebAssembly", [0, 0x61, 0x73, 0x6d], "application/wasm"], ["SQLite database", "SQLite format 3", "application/vnd.sqlite3"],
  ["Old Office document (DOC/XLS/PPT)", [0xd0, 0xcf, 0x11, 0xe0], "application/x-ole-storage"], ["RTF document", "{\\rtf", "application/rtf"], ["PostScript", "%!PS", "application/postscript"], ["Photoshop", "8BPS", "image/vnd.adobe.photoshop"],
  ["WOFF font", "wOFF", "font/woff"], ["WOFF2 font", "wOF2", "font/woff2"], ["TrueType font", [0, 1, 0, 0], "font/ttf"], ["OpenType font", "OTTO", "font/otf"], ["DXF drawing", "  0\r\nSECTION", "image/vnd.dxf"], ["DXF drawing", "  0\nSECTION", "image/vnd.dxf"], ["DXF drawing", "0\nSECTION", "image/vnd.dxf"],
  ["Encrypted with this site", "DAK1", "application/octet-stream"], ["SVG image", "<svg", "image/svg+xml"], ["XML document", "<?xml", "application/xml"], ["HTML document", "<!DOCTYPE html", "text/html"], ["HTML document", "<html", "text/html"],
]
export function detect(b: Uint8Array) {
  for (const [name, sig, mime, off = 0] of SIGS) {
    const bytes = typeof sig === "string" ? [...sig].map((c) => c.charCodeAt(0)) : sig
    if (bytes.every((v, i) => b[off + i] === v)) return { name, mime }
  }
  const head = new TextDecoder().decode(b.subarray(0, 512)).trimStart()
  if (/^[{[]/.test(head)) return { name: "JSON (probably)", mime: "application/json" }
  const printable = [...b.subarray(0, 2048)].filter((x) => x === 9 || x === 10 || x === 13 || (x >= 32 && x < 127) || x >= 128).length
  if (b.length && printable / Math.min(2048, b.length) > 0.95) return { name: "Plain text", mime: "text/plain" }
  return { name: "Unknown binary", mime: "application/octet-stream" }
}
function entropy(b: Uint8Array) {
  const c = new Array(256).fill(0)
  for (const x of b) c[x]++
  let e = 0
  for (const n of c) if (n) e -= (n / b.length) * Math.log2(n / b.length)
  return e
}

/* ── hashing ─────────────────────────────────────────────────────────────── */
function crc32(b: Uint8Array) {
  let c
  const t: number[] = []
  for (let n = 0; n < 256; n++) {
    c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  let crc = 0xffffffff
  for (const x of b) crc = t[(crc ^ x) & 0xff] ^ (crc >>> 8)
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0")
}
function md5(bytes: Uint8Array) {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0)
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  const len = bytes.length
  const n = ((len + 8) >>> 6) + 1
  const w = new Uint32Array(n * 16)
  for (let i = 0; i < len; i++) w[i >> 2] |= bytes[i] << ((i % 4) * 8)
  w[len >> 2] |= 0x80 << ((len % 4) * 8)
  w[n * 16 - 2] = (len * 8) >>> 0
  w[n * 16 - 1] = Math.floor(len / 0x20000000)
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let blk = 0; blk < n * 16; blk += 16) {
    let [a, b, c, d] = [a0, b0, c0, d0]
    for (let i = 0; i < 64; i++) {
      let f: number
      let g: number
      if (i < 16) (f = (b & c) | (~b & d)), (g = i)
      else if (i < 32) (f = (d & b) | (~d & c)), (g = (5 * i + 1) % 16)
      else if (i < 48) (f = b ^ c ^ d), (g = (3 * i + 5) % 16)
      else (f = c ^ (b | ~d)), (g = (7 * i) % 16)
      const tmp = d
      d = c
      c = b
      const x = (a + f + K[i] + w[blk + g]) >>> 0
      const s = S[(i >> 4) * 4 + (i % 4)]
      b = (b + ((x << s) | (x >>> (32 - s)))) >>> 0
      a = tmp
    }
    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }
  return [a0, b0, c0, d0].map((x) => [0, 8, 16, 24].map((s) => ((x >>> s) & 255).toString(16).padStart(2, "0")).join("")).join("")
}
async function hashes(b: Uint8Array) {
  const h = async (alg: string) => toHex(new Uint8Array(await crypto.subtle.digest(alg, b as BufferSource)))
  return { MD5: b.length < 512 * 1024 * 1024 ? md5(b) : "(file too big)", "SHA-1": await h("SHA-1"), "SHA-256": await h("SHA-256"), "SHA-384": await h("SHA-384"), "SHA-512": await h("SHA-512"), CRC32: crc32(b) }
}

/* ── hex viewer ──────────────────────────────────────────────────────────── */
function HexViewer() {
  const [file, setFile] = useState<File | null>(null)
  const [buf, setBuf] = useState<Uint8Array | null>(null)
  const [page, setPage] = useState(0)
  const [find, setFind] = useState("")
  const PER = 16 * 64
  useEffect(() => {
    if (file) file.arrayBuffer().then((b) => (setBuf(new Uint8Array(b)), setPage(0)))
  }, [file])
  const hit = useMemo(() => {
    if (!buf || !find) return -1
    const needle = /^([0-9a-f]{2}\s*)+$/i.test(find.trim()) && find.trim().length > 1 ? find.trim().split(/\s+|(?<=^(?:..)+)(?=..)/).join("").match(/../g)!.map((x) => parseInt(x, 16)) : [...new TextEncoder().encode(find)]
    outer: for (let i = 0; i <= buf.length - needle.length; i++) {
      for (let k = 0; k < needle.length; k++) if (buf[i + k] !== needle[k]) continue outer
      return i
    }
    return -2
  }, [buf, find])
  useEffect(() => {
    if (hit >= 0) setPage(Math.floor(hit / PER))
  }, [hit, PER])
  if (!buf) return <Dropzone label="Choose any file to see its bytes" onFiles={(f) => setFile(f[0])} />
  const pages = Math.ceil(buf.length / PER)
  const rows = []
  for (let o = page * PER; o < Math.min(buf.length, (page + 1) * PER); o += 16) {
    const slice = buf.subarray(o, o + 16)
    rows.push(
      <div key={o} className="flex gap-4 whitespace-pre">
        <span className="text-muted-foreground">{o.toString(16).padStart(8, "0")}</span>
        <span>{[...slice].map((x, i) => <span key={i} className={cn(hit >= 0 && o + i >= hit && o + i < hit + Math.max(1, find.length / (/^[0-9a-f\s]+$/i.test(find) ? 2 : 1)) && "bg-amber-300 text-black")}>{x.toString(16).padStart(2, "0")}{i === 7 ? "  " : " "}</span>)}{"   ".repeat(16 - slice.length)}</span>
        <span className="text-muted-foreground">{[...slice].map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : "·")).join("")}</span>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{file?.name}</span>
        <span className="text-muted-foreground">{buf.length.toLocaleString()} bytes · {detect(buf).name}</span>
        <input className={cn(field, "w-56 py-1")} placeholder="Find text or hex (e.g. FF D8)" value={find} onChange={(e) => setFind(e.target.value)} />
        {hit === -2 && <span className="text-xs text-red-600">Not found</span>}
        {hit >= 0 && <span className="text-xs">at offset 0x{hit.toString(16)}</span>}
        <span className="ml-auto flex items-center gap-1">
          <Btn variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>←</Btn>
          <span className="text-xs">{page + 1} / {pages}</span>
          <Btn variant="ghost" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>→</Btn>
          <Btn variant="ghost" onClick={() => (setBuf(null), setFile(null))}>Close</Btn>
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card p-4 font-mono text-xs leading-5">{rows}</div>
    </div>
  )
}

/* ── folder-ish tools ────────────────────────────────────────────────────── */
type F = File & { webkitRelativePath: string }
function Picker({ onFiles, label }: { onFiles: (f: F[]) => void; label: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
      <Dropzone multi label={label} onFiles={(f) => onFiles(f as F[])} />
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-8 py-6 text-sm text-muted-foreground hover:bg-muted/40">
        <FolderOpen className="size-6" /> Pick a folder
        <input type="file" className="hidden" multiple {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} onChange={(e) => e.target.files && onFiles([...e.target.files] as F[])} />
      </label>
    </div>
  )
}
const pathOf = (f: F) => f.webkitRelativePath || f.name
const extOf = (n: string) => (n.includes(".") ? n.split(".").pop()!.toLowerCase() : "(none)")
function FolderInspector({ sizeMode }: { sizeMode?: boolean }) {
  const [files, setFiles] = useState<F[]>([])
  if (!files.length) return <Picker label="Drop files, or pick a folder to analyse" onFiles={setFiles} />
  const total = files.reduce((a, f) => a + f.size, 0)
  const byExt = new Map<string, [number, number]>()
  const byDir = new Map<string, number>()
  files.forEach((f) => {
    const e = extOf(f.name)
    const cur = byExt.get(e) ?? [0, 0]
    byExt.set(e, [cur[0] + 1, cur[1] + f.size])
    const parts = pathOf(f).split("/")
    const dir = parts.length > 2 ? parts.slice(0, 2).join("/") : parts.length > 1 ? parts[0] : "(top level)"
    byDir.set(dir, (byDir.get(dir) ?? 0) + f.size)
  })
  const biggest = [...files].sort((a, b) => b.size - a.size).slice(0, 25)
  const bar = (n: number) => <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${Math.max(1, (n / total) * 100)}%` }} /></div>
  const newest = [...files].sort((a, b) => b.lastModified - a.lastModified)[0]
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Btn variant="ghost" onClick={() => setFiles([])}>Choose again</Btn>
        <CopyBtn label="Copy file list" text={files.map((f) => `${pathOf(f)}\t${f.size}`).join("\n")} />
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Files", files.length.toLocaleString()], ["Total size", fmtBytes(total)], ["File types", byExt.size], ["Newest", newest ? new Date(newest.lastModified).toLocaleDateString() : "–"]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border bg-card p-4"><p className={kicker}>{l}</p><p className="mt-1 font-display text-3xl">{v}</p></div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="By type">
          <div className="space-y-2">{[...byExt].sort((a, b) => b[1][1] - a[1][1]).slice(0, 20).map(([e, [n, s]]) => <div key={e} className="text-sm"><div className="flex justify-between"><span className="font-mono">.{e}</span><span className="text-muted-foreground">{n} · {fmtBytes(s)}</span></div>{bar(s)}</div>)}</div>
        </Panel>
        <Panel title={sizeMode ? "Biggest files" : "By folder"}>
          {sizeMode ? <Table head={["File", "Size"]} rows={biggest.map((f) => [pathOf(f), fmtBytes(f.size)])} /> : <div className="space-y-2">{[...byDir].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([d, s]) => <div key={d} className="text-sm"><div className="flex justify-between gap-2"><span className="truncate font-mono">{d}</span><span className="shrink-0 text-muted-foreground">{fmtBytes(s)}</span></div>{bar(s)}</div>)}</div>}
        </Panel>
      </div>
      {!sizeMode && <Panel title="Biggest files"><Table head={["File", "Size", "Modified"]} rows={biggest.map((f) => [pathOf(f), fmtBytes(f.size), new Date(f.lastModified).toLocaleDateString()])} /></Panel>}
    </div>
  )
}
function Duplicates() {
  const [files, setFiles] = useState<F[]>([])
  const [groups, setGroups] = useState<F[][] | null>(null)
  const [progress, setProgress] = useState("")
  useEffect(() => {
    if (!files.length) return
    let live = true
    ;(async () => {
      setGroups(null)
      const bySize = new Map<number, F[]>()
      files.forEach((f) => bySize.set(f.size, [...(bySize.get(f.size) ?? []), f]))
      const cands = [...bySize.values()].filter((g) => g.length > 1 && g[0].size > 0)
      const byHash = new Map<string, F[]>()
      let done = 0
      const total = cands.reduce((a, g) => a + g.length, 0)
      for (const g of cands)
        for (const f of g) {
          const h = toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer())))
          byHash.set(h, [...(byHash.get(h) ?? []), f])
          if (live) setProgress(`Checking ${++done} of ${total}…`)
        }
      if (live) {
        setGroups([...byHash.values()].filter((g) => g.length > 1).sort((a, b) => b[0].size * b.length - a[0].size * a.length))
        setProgress("")
      }
    })()
    return () => {
      live = false
    }
  }, [files])
  if (!files.length) return <Picker label="Drop files, or pick a folder to scan for duplicates" onFiles={setFiles} />
  const wasted = groups?.reduce((a, g) => a + g[0].size * (g.length - 1), 0) ?? 0
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3"><Btn variant="ghost" onClick={() => (setFiles([]), setGroups(null))}>Scan again</Btn><span className="text-sm text-muted-foreground">{progress || `${files.length} files scanned`}</span></div>
      {groups && (groups.length ? (
        <>
          <p className="text-sm"><b>{groups.length}</b> sets of identical files · <b>{fmtBytes(wasted)}</b> could be freed by keeping one copy of each.</p>
          {groups.map((g, i) => (
            <Panel key={i} title={`${g.length} copies · ${fmtBytes(g[0].size)} each`}>
              <ul className="space-y-1 font-mono text-xs">{g.map((f) => <li key={pathOf(f)}>{pathOf(f)}</li>)}</ul>
            </Panel>
          ))}
        </>
      ) : <p className="text-sm">No duplicates found. Files are compared by their actual content, not just names. 👍</p>)}
      <p className="text-xs text-muted-foreground">Browsers can&apos;t delete files on your disk, so remove the extra copies yourself using the list above.</p>
    </div>
  )
}
function BatchRename() {
  const [files, setFiles] = useState<F[]>([])
  const [pattern, setPattern] = useState("{name}")
  const [find, setFind] = useState("")
  const [rep, setRep] = useState("")
  const [regex, setRegex] = useState(false)
  const [kase, setKase] = useState("keep")
  const [start, setStart] = useState(1)
  const [pad, setPad] = useState(2)
  const [spaces, setSpaces] = useState("keep")
  const [busy, setBusy] = useState(false)
  const names = files.map((f, i) => {
    const dot = f.name.lastIndexOf(".")
    let base = dot > 0 ? f.name.slice(0, dot) : f.name
    const ext = dot > 0 ? f.name.slice(dot + 1) : ""
    if (find) {
      try {
        base = regex ? base.replace(new RegExp(find, "g"), rep) : base.split(find).join(rep)
      } catch {}
    }
    const d = new Date(f.lastModified)
    let out = pattern.replace(/\{name\}/g, base).replace(/\{n\}/g, String(start + i).padStart(pad, "0")).replace(/\{date\}/g, d.toISOString().slice(0, 10)).replace(/\{ext\}/g, ext).replace(/\{folder\}/g, pathOf(f).split("/").slice(-2, -1)[0] ?? "")
    if (kase === "lower") out = out.toLowerCase()
    if (kase === "upper") out = out.toUpperCase()
    if (kase === "title") out = out.replace(/\b\w/g, (c) => c.toUpperCase())
    if (spaces === "dash") out = out.replace(/\s+/g, "-")
    if (spaces === "underscore") out = out.replace(/\s+/g, "_")
    if (spaces === "remove") out = out.replace(/\s+/g, "")
    return out + (ext && !pattern.includes("{ext}") ? `.${kase === "lower" ? ext.toLowerCase() : ext}` : "")
  })
  const clashes = names.length - new Set(names.map((n) => n.toLowerCase())).size
  async function download() {
    setBusy(true)
    const JSZip = (await import("jszip")).default
    const z = new JSZip()
    files.forEach((f, i) => z.file(names[i], f))
    save(await z.generateAsync({ type: "blob" }), "renamed-files.zip")
    setBusy(false)
  }
  if (!files.length) return <Picker label="Drop the files you want to rename" onFiles={setFiles} />
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <Panel title="Rules">
        <div className="space-y-3">
          <label className="block"><span className={kicker}>Pattern</span><input className={cn(field, "mt-1 font-mono")} value={pattern} onChange={(e) => setPattern(e.target.value)} /></label>
          <div className="flex flex-wrap gap-1">{["{name}", "{n}", "{date}", "{folder}", "{ext}"].map((t) => <button key={t} type="button" onClick={() => setPattern(pattern + t)} className="rounded-md border px-2 py-0.5 font-mono text-xs hover:bg-muted">{t}</button>)}</div>
          <div className="grid grid-cols-2 gap-2">
            <label><span className={kicker}>Find</span><input className={cn(field, "mt-1")} value={find} onChange={(e) => setFind(e.target.value)} /></label>
            <label><span className={kicker}>Replace with</span><input className={cn(field, "mt-1")} value={rep} onChange={(e) => setRep(e.target.value)} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={regex} onChange={(e) => setRegex(e.target.checked)} /> Find is a regular expression</label>
          <div className="grid grid-cols-2 gap-2">
            <label><span className={kicker}>Numbers start at</span><input type="number" className={cn(field, "mt-1")} value={start} onChange={(e) => setStart(+e.target.value)} /></label>
            <label><span className={kicker}>Digits</span><input type="number" min={1} max={8} className={cn(field, "mt-1")} value={pad} onChange={(e) => setPad(+e.target.value)} /></label>
            <label><span className={kicker}>Case</span><select className={cn(field, "mt-1")} value={kase} onChange={(e) => setKase(e.target.value)}><option value="keep">Keep</option><option value="lower">lowercase</option><option value="upper">UPPERCASE</option><option value="title">Title Case</option></select></label>
            <label><span className={kicker}>Spaces</span><select className={cn(field, "mt-1")} value={spaces} onChange={(e) => setSpaces(e.target.value)}><option value="keep">Keep</option><option value="dash">→ dashes</option><option value="underscore">→ underscores</option><option value="remove">Remove</option></select></label>
          </div>
          <Btn className="w-full" disabled={busy || clashes > 0} onClick={download}>{busy ? "Zipping…" : `Download ${files.length} renamed files (ZIP)`}</Btn>
          {clashes > 0 && <p className="text-sm text-red-600">{clashes} name{clashes > 1 ? "s" : ""} would clash. Add {"{n}"} to the pattern.</p>}
          <Btn variant="ghost" className="w-full" onClick={() => setFiles([])}>Choose other files</Btn>
        </div>
      </Panel>
      <Panel title="Preview"><Table head={["Before", "After"]} rows={files.map((f, i) => [f.name, names[i]])} /></Panel>
    </div>
  )
}

/* ── DXF ─────────────────────────────────────────────────────────────────── */
type Ent = { type: string; layer: string; color: number; d: Record<string, number[] | string[]> }
export function parseDxf(text: string) {
  const lines = text.split(/\r?\n/)
  const ents: Ent[] = []
  let inEnt = false
  let cur: Ent | null = null
  let poly: Ent | null = null
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = +lines[i].trim()
    const val = lines[i + 1].trim()
    if (code === 2 && val === "ENTITIES") inEnt = true
    if (!inEnt) continue
    if (code === 0) {
      if (val === "ENDSEC") break
      if (cur && cur.type === "VERTEX" && poly) {
        ;(poly.d[10] as number[]).push(...((cur.d[10] as number[]) ?? []))
        ;(poly.d[20] as number[]).push(...((cur.d[20] as number[]) ?? []))
      } else if (cur && cur.type !== "SEQEND") ents.push(cur)
      if (val === "SEQEND") poly = null
      cur = { type: val, layer: "0", color: 256, d: {} }
      if (val === "POLYLINE") {
        poly = cur
        cur.d[10] = []
        cur.d[20] = []
      }
      continue
    }
    if (!cur) continue
    if (code === 8) cur.layer = val
    else if (code === 62) cur.color = +val
    else if (code === 1 || code === 3) (cur.d[code] = [...((cur.d[code] as string[]) ?? []), val])
    else if (cur.type === "POLYLINE" && (code === 10 || code === 20)) continue
    else {
      const arr = (cur.d[code] as number[]) ?? []
      arr.push(+val)
      cur.d[code] = arr
    }
  }
  if (cur && cur.type !== "SEQEND" && cur.type !== "VERTEX") ents.push(cur)
  return ents
}
const ACI = ["#000000", "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff", "#ffffff", "#808080", "#c0c0c0"]
export function dxfPaths(ents: Ent[]) {
  const out: { d: string; color: number; layer: string; text?: [number, number, number, string] }[] = []
  const g = (e: Ent, c: number, k = 0) => ((e.d[c] as number[]) ?? [])[k] ?? 0
  const pts: [number, number][] = []
  const arcPath = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    if (a1 < a0) a1 += 360
    const s: string[] = []
    for (let a = a0; a <= a1 + 0.001; a += Math.max(1, (a1 - a0) / 64)) {
      const t = (a * Math.PI) / 180
      const p: [number, number] = [cx + r * Math.cos(t), cy + r * Math.sin(t)]
      pts.push(p)
      s.push(`${s.length ? "L" : "M"}${p[0]},${p[1]}`)
    }
    return s.join(" ")
  }
  for (const e of ents) {
    let d = ""
    if (e.type === "LINE") {
      pts.push([g(e, 10), g(e, 20)], [g(e, 11), g(e, 21)])
      d = `M${g(e, 10)},${g(e, 20)} L${g(e, 11)},${g(e, 21)}`
    } else if (e.type === "CIRCLE") d = arcPath(g(e, 10), g(e, 20), g(e, 40), 0, 360)
    else if (e.type === "ARC") d = arcPath(g(e, 10), g(e, 20), g(e, 40), g(e, 50), g(e, 51))
    else if (e.type === "LWPOLYLINE" || e.type === "POLYLINE" || e.type === "SPLINE") {
      const xs = (e.d[10] as number[]) ?? []
      const ys = (e.d[20] as number[]) ?? []
      xs.forEach((x, k) => pts.push([x, ys[k]]))
      d = xs.map((x, k) => `${k ? "L" : "M"}${x},${ys[k]}`).join(" ") + ((g(e, 70) & 1) === 1 && e.type !== "SPLINE" ? " Z" : "")
    } else if (e.type === "ELLIPSE") {
      const [cx, cy, mx, my, ratio] = [g(e, 10), g(e, 20), g(e, 11), g(e, 21), g(e, 40) || 1]
      const a = Math.hypot(mx, my)
      const rot = Math.atan2(my, mx)
      const [t0, t1] = [g(e, 41) || 0, (e.d[42] as number[]) ? g(e, 42) : Math.PI * 2]
      const s: string[] = []
      for (let t = t0; t <= t1 + 1e-6; t += (t1 - t0) / 72) {
        const x = cx + a * Math.cos(t) * Math.cos(rot) - a * ratio * Math.sin(t) * Math.sin(rot)
        const y = cy + a * Math.cos(t) * Math.sin(rot) + a * ratio * Math.sin(t) * Math.cos(rot)
        pts.push([x, y])
        s.push(`${s.length ? "L" : "M"}${x},${y}`)
      }
      d = s.join(" ")
    } else if (e.type === "POINT") {
      pts.push([g(e, 10), g(e, 20)])
      d = `M${g(e, 10) - 0.5},${g(e, 20)} L${g(e, 10) + 0.5},${g(e, 20)}`
    } else if (e.type === "TEXT" || e.type === "MTEXT") {
      pts.push([g(e, 10), g(e, 20)])
      out.push({ d: "", color: e.color, layer: e.layer, text: [g(e, 10), g(e, 20), g(e, 40) || 2.5, ((e.d[3] as string[]) ?? []).join("") + ((e.d[1] as string[]) ?? []).join("").replace(/\\P/g, " ").replace(/\\[A-Za-z][^;]*;|[{}]/g, "")] })
      continue
    }
    if (d) out.push({ d, color: e.color, layer: e.layer })
  }
  const xs = pts.map((p) => p[0]).filter(Number.isFinite)
  const ys = pts.map((p) => p[1]).filter(Number.isFinite)
  const box = xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 100, 100]
  return { paths: out, box }
}
function DxfViewer() {
  const [file, setFile] = useState<File | null>(null)
  const [data, setData] = useState<ReturnType<typeof dxfPaths> & { ents: Ent[] } | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [dark, setDark] = useState(true)
  const [err, setErr] = useState("")
  useEffect(() => {
    if (!file) return
    file.text().then((t) => {
      if (!/SECTION/.test(t.slice(0, 2000))) return setErr("That doesn't look like an ASCII DXF file. Binary DXF and DWG aren't supported.")
      const ents = parseDxf(t)
      setErr(ents.length ? "" : "No drawable entities found.")
      setData({ ...dxfPaths(ents), ents })
    })
  }, [file])
  if (!file) return <Dropzone accept=".dxf" label="Choose a .dxf drawing" onFiles={(f) => setFile(f[0])} />
  const layers = data ? [...new Set(data.paths.map((p) => p.layer))] : []
  const [x0, y0, x1, y1] = data?.box ?? [0, 0, 1, 1]
  const w = x1 - x0 || 1
  const h = y1 - y0 || 1
  const pad = Math.max(w, h) * 0.03
  const sw = Math.max(w, h) / 900
  const col = (c: number) => (c === 7 || c === 256 || c === 0 ? (dark ? "#e5e5e5" : "#111") : ACI[c] ?? (dark ? "#e5e5e5" : "#111"))
  const svg = data && `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - pad} ${-(y1 + pad)} ${w + pad * 2} ${h + pad * 2}"><g transform="scale(1,-1)" fill="none" stroke-width="${sw}">${data.paths.filter((p) => !hidden.has(p.layer)).map((p) => (p.text ? `<text x="${p.text[0]}" y="${-p.text[1]}" font-size="${p.text[2]}" fill="${col(p.color)}" transform="scale(1,-1)" font-family="sans-serif">${p.text[3].replace(/[&<>]/g, "")}</text>` : `<path d="${p.d}" stroke="${col(p.color)}"/>`)).join("")}</g></svg>`
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{file.name}</span>
        {data && <span className="text-muted-foreground">{data.ents.length} entities · {w.toFixed(1)} × {h.toFixed(1)} units</span>}
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Dark background</label>
        {svg && <Btn variant="ghost" className="ml-auto" onClick={() => save(new Blob([svg], { type: "image/svg+xml" }), file.name.replace(/\.dxf$/i, ".svg"))}>Download SVG</Btn>}
        <Btn variant="ghost" onClick={() => (setFile(null), setData(null))}>Close</Btn>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {layers.length > 1 && <div className="flex flex-wrap gap-1.5">{layers.map((l) => <button key={l} type="button" onClick={() => { const n = new Set(hidden); n.has(l) ? n.delete(l) : n.add(l); setHidden(n) }} className={cn("rounded-full border px-2.5 py-0.5 text-xs", hidden.has(l) ? "opacity-40" : "bg-muted")}>{l}</button>)}</div>}
      {svg && <div className={cn("overflow-hidden rounded-xl border p-2", dark ? "bg-zinc-950" : "bg-white")} dangerouslySetInnerHTML={{ __html: svg.replace("<svg ", '<svg style="width:100%;height:70vh" ') }} />}
    </div>
  )
}
async function dxfToPdf(files: File[], o: Record<string, any>): Promise<Result> {
  const { PDFDocument, rgb } = await import("@cantoo/pdf-lib")
  const ents = parseDxf(await files[0].text())
  if (!ents.length) throw new Error("No drawable entities found in that DXF")
  const { paths, box } = dxfPaths(ents)
  const [x0, y0, x1, y1] = box
  const PAPER: Record<string, [number, number]> = { A4: [841.89, 595.28], A3: [1190.55, 841.89], Letter: [792, 612] }
  let [W, H] = PAPER[o.paper]
  if (o.orient === "port") [W, H] = [H, W]
  const m = 28
  const s = Math.min((W - m * 2) / (x1 - x0 || 1), (H - m * 2) / (y1 - y0 || 1))
  const doc = await PDFDocument.create()
  const page = doc.addPage([W, H])
  const font = await doc.embedFont("Helvetica")
  const ox = (W - (x1 - x0) * s) / 2
  const oy = (H - (y1 - y0) * s) / 2
  for (const p of paths) {
    const c = o.mono ? rgb(0, 0, 0) : (() => { const hx = p.color === 7 || p.color === 256 ? "#000000" : ACI[p.color] ?? "#000000"; return rgb(parseInt(hx.slice(1, 3), 16) / 255, parseInt(hx.slice(3, 5), 16) / 255, parseInt(hx.slice(5, 7), 16) / 255) })()
    if (p.text) {
      page.drawText(p.text[3].replace(/[^\x20-\x7e]/g, ""), { x: ox + (p.text[0] - x0) * s, y: oy + (p.text[1] - y0) * s, size: Math.max(4, p.text[2] * s), font, color: c })
      continue
    }
    const segs = p.d.match(/[MLZ][^MLZ]*/g) ?? []
    let prev: [number, number] | null = null
    let first: [number, number] | null = null
    for (const sg of segs) {
      if (sg[0] === "Z") {
        if (prev && first) page.drawLine({ start: { x: prev[0], y: prev[1] }, end: { x: first[0], y: first[1] }, thickness: o.weight, color: c })
        continue
      }
      const [x, y] = sg.slice(1).split(",").map(Number)
      const pt: [number, number] = [ox + (x - x0) * s, oy + (y - y0) * s]
      if (sg[0] === "L" && prev) page.drawLine({ start: { x: prev[0], y: prev[1] }, end: { x: pt[0], y: pt[1] }, thickness: o.weight, color: c })
      if (sg[0] === "M") first = pt
      prev = pt
    }
  }
  const blob = new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" })
  return { downloads: [{ blob, name: files[0].name.replace(/\.dxf$/i, ".pdf") }], stats: [{ label: "Entities", value: ents.length }, { label: "Scale", value: `1 unit = ${(s / 2.835).toFixed(3)} mm` }] }
}

/* ── specs ───────────────────────────────────────────────────────────────── */
const specs: SpecMap = {
  "hex-viewer": { type: "custom", C: HexViewer },
  "folder-inspector": { type: "custom", C: () => <FolderInspector /> },
  "file-size-analyzer": { type: "custom", C: () => <FolderInspector sizeMode /> },
  "duplicate-files": { type: "custom", C: Duplicates },
  "batch-rename": { type: "custom", C: BatchRename },
  "dxf-viewer": { type: "custom", C: DxfViewer },
  "dxf-to-pdf": { type: "file", accept: ".dxf", button: "Convert to PDF", opts: [{ key: "paper", label: "Paper", type: "select", def: "A4", choices: ["A4", "A3", "Letter"] }, { key: "orient", label: "Orientation", type: "select", def: "land", choices: [["land", "Landscape"], ["port", "Portrait"]] }, { key: "weight", label: "Line weight (pt)", type: "range", def: 0.5, min: 0.1, max: 3, step: 0.1 }, { key: "mono", label: "Black lines only", type: "bool", def: true }], run: dxfToPdf },
  "file-hash": { type: "file", multi: true, live: true, run: async (files) => {
    const rows: (string | number)[][] = []
    for (const f of files) {
      const h = await hashes(new Uint8Array(await f.arrayBuffer()))
      Object.entries(h).forEach(([k, v], i) => rows.push([i ? "" : f.name, k, v]))
    }
    return { table: { head: ["File", "Algorithm", "Hash"], rows }, note: "Compare these with the checksum a download page publishes to make sure your file is genuine and complete." }
  } },
  "file-inspector": { type: "file", live: true, run: async ([f]) => {
    const b = new Uint8Array(await f.arrayBuffer())
    const t = detect(b)
    const e = entropy(b.subarray(0, 1 << 20))
    const ext = extOf(f.name)
    return { stats: [{ label: "Detected type", value: t.name, big: true }, { label: "Size", value: `${fmtBytes(f.size)} (${f.size.toLocaleString()} bytes)` }, { label: "Browser says", value: f.type || "unknown" }, { label: "Extension", value: `.${ext}` }, { label: "Modified", value: new Date(f.lastModified).toLocaleString() }, { label: "Entropy", value: `${e.toFixed(2)} bits/byte`, hint: e > 7.5 ? "Looks compressed or encrypted" : e < 5 ? "Low: text or simple data" : "Mixed content" }], text: `First 64 bytes:\n${toHex(b.subarray(0, 64), " ")}\n\nSHA-256: ${toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource)))}`, note: t.mime !== "application/octet-stream" && f.type && t.mime.split("/")[0] !== f.type.split("/")[0] && !t.name.startsWith("ZIP") ? `⚠ The extension says ${f.type}, but the contents look like ${t.name}.` : undefined }
  } },
  "file-type-detector": { type: "file", multi: true, live: true, run: async (files) => ({ table: { head: ["File", "Real type", "MIME", "Extension matches?"], rows: await Promise.all(files.map(async (f) => { const t = detect(new Uint8Array(await f.slice(0, 4096).arrayBuffer())); const ext = extOf(f.name); const ok = t.mime === "application/octet-stream" || t.name.toLowerCase().includes(ext) || t.mime.includes(ext === "jpg" ? "jpeg" : ext) || (t.name.startsWith("ZIP") && ["docx", "xlsx", "pptx", "zip", "jar", "apk", "epub", "odt"].includes(ext)) || (t.name === "Plain text" && ["txt", "md", "csv", "json", "js", "ts", "css", "html", "xml", "yml", "yaml", "log"].includes(ext)); return [f.name, t.name, t.mime, ok ? "✓" : "✕ mismatch"] })) }, note: "Detection reads the file's magic bytes, so a renamed file can't fool it." }) },
  "file-compare": { type: "file", multi: true, live: true, note: "Drop exactly two files.", run: async (files) => {
    if (files.length !== 2) return { note: "Drop exactly two files to compare." }
    const [a, b] = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())))
    const [ha, hb] = await Promise.all([a, b].map(async (x) => toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", x as BufferSource)))))
    let first = -1
    let diff = 0
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { if (first < 0) first = i; diff++ }
    return { stats: [{ label: "Identical?", value: ha === hb ? "Yes, byte for byte" : "No", big: true }, { label: "Sizes", value: `${fmtBytes(a.length)} vs ${fmtBytes(b.length)}` }, ...(first >= 0 ? [{ label: "First difference", value: `byte ${first.toLocaleString()} (0x${first.toString(16)})` }, { label: "Bytes that differ", value: diff.toLocaleString() }] : [])], table: { head: ["File", "SHA-256"], rows: [[files[0].name, ha], [files[1].name, hb]] }, text: first >= 0 ? `Around the first difference:\nA: ${toHex(a.subarray(Math.max(0, first - 8), first + 24), " ")}\nB: ${toHex(b.subarray(Math.max(0, first - 8), first + 24), " ")}` : undefined }
  } },
  "encrypt-file": { type: "file", multi: true, button: "Encrypt", opts: [{ key: "pass", label: "Password", type: "text", def: "" }, { key: "confirm", label: "Repeat password", type: "text", def: "" }], note: "AES-256-GCM with a key stretched from your password. Decrypt with the Decrypt File tool. Lose the password and the file is gone for good.", run: async (files, o) => {
    if (!o.pass) throw new Error("Enter a password")
    if (o.pass !== o.confirm) throw new Error("The passwords don't match")
    const downloads = []
    for (const f of files) {
      const name = new TextEncoder().encode(f.name)
      const plain = new Uint8Array(2 + name.length + f.size)
      plain[0] = name.length >> 8
      plain[1] = name.length & 255
      plain.set(name, 2)
      plain.set(new Uint8Array(await f.arrayBuffer()), 2 + name.length)
      downloads.push({ blob: new Blob([(await encryptBytes(plain, o.pass)) as BlobPart]), name: `${f.name}.locked` })
    }
    return { downloads }
  } },
  "decrypt-file": { type: "file", multi: true, button: "Decrypt", opts: [{ key: "pass", label: "Password", type: "text", def: "" }], run: async (files, o) => {
    if (!o.pass) throw new Error("Enter the password")
    const downloads = []
    for (const f of files) {
      const p = await decryptBytes(new Uint8Array(await f.arrayBuffer()), o.pass)
      const n = (p[0] << 8) | p[1]
      downloads.push({ blob: new Blob([p.subarray(2 + n) as BlobPart]), name: new TextDecoder().decode(p.subarray(2, 2 + n)) || f.name.replace(/\.locked$/, "") })
    }
    return { downloads }
  } },
  "zip-create": { type: "file", multi: true, ordered: true, button: "Create ZIP", opts: [{ key: "name", label: "ZIP name", type: "text", def: "archive" }, { key: "level", label: "Compression", type: "select", def: "6", choices: [["0", "None (store)"], ["1", "Fastest"], ["6", "Normal"], ["9", "Maximum"]] }], run: async (files, o) => {
    const JSZip = (await import("jszip")).default
    const z = new JSZip()
    files.forEach((f) => z.file((f as F).webkitRelativePath || f.name, f, { date: new Date(f.lastModified) }))
    const blob = await z.generateAsync({ type: "blob", compression: o.level === "0" ? "STORE" : "DEFLATE", compressionOptions: { level: +o.level } })
    const before = files.reduce((a, f) => a + f.size, 0)
    return { downloads: [{ blob, name: `${o.name || "archive"}.zip` }], stats: [{ label: "Files", value: files.length }, { label: "Before", value: fmtBytes(before) }, { label: "ZIP", value: fmtBytes(blob.size), big: true }, { label: "Saved", value: `${Math.max(0, Math.round((1 - blob.size / before) * 100))}%` }] }
  } },
  "zip-browser": { type: "custom", C: () => <ZipBrowser /> },
  "zip-tool": { type: "custom", C: () => <ZipBrowser extract /> },
}
function ZipBrowser({ extract }: { extract?: boolean }) {
  const [file, setFile] = useState<File | null>(null)
  const [entries, setEntries] = useState<{ name: string; size: number; csize: number; date: Date; dir: boolean; obj: any }[]>([])
  const [preview, setPreview] = useState<{ name: string; text?: string; url?: string } | null>(null)
  const [err, setErr] = useState("")
  const [q, setQ] = useState("")
  useEffect(() => {
    if (!file) return
    ;(async () => {
      try {
        const JSZip = (await import("jszip")).default
        const z = await JSZip.loadAsync(await file.arrayBuffer())
        setEntries(Object.values(z.files).map((e: any) => ({ name: e.name, size: e._data?.uncompressedSize ?? 0, csize: e._data?.compressedSize ?? 0, date: e.date, dir: e.dir, obj: e })))
        setErr("")
      } catch {
        setErr("Couldn't open that ZIP. It may be damaged, encrypted, or a different archive type (RAR and 7z aren't supported).")
      }
    })()
  }, [file])
  async function open(e: (typeof entries)[number]) {
    const blob: Blob = await e.obj.async("blob")
    if (/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(e.name)) return setPreview({ name: e.name, url: URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: e.name.endsWith(".svg") ? "image/svg+xml" : "image/*" })) })
    const head = new Uint8Array(await blob.slice(0, 4096).arrayBuffer())
    if (detect(head).name === "Plain text" || /\.(txt|md|json|js|ts|css|html|xml|csv|yml|yaml|py|go|rs|java|sh)$/i.test(e.name)) return setPreview({ name: e.name, text: (await blob.slice(0, 200000).text()) })
    save(blob, e.name.split("/").pop()!)
  }
  async function all() {
    for (const e of entries.filter((x) => !x.dir)) save(await e.obj.async("blob"), e.name.split("/").pop()!)
  }
  if (!file) return <Dropzone accept=".zip,application/zip,.docx,.xlsx,.pptx,.epub,.jar,.apk" label="Choose a ZIP file" onFiles={(f) => setFile(f[0])} />
  const shown = entries.filter((e) => !e.dir && e.name.toLowerCase().includes(q.toLowerCase()))
  const total = entries.reduce((a, e) => a + e.size, 0)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{file.name}</span>
        <span className="text-muted-foreground">{entries.filter((e) => !e.dir).length} files · {fmtBytes(total)} unpacked · {fmtBytes(file.size)} zipped</span>
        <input className={cn(field, "w-48 py-1")} placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} />
        {extract && <Btn className="ml-auto" onClick={all}>Extract all files</Btn>}
        <Btn variant="ghost" className={extract ? "" : "ml-auto"} onClick={() => (setFile(null), setEntries([]), setPreview(null))}>Close</Btn>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="max-h-[70vh] overflow-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card"><tr className={kicker}><th className="p-2 text-left">File</th><th className="p-2 text-right">Size</th><th className="p-2 text-right">Packed</th></tr></thead>
            <tbody>{shown.map((e) => <tr key={e.name} className="cursor-pointer border-t hover:bg-muted/50" onClick={() => open(e)}><td className="p-2 font-mono text-xs">{e.name}</td><td className="p-2 text-right text-xs">{fmtBytes(e.size)}</td><td className="p-2 text-right text-xs text-muted-foreground">{e.size ? `${Math.round((e.csize / e.size) * 100)}%` : ""}</td></tr>)}</tbody>
          </table>
        </div>
        <Panel title={preview?.name ?? "Preview"} action={preview && <Btn variant="ghost" className="py-1 text-xs" onClick={async () => { const e = entries.find((x) => x.name === preview.name); if (e) save(await e.obj.async("blob"), e.name.split("/").pop()!) }}>Save</Btn>}>
          {!preview && <p className="text-sm text-muted-foreground">Click a file to preview text and images, or save anything else.</p>}
          {preview?.url && <img src={preview.url} alt="" className="max-h-[60vh] rounded-lg" />}
          {preview?.text !== undefined && <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap font-mono text-xs">{preview.text}</pre>}
        </Panel>
      </div>
    </div>
  )
}

export default specs
