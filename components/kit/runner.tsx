"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Loader2, Play, RefreshCw, Trash2 } from "lucide-react"
import { MODULES } from "@/lib/kit/load"
import type { CalcSpec, CanvasSpec, CssSpec, FileSpec, GenSpec, ImageSpec, Result, Spec, StatsSpec, TextSpec, Vals } from "@/lib/kit/types"
import { Btn, CopyBtn, DownloadBtn, Dropzone, FileList, Options, Panel, ResultView, defaults, field, fmtBytes } from "./ui"
import { cn } from "@/lib/utils"

export function KitRunner({ slug, mod }: { slug: string; mod: string }) {
  const [spec, setSpec] = useState<Spec | null>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let live = true
    MODULES[mod]?.().then((m) => {
      if (!live) return
      const s = m.default[slug]
      if (s) setSpec(s)
      else setMissing(true)
    })
    return () => {
      live = false
    }
  }, [slug, mod])

  if (missing) return <p className="text-muted-foreground">This tool is coming soon.</p>
  if (!spec)
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border bg-card text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin" /> Loading tool…
      </div>
    )
  return (
    <div>
      {spec.note && <p className="mb-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm">{spec.note}</p>}
      <SpecView spec={spec} slug={slug} />
    </div>
  )
}

function SpecView({ spec, slug }: { spec: Spec; slug: string }) {
  switch (spec.type) {
    case "text":
      return <TextTool s={spec} slug={slug} />
    case "stats":
      return <StatsTool s={spec} />
    case "calc":
      return <CalcTool s={spec} />
    case "gen":
      return <GenTool s={spec} slug={slug} />
    case "image":
      return <ImageTool s={spec} />
    case "file":
      return <FileTool s={spec} />
    case "css":
      return <CssTool s={spec} />
    case "canvas":
      return <CanvasTool s={spec} slug={slug} />
    case "custom": {
      const C = spec.C
      return <C />
    }
  }
}

function useOpts(opts: Spec["opts"]) {
  const [vals, setVals] = useState<Vals>(() => defaults(opts))
  return [vals, (k: string, v: any) => setVals((p) => ({ ...p, [k]: v }))] as const
}

