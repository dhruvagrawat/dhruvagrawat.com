"use client"

import { useMemo, useState } from "react"
import { diff, unifiedPatch } from "@/lib/kit/diff"
import { CopyBtn, DownloadBtn, Panel, field } from "./ui"
import { cn } from "@/lib/utils"

/** Two inputs → highlighted diff. `normalize` lets JSON/Markdown tools pre-process. */
export function DiffTool({
  a: a0 = "",
  b: b0 = "",
  normalize,
  labels = ["Original", "Changed"],
}: {
  a?: string
  b?: string
  normalize?: (s: string) => string
  labels?: [string, string]
}) {
  const [a, setA] = useState(a0)
  const [b, setB] = useState(b0)
  const [mode, setMode] = useState<"line" | "word">("line")
  const [ignoreWs, setIgnoreWs] = useState(false)
  const res = useMemo(() => {
    try {
      const prep = (s: string) => {
        let t = normalize ? normalize(s) : s
        if (ignoreWs) t = t.split("\n").map((l) => l.trim().replace(/\s+/g, " ")).join("\n")
        return mode === "line" ? t.split("\n") : t.split(/(\s+)/)
      }
      return { ops: diff(prep(a), prep(b)) }
    } catch (e) {
      return { err: e instanceof Error ? e.message : String(e) }
    }
  }, [a, b, mode, ignoreWs, normalize])
  const ops = res.ops ?? []
  const added = ops.filter((o) => o.t === "add" && o.v.trim()).length
  const removed = ops.filter((o) => o.t === "del" && o.v.trim()).length
  const patch = mode === "line" && res.ops ? unifiedPatch(ops) : ""
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {[
          [a, setA, labels[0]],
          [b, setB, labels[1]],
        ].map(([v, set, l]) => (
          <Panel key={l as string} title={l as string}>
            <textarea className={cn(field, "min-h-56 font-mono text-[13px]")} value={v as string} onChange={(e) => (set as (s: string) => void)(e.target.value)} spellCheck={false} />
          </Panel>
        ))}
      </div>
      <Panel
        title={`Differences · +${added} −${removed}`}
        action={
          <>
            <select className="rounded-full border bg-background px-3 py-1 text-xs" value={mode} onChange={(e) => setMode(e.target.value as "line")}>
              <option value="line">By line</option>
              <option value="word">By word</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={ignoreWs} onChange={(e) => setIgnoreWs(e.target.checked)} /> Ignore spacing
            </label>
            {patch && <CopyBtn text={patch} label="Copy patch" />}
            {patch && <DownloadBtn blob={new Blob([patch])} name="changes.patch" label=".patch" />}
          </>
        }
      >
        {res.err ? (
          <p className="text-sm text-red-600">{res.err}</p>
        ) : mode === "line" ? (
          <pre className="max-h-[36rem] overflow-auto rounded-xl border font-mono text-xs leading-relaxed">
            {ops.map((o, i) => (
              <div
                key={i}
                className={cn(
                  "whitespace-pre-wrap px-3",
                  o.t === "add" && "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                  o.t === "del" && "bg-red-500/15 text-red-800 line-through decoration-red-400/50 dark:text-red-300"
                )}
              >
                <span className="mr-3 select-none opacity-50">{o.t === "add" ? "+" : o.t === "del" ? "−" : " "}</span>
                {o.v || " "}
              </div>
            ))}
          </pre>
        ) : (
          <p className="max-h-[36rem] overflow-auto whitespace-pre-wrap rounded-xl border p-3 text-sm leading-relaxed">
            {ops.map((o, i) => (
              <span
                key={i}
                className={cn(o.t === "add" && "rounded bg-emerald-500/20 text-emerald-800 dark:text-emerald-300", o.t === "del" && "rounded bg-red-500/20 text-red-800 line-through dark:text-red-300")}
              >
                {o.v}
              </span>
            ))}
          </p>
        )}
      </Panel>
    </div>
  )
}
