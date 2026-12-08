"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Check, Copy, Download, FileUp, GripVertical, X } from "lucide-react"
import type { Choice, Opt, Result, Vals } from "@/lib/kit/types"
import { cn } from "@/lib/utils"

export const field =
  "w-full rounded-xl border bg-background px-3 py-2 text-sm outline-none transition focus:border-primary/60 focus:ring-4 focus:ring-primary/10"

export const kicker = "font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground"

export function Panel({ title, action, className, children }: { title?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-4 sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
          {title && <h2 className={kicker}>{title}</h2>}
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Btn({
  children,
  onClick,
  variant = "primary",
  disabled,
  className,
  type = "button",
}: {
  children: React.ReactNode
  onClick?: () => void
  variant?: "primary" | "ghost" | "soft"
  disabled?: boolean
  className?: string
  type?: "button" | "submit"
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition disabled:pointer-events-none disabled:opacity-40",
        variant === "primary" && "bg-foreground text-background hover:-translate-y-px hover:opacity-90",
        variant === "soft" && "bg-muted text-foreground hover:bg-muted/70",
        variant === "ghost" && "border bg-background hover:bg-muted",
        className
      )}
    >
      {children}
    </button>
  )
}

export function CopyBtn({ text, label = "Copy" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button
      type="button"
      disabled={!text}
      onClick={() => {
        navigator.clipboard.writeText(text)
        setOk(true)
        setTimeout(() => setOk(false), 1200)
      }}
      className="inline-flex items-center gap-1 rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-muted disabled:opacity-40"
    >
      {ok ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
      {ok ? "Copied" : label}
    </button>
  )
}

export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function DownloadBtn({ blob, name, label }: { blob: Blob | null | undefined; name: string; label?: string }) {
  return (
    <button
      type="button"
      disabled={!blob}
      onClick={() => blob && save(blob, name)}
      className="inline-flex items-center gap-1 rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-muted disabled:opacity-40"
    >
      <Download className="size-3.5" /> {label ?? "Download"}
    </button>
  )
}

export const choiceVal = (c: Choice) => (Array.isArray(c) ? c[0] : c)
export const choiceLabel = (c: Choice) => (Array.isArray(c) ? c[1] : c)

export const defaults = (opts: Opt[] = []): Vals => Object.fromEntries(opts.map((o) => [o.key, o.def]))

export function Options({ opts, vals, set, cols = 2 }: { opts: Opt[]; vals: Vals; set: (k: string, v: any) => void; cols?: 1 | 2 | 3 }) {
  if (!opts.length) return null
  return (
    <div className={cn("grid gap-x-4 gap-y-3", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-3")}>
      {opts.map((o) => (
        <OptField key={o.key} o={o} v={vals[o.key]} set={(v) => set(o.key, v)} />
      ))}
    </div>
  )
}

function OptField({ o, v, set }: { o: Opt; v: any; set: (v: any) => void }) {
  if (o.type === "bool")
    return (
      <label className="flex cursor-pointer items-center gap-2.5 self-end py-1.5 text-sm">
        <span className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors", v ? "bg-primary" : "bg-muted-foreground/25")}>
          <span className={cn("absolute size-4 rounded-full bg-white shadow transition-transform", v ? "translate-x-[18px]" : "translate-x-0.5")} />
        </span>
        <input type="checkbox" className="sr-only" checked={!!v} onChange={(e) => set(e.target.checked)} />
        {o.label}
      </label>
    )
  return (
    <label className={cn("block min-w-0", o.type === "textarea" && "sm:col-span-full")}>
      <span className="mb-1 flex items-baseline justify-between gap-2">
        <span className={kicker}>{o.label}</span>
        {o.type === "range" && (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {v}
            {o.suffix}
          </span>
        )}
      </span>
      {o.type === "select" ? (
        <select className={field} value={v} onChange={(e) => set(e.target.value)}>
          {o.choices.map((c) => (
            <option key={choiceVal(c)} value={choiceVal(c)}>
              {choiceLabel(c)}
            </option>
          ))}
        </select>
      ) : o.type === "number" ? (
        <div className="relative">
          <input
            type="number"
            inputMode="decimal"
            className={cn(field, o.suffix && "pr-12")}
            value={Number.isNaN(v) ? "" : v}
            min={o.min}
            max={o.max}
            step={o.step ?? "any"}
            onChange={(e) => set(e.target.value === "" ? NaN : Number(e.target.value))}
          />
          {o.suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{o.suffix}</span>}
        </div>
      ) : o.type === "range" ? (
        <input type="range" className="w-full accent-[hsl(var(--primary))]" value={v} min={o.min} max={o.max} step={o.step ?? 1} onChange={(e) => set(Number(e.target.value))} />
      ) : o.type === "color" ? (
        <div className="flex items-center gap-2">
          <input type="color" value={v} onChange={(e) => set(e.target.value)} className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border bg-background p-1" />
          <input className={cn(field, "font-mono")} value={v} onChange={(e) => set(e.target.value)} />
        </div>
      ) : o.type === "textarea" ? (
        <textarea className={cn(field, "min-h-20")} value={v} placeholder={o.placeholder} onChange={(e) => set(e.target.value)} />
      ) : (
        <input type={o.type === "date" ? "date" : o.type === "time" ? "time" : "text"} className={field} value={v} placeholder={"placeholder" in o ? o.placeholder : undefined} onChange={(e) => set(e.target.value)} />
      )}
      {o.hint && <span className="mt-1 block text-xs text-muted-foreground">{o.hint}</span>}
    </label>
  )
}

export function Dropzone({
  accept,
  multi,
  onFiles,
  label,
  compact,
}: {
  accept?: string
  multi?: boolean
  onFiles: (f: File[]) => void
  label?: string
  compact?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const take = useCallback((list: FileList | null) => list && list.length && onFiles(Array.from(list)), [onFiles])
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        take(e.dataTransfer.files)
      }}
      onClick={() => ref.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && ref.current?.click()}
      role="button"
      tabIndex={0}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-center transition",
        compact ? "px-4 py-5" : "px-6 py-12",
        over ? "border-primary bg-primary/5" : "border-border bg-muted/30 hover:border-primary/50 hover:bg-muted/50"
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-2xl border bg-card shadow-sm">
        <FileUp className="size-5 text-muted-foreground" />
      </span>
      <p className="text-sm font-medium">{label ?? (multi ? "Drop files here or click to choose" : "Drop a file here or click to choose")}</p>
      <p className="text-xs text-muted-foreground">Stays on your device. Nothing is uploaded.</p>
      <input
        ref={ref}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multi}
        onChange={(e) => {
          take(e.target.files)
          e.target.value = ""
        }}
      />
    </div>
  )
}