/* ── text → text ─────────────────────────────────────────────────────────── */
function TextTool({ s, slug }: { s: TextSpec; slug: string }) {
  const [input, setInput] = useState(s.sample ?? "")
  const [vals, set] = useOpts(s.opts)
  const [out, setOut] = useState("")
  const [err, setErr] = useState("")
  const mono = s.mono !== false

  useEffect(() => {
    let live = true
    const t = setTimeout(async () => {
      try {
        const r = await s.run(input, vals)
        if (live) {
          setOut(r)
          setErr("")
        }
      } catch (e) {
        if (live) {
          setErr(e instanceof Error ? e.message : String(e))
          setOut("")
        }
      }
    }, 120)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [input, vals, s])

  const name = s.outName ?? `${slug}.txt`
  return (
    <div className="space-y-4">
      {s.opts && s.opts.length > 0 && (
        <Panel title="Options">
          <Options opts={s.opts} vals={vals} set={set} cols={3} />
        </Panel>
      )}
      <div className={cn("grid gap-4", !s.noInput && "lg:grid-cols-2")}>
        {!s.noInput && (
          <Panel
            title="Input"
            action={
              <>
                <span className="text-xs text-muted-foreground">{input.length.toLocaleString()} chars</span>
                <button type="button" onClick={() => setInput("")} className="rounded-full p-1 text-muted-foreground hover:bg-muted" aria-label="Clear input">
                  <Trash2 className="size-3.5" />
                </button>
              </>
            }
          >
            <textarea
              className={cn(field, "min-h-[18rem] resize-y leading-relaxed", mono && "font-mono text-[13px]")}
              value={input}
              placeholder={s.placeholder ?? "Paste or type here…"}
              spellCheck={false}
              onChange={(e) => setInput(e.target.value)}
            />
          </Panel>
        )}
        <Panel
          title="Output"
          action={
            <>
              <CopyBtn text={out} />
              <DownloadBtn blob={out ? new Blob([out], { type: "text/plain" }) : null} name={name} />
            </>
          }
        >
          {err ? (
            <p className="min-h-[18rem] rounded-xl border border-red-300 bg-red-50 p-3 font-mono text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{err}</p>
          ) : (
            <textarea
              readOnly
              className={cn(field, "min-h-[18rem] resize-y bg-muted/30 leading-relaxed", mono && "font-mono text-[13px]")}
              value={out}
              spellCheck={false}
            />
          )}
        </Panel>
      </div>
      {s.preview && out && !err && (
        <Panel title="Preview">
          <div className="prose prose-sm max-w-none dark:prose-invert" dangerouslySetInnerHTML={{ __html: out }} />
        </Panel>
      )}
    </div>
  )
}

/* ── text → insights ─────────────────────────────────────────────────────── */
function StatsTool({ s }: { s: StatsSpec }) {
  const [input, setInput] = useState(s.sample ?? "")
  const [vals, set] = useOpts(s.opts)
  const r = useMemo(() => {
    try {
      return s.run(input, vals)
    } catch (e) {
      return { note: e instanceof Error ? e.message : String(e) } as Result
    }
  }, [input, vals, s])
  return (
    <div className="space-y-4">
      {s.opts && s.opts.length > 0 && (
        <Panel title="Options">
          <Options opts={s.opts} vals={vals} set={set} cols={3} />
        </Panel>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Input">
          <textarea
            className={cn(field, "min-h-[18rem] resize-y leading-relaxed", s.mono && "font-mono text-[13px]")}
            value={input}
            placeholder={s.placeholder ?? "Paste or type here…"}
            onChange={(e) => setInput(e.target.value)}
          />
        </Panel>
        <Panel title="Results">
          <ResultView r={r} />
        </Panel>
      </div>
    </div>
  )
}

/* ── calculators ─────────────────────────────────────────────────────────── */
function CalcTool({ s }: { s: CalcSpec }) {
  const [vals, set] = useOpts(s.fields)
  const r = useMemo(() => {
    try {
      return s.run(vals)
    } catch (e) {
      return { note: e instanceof Error ? e.message : String(e) } as Result
    }
  }, [vals, s])
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <Panel title="Inputs">
        <Options opts={s.fields} vals={vals} set={set} cols={1} />
      </Panel>
      <Panel title="Result">
        <ResultView r={r} />
      </Panel>
    </div>
  )
}

/* ── generators ──────────────────────────────────────────────────────────── */
function GenTool({ s, slug }: { s: GenSpec; slug: string }) {
  const [vals, set] = useOpts(s.opts)
  const [out, setOut] = useState("")
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    Promise.resolve(s.run(vals))
      .then((r) => live && setOut(r))
      .catch((e) => live && setOut(`Error: ${e instanceof Error ? e.message : e}`))
    return () => {
      live = false
    }
  }, [vals, n, s])
  return (
    <div className="space-y-4">
      {s.opts && s.opts.length > 0 && (
        <Panel title="Options">
          <Options opts={s.opts} vals={vals} set={set} cols={3} />
        </Panel>
      )}
      <Panel
        title="Result"
        action={
          <>
            <Btn variant="primary" onClick={() => setN((x) => x + 1)} className="py-1 text-xs">
              <RefreshCw className="size-3.5" /> Generate
            </Btn>
            <CopyBtn text={out} />
            <DownloadBtn blob={out ? new Blob([out], { type: "text/plain" }) : null} name={s.outName ?? `${slug}.txt`} />
          </>
        }
      >
        <pre className={cn("max-h-[32rem] min-h-24 overflow-auto whitespace-pre-wrap break-all rounded-xl border bg-muted/30 p-4 text-sm leading-relaxed", s.mono !== false && "font-mono")}>{out}</pre>
      </Panel>
    </div>
  )
}

/* ── image helpers ───────────────────────────────────────────────────────── */
export async function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = "async"
    img.src = url
    await img.decode()
    const c = document.createElement("canvas")
    c.width = img.naturalWidth || 300
    c.height = img.naturalHeight || 150
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
    return c
  } catch {
    throw new Error(`Couldn't read ${file.name}. Your browser may not support this image format.`)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const toBlob = (c: HTMLCanvasElement, type = "image/png", q = 0.9) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't encode the image"))), type, q))

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }
export const swapExt = (name: string, type: string) => name.replace(/\.[^.]+$/, "") + "." + (EXT[type] ?? "png")

