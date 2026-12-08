/** Line (or word) diff using an LCS table. Fine for documents up to a few thousand lines. */
export type DiffOp = { t: "same" | "add" | "del"; v: string }

export function diff(a: string[], b: string[]): DiffOp[] {
  const n = a.length
  const m = b.length
  if (n * m > 25_000_000) throw new Error("Those texts are too large to compare in the browser.")
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: DiffOp[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ t: "same", v: a[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: "del", v: a[i++] })
    else out.push({ t: "add", v: b[j++] })
  }
  while (i < n) out.push({ t: "del", v: a[i++] })
  while (j < m) out.push({ t: "add", v: b[j++] })
  return out
}

export function unifiedPatch(ops: DiffOp[], aName = "a", bName = "b") {
  return [`--- ${aName}`, `+++ ${bName}`, ...ops.map((o) => (o.t === "same" ? " " : o.t === "add" ? "+" : "-") + o.v)].join("\n")
}