export function FileList({ files, setFiles, ordered }: { files: File[]; setFiles: (f: File[]) => void; ordered?: boolean }) {
  const [drag, setDrag] = useState<number | null>(null)
  if (!files.length) return null
  return (
    <ul className="mt-3 space-y-1.5">
      {files.map((f, i) => (
        <li
          key={`${f.name}-${i}`}
          draggable={ordered}
          onDragStart={() => setDrag(i)}
          onDragOver={(e) => {
            e.preventDefault()
            if (drag === null || drag === i) return
            const next = [...files]
            const [m] = next.splice(drag, 1)
            next.splice(i, 0, m)
            setFiles(next)
            setDrag(i)
          }}
          onDragEnd={() => setDrag(null)}
          className={cn("flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-sm", drag === i && "opacity-50")}
        >
          {ordered && <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground" />}
          <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate">{f.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{fmtBytes(f.size)}</span>
          <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="rounded-full p-1 text-muted-foreground hover:bg-muted" aria-label={`Remove ${f.name}`}>
            <X className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  )
}

export function fmtBytes(n: number) {
  if (!Number.isFinite(n)) return "–"
  const u = ["B", "KB", "MB", "GB", "TB"]
  let i = 0
  while (Math.abs(n) >= 1024 && i < u.length - 1) {
    n /= 1024
    i++
  }
  return `${i ? n.toFixed(n < 10 ? 2 : 1) : n} ${u[i]}`
}

/** Inline player for audio/video results. */
export function MediaPreview({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState("")
  useEffect(() => {
    if (!/^(audio|video)\//.test(blob.type)) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  if (!url) return null
  return blob.type.startsWith("video/") ? (
    <video src={url} controls playsInline className="mt-2 max-h-96 w-full rounded-lg bg-black" />
  ) : (
    <audio src={url} controls className="mt-2 w-full" />
  )
}

export function ResultView({ r }: { r: Result }) {
  return (
    <div className="space-y-4">
      {r.note && <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{r.note}</p>}
      {r.stats && r.stats.length > 0 && <Stats stats={r.stats} />}
      {r.swatches && r.swatches.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {r.swatches.map((c, i) => (
            <button
              key={`${c}-${i}`}
              type="button"
              onClick={() => navigator.clipboard.writeText(c)}
              className="group overflow-hidden rounded-xl border text-left"
              title="Click to copy"
            >
              <span className="block h-16" style={{ background: c }} />
              <span className="block px-2 py-1.5 font-mono text-[11px] group-hover:text-primary">{c}</span>
            </button>
          ))}
        </div>
      )}
      {r.images && r.images.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {r.images.map((im) => (
            <figure key={im.url} className="overflow-hidden rounded-xl border bg-[repeating-conic-gradient(#8881_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.url} alt={im.name} className="mx-auto max-h-80 w-auto object-contain" />
              <figcaption className="flex items-center justify-between gap-2 border-t bg-card px-3 py-2 text-xs">
                <span className="truncate">{im.name}</span>
                {im.blob && <DownloadBtn blob={im.blob} name={im.name} label={fmtBytes(im.blob.size)} />}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {r.table && <Table head={r.table.head} rows={r.table.rows} />}
      {r.html !== undefined && (
        <div className="prose prose-sm max-w-none rounded-xl border bg-background p-4 dark:prose-invert" dangerouslySetInnerHTML={{ __html: r.html }} />
      )}
      {r.text !== undefined && (
        <div>
          <div className="mb-1.5 flex justify-end gap-2">
            <CopyBtn text={r.text} />
            <DownloadBtn blob={new Blob([r.text], { type: "text/plain" })} name={`result.${r.textLang ?? "txt"}`} />
          </div>
          <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-xl border bg-muted/40 p-3 font-mono text-xs leading-relaxed">{r.text}</pre>
        </div>
      )}
      {r.downloads && r.downloads.length > 0 && (
        <ul className="space-y-1.5">
          {r.downloads.map((d) => (
            <li key={d.name} className="rounded-xl border bg-background px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{d.name}</span>
                <DownloadBtn blob={d.blob} name={d.name} label={`Download · ${fmtBytes(d.blob.size)}`} />
              </div>
              {r.downloads!.length <= 6 && <MediaPreview blob={d.blob} />}
            </li>
          ))}
          {r.downloads.length > 1 && (
            <li className="pt-1">
              <Btn
                variant="ghost"
                onClick={async () => {
                  const JSZip = (await import("jszip")).default
                  const z = new JSZip()
                  r.downloads!.forEach((d) => z.file(d.name, d.blob))
                  save(await z.generateAsync({ type: "blob" }), "files.zip")
                }}
              >
                <Download className="size-4" /> Download all as ZIP
              </Btn>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

export function Stats({ stats }: { stats: Result["stats"] & {} }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {stats.map((s) => (
        <div key={s.label} className={cn("rounded-xl border bg-background p-3", s.big && "col-span-2 border-primary/30 bg-primary/5 sm:col-span-3")}>
          <dt className={kicker}>{s.label}</dt>
          <dd className={cn("mt-1 break-words font-medium tabular-nums", s.big ? "font-display text-3xl sm:text-4xl" : "text-lg")}>{s.value}</dd>
          {s.hint && <p className="mt-0.5 text-xs text-muted-foreground">{s.hint}</p>}
        </div>
      ))}
    </dl>
  )
}

export function Table({ head, rows, max = 500 }: { head: string[]; rows: (string | number)[][]; max?: number }) {
  return (
    <div className="max-h-[32rem] overflow-auto rounded-xl border">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-muted">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, max).map((r, i) => (
            <tr key={i} className="border-t odd:bg-background even:bg-muted/20">
              {r.map((c, j) => (
                <td key={j} className="whitespace-pre-wrap px-3 py-1.5 font-mono">
                  {String(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > max && <p className="border-t px-3 py-2 text-xs text-muted-foreground">Showing {max} of {rows.length} rows.</p>}
    </div>
  )
}