/* ── image → image ───────────────────────────────────────────────────────── */
function ImageTool({ s }: { s: ImageSpec }) {
  const [files, setFiles] = useState<File[]>([])
  const [vals, set] = useOpts(s.opts)
  const [out, setOut] = useState<{ url: string; name: string; blob: Blob; w: number; h: number; before: number }[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState("")
  const srcs = useRef(new Map<File, HTMLCanvasElement>())

  useEffect(() => {
    if (!files.length) return setOut([])
    let live = true
    setBusy(true)
    const t = setTimeout(async () => {
      try {
        const res: { url: string; name: string; blob: Blob; w: number; h: number; before: number }[] = []
        for (const f of files) {
          let src = srcs.current.get(f)
          if (!src) {
            src = await fileToCanvas(f)
            srcs.current.set(f, src)
          }
          const copy = document.createElement("canvas")
          copy.width = src.width
          copy.height = src.height
          copy.getContext("2d")!.drawImage(src, 0, 0)
          const c = await s.run(copy, vals, f)
          const srcType = ["image/png", "image/jpeg", "image/webp"].includes(f.type) ? (f.type as "image/png") : "image/png"
          const type = s.format?.(vals, f) ?? srcType
          const blob = await toBlob(c, type, s.quality?.(vals) ?? 0.92)
          const base = s.rename ? s.rename(f.name, vals) : f.name
          res.push({ url: URL.createObjectURL(blob), name: swapExt(base, type), blob, w: c.width, h: c.height, before: f.size })
        }
        if (live) {
          setOut((old) => {
            old.forEach((o) => URL.revokeObjectURL(o.url))
            return res
          })
          setErr("")
        }
      } catch (e) {
        if (live) setErr(e instanceof Error ? e.message : String(e))
      } finally {
        if (live) setBusy(false)
      }
    }, 200)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [files, vals, s])

  return (
    <div className="space-y-4">
      <Dropzone accept="image/*" multi={s.multi} onFiles={(f) => setFiles(s.multi ? [...files, ...f] : f.slice(0, 1))} label={s.multi ? "Drop images here or click to choose" : "Drop an image here or click to choose"} compact={files.length > 0} />
      {s.multi && <FileList files={files} setFiles={setFiles} />}
      {s.opts && s.opts.length > 0 && (
        <Panel title="Options">
          <Options opts={s.opts} vals={vals} set={set} cols={3} />
        </Panel>
      )}
      {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{err}</p>}
      {out.length > 0 && (
        <Panel title={busy ? "Working…" : "Result"} action={out.length > 1 ? <ZipAll items={out} /> : undefined}>
          <div className={cn("grid gap-4", out.length > 1 && "sm:grid-cols-2")}>
            {out.map((o) => (
              <figure key={o.url} className="overflow-hidden rounded-xl border">
                <div className="bg-[repeating-conic-gradient(#8882_0_25%,transparent_0_50%)] bg-[length:18px_18px] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.url} alt={o.name} className="mx-auto max-h-[28rem] w-auto object-contain" />
                </div>
                <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t bg-card px-3 py-2 text-xs">
                  <span className="min-w-0 truncate">
                    {o.name} · {o.w}×{o.h} · {fmtBytes(o.before)} → <strong>{fmtBytes(o.blob.size)}</strong>
                  </span>
                  <DownloadBtn blob={o.blob} name={o.name} />
                </figcaption>
              </figure>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}

function ZipAll({ items }: { items: { blob: Blob; name: string }[] }) {
  return (
    <Btn
      variant="ghost"
      className="py-1 text-xs"
      onClick={async () => {
        const JSZip = (await import("jszip")).default
        const z = new JSZip()
        const seen = new Map<string, number>()
        items.forEach((d) => {
          const n = seen.get(d.name) ?? 0
          seen.set(d.name, n + 1)
          z.file(n ? d.name.replace(/(\.[^.]+)$/, `-${n}$1`) : d.name, d.blob)
        })
        const { save } = await import("./ui")
        save(await z.generateAsync({ type: "blob" }), "images.zip")
      }}
    >
      Download all (ZIP)
    </Btn>
  )
}

/* ── file → anything ─────────────────────────────────────────────────────── */
function FileTool({ s }: { s: FileSpec }) {
  const [files, setFiles] = useState<File[]>([])
  const [vals, set] = useOpts(s.opts)
  const [r, setR] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState("")
  const [prog, setProg] = useState<{ p: number; msg?: string } | null>(null)

  async function go(fs = files, v = vals) {
    if (!fs.length) return
    setBusy(true)
    setErr("")
    setProg(null)
    try {
      const res = await s.run(fs, v, (p, msg) => setProg({ p, msg }))
      setR((old) => {
        old?.images?.forEach((i) => URL.revokeObjectURL(i.url))
        return res
      })
    } catch (e) {
      console.error(e)
      setErr(e instanceof Error ? e.message : String(e))
      setR(null)
    } finally {
      setBusy(false)
      setProg(null)
    }
  }

  // inspectors run straight away; tools with a button wait for it
  useEffect(() => {
    if (s.live !== false && !s.button && files.length) go()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, vals])

  return (
    <div className="space-y-4">
      <Dropzone
        accept={s.accept}
        multi={s.multi}
        onFiles={(f) => {
          setR(null)
          setFiles(s.multi ? [...files, ...f] : f.slice(0, 1))
        }}
        compact={files.length > 0}
      />
      <FileList files={files} setFiles={setFiles} ordered={s.ordered} />
      {s.opts && s.opts.length > 0 && (
        <Panel title="Options">
          <Options opts={s.opts} vals={vals} set={set} cols={3} />
        </Panel>
      )}
      {s.button && (
        <Btn onClick={() => go()} disabled={!files.length || busy} className="px-6 py-2.5">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} {s.button}
        </Btn>
      )}
      {busy && !s.button && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Working…
        </p>
      )}
      {busy && prog && (
        <div className="space-y-1.5">
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(Math.min(1, prog.p) * 100)}%` }} />
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            {Math.round(Math.min(1, prog.p) * 100)}% {prog.msg}
          </p>
        </div>
      )}
      {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{err}</p>}
      {r && (
        <Panel title="Result">
          <ResultView r={r} />
        </Panel>
      )}
    </div>
  )
}

/* ── CSS generators ──────────────────────────────────────────────────────── */
function CssTool({ s }: { s: CssSpec }) {
  const [vals, set] = useOpts(s.opts)
  const css = s.css(vals)
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,24rem)_1fr]">
      <Panel title="Controls">
        <Options opts={s.opts ?? []} vals={vals} set={set} cols={1} />
      </Panel>
      <div className="space-y-4 lg:sticky lg:top-6">
        <Panel title="Preview">
          <div
            className="flex min-h-72 items-center justify-center overflow-hidden rounded-xl border bg-[repeating-conic-gradient(#8881_0_25%,transparent_0_50%)] bg-[length:20px_20px] p-8"
            style={s.stage?.(vals)}
          >
            <div style={s.style(vals)}>{s.content?.(vals)}</div>
          </div>
        </Panel>
        <Panel title="CSS" action={<CopyBtn text={css} />}>
          <pre className="overflow-auto rounded-xl bg-muted/40 p-3 font-mono text-xs leading-relaxed">{css}</pre>
        </Panel>
      </div>
    </div>
  )
}

/* ── canvas makers ───────────────────────────────────────────────────────── */
export function loadImage(file: File) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error("Couldn't read that image"))
    img.src = URL.createObjectURL(file)
  })
}

function CanvasTool({ s, slug }: { s: CanvasSpec; slug: string }) {
  const [vals, set] = useOpts(s.opts)
  const [img, setImg] = useState<HTMLImageElement | undefined>()
  const ref = useRef<HTMLCanvasElement>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [w, h] = s.size(vals)

  useEffect(() => {
    const c = ref.current
    if (!c) return
    let live = true
    c.width = w
    c.height = h
    const ctx = c.getContext("2d")!
    ctx.clearRect(0, 0, w, h)
    Promise.resolve(s.draw(ctx, vals, img)).then(() => {
      if (live) c.toBlob((b) => live && setBlob(b), "image/png")
    })
    return () => {
      live = false
    }
  }, [vals, img, w, h, s])

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <div className="space-y-4">
        {s.image && (
          <Panel title={s.image === "required" ? "Your image" : "Image (optional)"}>
            <Dropzone accept="image/*" compact onFiles={async (f) => setImg(await loadImage(f[0]))} label={img ? "Replace image" : "Choose an image"} />
            {img && (
              <button type="button" onClick={() => setImg(undefined)} className="mt-2 text-xs text-muted-foreground hover:text-foreground">
                Remove image
              </button>
            )}
          </Panel>
        )}
        <Panel title="Design">
          <Options opts={s.opts ?? []} vals={vals} set={set} cols={1} />
        </Panel>
      </div>
      <Panel
        title={`Preview · ${w}×${h}`}
        className="lg:sticky lg:top-6"
        action={<DownloadBtn blob={blob} name={s.fileName ?? `${slug}.png`} label="Download PNG" />}
      >
        <div className="flex items-center justify-center overflow-hidden rounded-xl border bg-[repeating-conic-gradient(#8881_0_25%,transparent_0_50%)] bg-[length:20px_20px] p-3">
          <canvas ref={ref} className="h-auto max-h-[36rem] w-auto max-w-full shadow-lg" />
        </div>
        {s.image === "required" && !img && <p className="mt-3 text-center text-sm text-muted-foreground">Add an image to get started.</p>}
      </Panel>
    </div>
  )
}

