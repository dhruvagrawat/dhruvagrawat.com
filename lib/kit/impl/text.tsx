"use client"

import { marked } from "marked"
import TurndownService from "turndown"
import { DiffTool } from "@/components/kit/diff-view"
import type { Result, SpecMap, Stat } from "../types"

/* ── shared helpers (also used by other modules) ─────────────────────────── */

export const lines = (s: string) => s.split(/\r?\n/)
export const wordsOf = (s: string) => s.match(/[\p{L}\p{N}'’-]+/gu) ?? []

/** Split any identifier or phrase into lowercase words: "helloWorld_foo-bar" → hello world foo bar */
export function splitWords(s: string) {
  return s
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => w.toLowerCase())
}
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
const perLine = (f: (l: string) => string) => (s: string) => lines(s).map((l) => (l.trim() ? f(l) : l)).join("\n")

export const CASES: Record<string, (s: string) => string> = {
  camel: perLine((l) => splitWords(l).map((w, i) => (i ? cap(w) : w)).join("")),
  pascal: perLine((l) => splitWords(l).map(cap).join("")),
  snake: perLine((l) => splitWords(l).join("_")),
  kebab: perLine((l) => splitWords(l).join("-")),
  constant: perLine((l) => splitWords(l).join("_").toUpperCase()),
  dot: perLine((l) => splitWords(l).join(".")),
  path: perLine((l) => splitWords(l).join("/")),
  lower: (s) => s.toLowerCase(),
  upper: (s) => s.toUpperCase(),
  title: (s) => {
    const small = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "via", "vs"])
    return lines(s)
      .map((l) => l.toLowerCase().replace(/[\p{L}\p{N}'’]+/gu, (w, i: number) => (i === 0 || !small.has(w) ? cap(w) : w)))
      .join("\n")
  },
  sentence: (s) => s.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gmu, (m) => m.toUpperCase()),
}

export const slugify = (s: string, sep = "-") =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, sep)
    .replace(new RegExp(`^\\${sep}+|\\${sep}+$`, "g"), "")

export function countStats(s: string): Stat[] {
  const words = wordsOf(s)
  const sentences = s.split(/[.!?…]+(?:\s|$)/).filter((x) => x.trim()).length
  const paragraphs = s.split(/\n\s*\n/).filter((x) => x.trim()).length
  const minutes = words.length / 238
  return [
    { label: "Words", value: words.length.toLocaleString(), big: true },
    { label: "Characters", value: [...s].length.toLocaleString() },
    { label: "Without spaces", value: [...s.replace(/\s/g, "")].length.toLocaleString() },
    { label: "Sentences", value: sentences.toLocaleString() },
    { label: "Paragraphs", value: paragraphs.toLocaleString() },
    { label: "Lines", value: s ? lines(s).length.toLocaleString() : "0" },
    { label: "Reading time", value: minutes < 1 ? `${Math.max(0, Math.round(minutes * 60))} sec` : `${Math.round(minutes)} min` },
    { label: "Speaking time", value: `${Math.max(0, Math.round((words.length / 150) * 10) / 10)} min` },
    { label: "UTF-8 bytes", value: new TextEncoder().encode(s).length.toLocaleString() },
  ]
}

function topWords(s: string, n = 15) {
  const stop = new Set("the a an and or but of to in on at for with is are was were be been it this that as by from i you he she we they my your our their not so if then than".split(" "))
  const m = new Map<string, number>()
  wordsOf(s.toLowerCase()).forEach((w) => !stop.has(w) && w.length > 1 && m.set(w, (m.get(w) ?? 0) + 1))
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n)
}

const uniq = <T,>(a: T[]) => [...new Set(a)]
const extract = (re: RegExp, s: string, dedupe: boolean) => {
  const all = s.match(re) ?? []
  return (dedupe ? uniq(all) : all).join("\n")
}

const SAMPLE = `The quick brown fox jumps over the lazy dog.  It was a bright, cold day in April!

Contact us at hello@example.com or visit https://example.com/about for more.
Call +1 (555) 010-9999 or +91 98765 43210.`

const MD_SAMPLE = `# Project notes

A **simple** Markdown document with *italic* text, \`code\` and a [link](https://example.com).

## Features

- Live preview
- Tables and lists
- Code blocks

| Tool | Runs |
| --- | --- |
| Markdown | In your browser |

\`\`\`js
console.log("hello")
\`\`\`
`

const ciSort = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })

/* ── fancy-to-plain map (math alphanumerics etc. fold to ASCII via NFKC) ── */
const plain = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[̶̵̸̲̳]/g, "")
    .replace(/[Ⓐ-Ⓩ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x24b6 + 65))
    .replace(/[ⓐ-ⓩ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x24d0 + 97))

const td = () => {
  const t = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" })
  return t
}

function tocOf(md: string, maxDepth: number) {
  const out: string[] = []
  const seen = new Map<string, number>()
  let fence = false
  for (const l of lines(md)) {
    if (/^\s*```/.test(l)) fence = !fence
    if (fence) continue
    const m = l.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (!m || m[1].length > maxDepth) continue
    const text = m[2].replace(/[*_`]/g, "")
    let id = slugify(text)
    const n = seen.get(id) ?? 0
    seen.set(id, n + 1)
    if (n) id += `-${n}`
    out.push(`${"  ".repeat(m[1].length - 1)}- [${text}](#${id})`)
  }
  return out.join("\n")
}

function ngrams(s: string, n: number, min: number) {
  const w = wordsOf(s.toLowerCase())
  const m = new Map<string, number>()
  for (let i = 0; i + n <= w.length; i++) {
    const g = w.slice(i, i + n).join(" ")
    m.set(g, (m.get(g) ?? 0) + 1)
  }
  return [...m].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1])
}

const caseTool = (k: keyof typeof CASES, sample: string) => ({ type: "text" as const, run: (s: string) => CASES[k](s), sample })

const specs: SpecMap = {
  "markdown-editor": { type: "text", sample: MD_SAMPLE, preview: true, mono: true, run: (s) => marked.parse(s, { async: false }) as string, outName: "document.html" },
  "markdown-preview": { type: "text", sample: MD_SAMPLE, preview: true, run: (s) => marked.parse(s, { async: false }) as string, outName: "preview.html" },
  "markdown-to-html": {
    type: "text",
    sample: MD_SAMPLE,
    opts: [{ key: "full", label: "Full HTML page", type: "bool", def: false }],
    run: (s, o) => {
      const body = marked.parse(s, { async: false }) as string
      return o.full ? `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Document</title>\n</head>\n<body>\n${body}</body>\n</html>\n` : body
    },
    outName: "document.html",
  },
  "html-to-markdown": {
    type: "text",
    sample: `<h1>Hello</h1>\n<p>This is <strong>bold</strong> and <a href="https://example.com">a link</a>.</p>\n<ul><li>One</li><li>Two</li></ul>`,
    run: (s) => td().turndown(s),
    outName: "document.md",
  },
  "markdown-formatter": {
    type: "text",
    sample: "#Title\nSome text   \n\n\n\n* item one\n+ item two\n##  Section ##\ntext",
    run: (s) =>
      lines(s)
        .map((l) => l.replace(/\s+$/, ""))
        .map((l) => l.replace(/^(#{1,6})(?=[^#\s])/, "$1 ").replace(/^(#{1,6})\s+(.*?)\s+#+$/, "$1 $2").replace(/^(\s*)[*+](\s+)/, "$1-$2"))
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/([^\n])\n(#{1,6} )/g, "$1\n\n$2")
        .trim() + "\n",
    outName: "formatted.md",
  },
  "markdown-toc": {
    type: "text",
    sample: MD_SAMPLE + "\n## Install\n### With npm\n### With pnpm\n## License\n",
    opts: [{ key: "depth", label: "Deepest heading", type: "select", def: "3", choices: ["2", "3", "4", "6"] }],
    run: (s, o) => tocOf(s, Number(o.depth)),
  },
  "markdown-link-extractor": {
    type: "stats",
    sample: MD_SAMPLE + "\nSee [docs](https://docs.example.com) and ![logo](/logo.png).",
    run: (s) => {
      const rows = [...s.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => [m[1] ? "Image" : "Link", m[2], m[3]])
      const bare = [...s.matchAll(/(?<![(<])https?:\/\/[^\s)>\]]+/g)].map((m) => ["URL", "", m[0]])
      return { stats: [{ label: "Links found", value: rows.length + bare.length, big: true }], table: { head: ["Type", "Text", "URL"], rows: [...rows, ...bare] } }
    },
  },
  "markdown-diff": { type: "custom", C: () => <DiffTool a={MD_SAMPLE} b={MD_SAMPLE.replace("Live preview", "Instant live preview").replace("- Code blocks\n", "")} labels={["Original Markdown", "New Markdown"]} /> },
  "text-diff": { type: "custom", C: () => <DiffTool a={"apples\nbananas\ncherries\ndates"} b={"apples\nblueberries\ncherries\ndates\nelderberries"} /> },

  "text-cleaner": {
    type: "text",
    mono: false,
    sample: "  Hello   world!  \n\n\n“Smart quotes” and    extra   spaces​\t here.  \n",
    opts: [
      { key: "trim", label: "Trim each line", type: "bool", def: true },
      { key: "spaces", label: "Collapse spaces", type: "bool", def: true },
      { key: "empty", label: "Remove empty lines", type: "bool", def: true },
      { key: "invisible", label: "Remove invisible characters", type: "bool", def: true },
      { key: "quotes", label: "Straighten quotes", type: "bool", def: false },
      { key: "breaks", label: "Join lines into one paragraph", type: "bool", def: false },
    ],
    run: (s, o) => {
      let t = s
      if (o.invisible) t = t.replace(/[​-‍﻿­⁠]/g, "")
      if (o.quotes) t = t.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'")
      let ls = lines(t)
      if (o.spaces) ls = ls.map((l) => l.replace(/[ \t]+/g, " "))
      if (o.trim) ls = ls.map((l) => l.trim())
      if (o.empty) ls = ls.filter((l) => l.trim())
      return o.breaks ? ls.join(" ").replace(/\s+/g, " ").trim() : ls.join("\n")
    },
  },
  "text-analyzer": {
    type: "stats",
    sample: SAMPLE,
    run: (s): Result => ({ stats: countStats(s), table: { head: ["Top word", "Count"], rows: topWords(s) } }),
  },
  "character-counter": {
    type: "stats",
    sample: SAMPLE,
    opts: [{ key: "limit", label: "Limit", type: "number", def: 280 }],
    run: (s, o) => {
      const n = [...s].length
      return {
        stats: [
          { label: "Characters", value: n.toLocaleString(), big: true, hint: o.limit ? `${(o.limit - n).toLocaleString()} left of ${o.limit}` : undefined },
          { label: "No spaces", value: [...s.replace(/\s/g, "")].length },
          { label: "Letters", value: (s.match(/\p{L}/gu) ?? []).length },
          { label: "Digits", value: (s.match(/\p{N}/gu) ?? []).length },
          { label: "Spaces", value: (s.match(/ /g) ?? []).length },
          { label: "Punctuation", value: (s.match(/\p{P}/gu) ?? []).length },
          { label: "Emoji", value: (s.match(/\p{Extended_Pictographic}/gu) ?? []).length },
          { label: "UTF-8 bytes", value: new TextEncoder().encode(s).length },
          { label: "UTF-16 units", value: s.length },
        ],
      }
    },
  },
  "reading-time": {
    type: "stats",
    sample: SAMPLE,
    opts: [{ key: "wpm", label: "Reading speed (wpm)", type: "number", def: 238 }],
    run: (s, o) => {
      const w = wordsOf(s).length
      const m = w / (o.wpm || 238)
      const fmt = (x: number) => (x < 1 ? `${Math.round(x * 60)} seconds` : `${Math.floor(x)} min ${Math.round((x % 1) * 60)} sec`)
      return {
        stats: [
          { label: "Reading time", value: fmt(m), big: true },
          { label: "Words", value: w },
          { label: "Speaking (150 wpm)", value: fmt(w / 150) },
          { label: "Skimming (450 wpm)", value: fmt(w / 450) },
        ],
      }
    },
  },
  "sentence-counter": { type: "stats", sample: SAMPLE, run: (s) => ({ stats: countStats(s).filter((x) => ["Sentences", "Words"].includes(x.label)).map((x, i) => ({ ...x, big: i === 1 })).reverse() }) },
  "paragraph-counter": { type: "stats", sample: SAMPLE, run: (s) => ({ stats: [{ label: "Paragraphs", value: s.split(/\n\s*\n/).filter((x) => x.trim()).length, big: true }, ...countStats(s).slice(0, 2)] }) },
  "line-counter": {
    type: "stats",
    sample: SAMPLE,
    run: (s) => {
      const ls = s ? lines(s) : []
      return {
        stats: [
          { label: "Lines", value: ls.length, big: true },
          { label: "Non-empty", value: ls.filter((l) => l.trim()).length },
          { label: "Empty", value: ls.filter((l) => !l.trim()).length },
          { label: "Longest line", value: `${Math.max(0, ...ls.map((l) => l.length))} chars` },
          { label: "Unique lines", value: new Set(ls).size },
        ],
      }
    },
  },
  "find-replace": {
    type: "text",
    mono: false,
    sample: "Cats are great. I love cats.\nCATS!",
    opts: [
      { key: "find", label: "Find", type: "text", def: "cats" },
      { key: "replace", label: "Replace with", type: "text", def: "dogs" },
      { key: "regex", label: "Regular expression", type: "bool", def: false },
      { key: "case", label: "Match case", type: "bool", def: false },
      { key: "whole", label: "Whole words", type: "bool", def: false },
    ],
    run: (s, o) => {
      if (!o.find) return s
      let src = o.regex ? o.find : o.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      if (o.whole) src = `\\b${src}\\b`
      return s.replace(new RegExp(src, o.case ? "g" : "gi"), o.regex ? o.replace : o.replace.replace(/\$/g, "$$$$"))
    },
  },
  "remove-duplicate-lines": {
    type: "text",
    sample: "apple\nbanana\napple\nCherry\ncherry\nbanana",
    opts: [
      { key: "ci", label: "Ignore case", type: "bool", def: false },
      { key: "trim", label: "Ignore surrounding spaces", type: "bool", def: true },
      { key: "empty", label: "Drop empty lines", type: "bool", def: true },
    ],
    run: (s, o) => {
      const seen = new Set<string>()
      return lines(s)
        .filter((l) => {
          if (o.empty && !l.trim()) return false
          let k = o.trim ? l.trim() : l
          if (o.ci) k = k.toLowerCase()
          if (seen.has(k)) return false
          seen.add(k)
          return true
        })
        .join("\n")
    },
  },
  "sort-lines": {
    type: "text",
    sample: "banana\nApple\ncherry\n10 items\n2 items",
    opts: [
      { key: "order", label: "Order", type: "select", def: "az", choices: [["az", "A → Z"], ["za", "Z → A"], ["len", "Shortest first"], ["lenr", "Longest first"], ["num", "Numeric"]] },
      { key: "ci", label: "Ignore case", type: "bool", def: true },
      { key: "uniq", label: "Remove duplicates", type: "bool", def: false },
    ],
    run: (s, o) => {
      let ls = lines(s).filter((l) => l.trim())
      if (o.uniq) ls = uniq(ls)
      const cmp = o.ci ? ciSort : (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
      if (o.order === "az") ls.sort(cmp)
      if (o.order === "za") ls.sort((a, b) => cmp(b, a))
      if (o.order === "len") ls.sort((a, b) => a.length - b.length)
      if (o.order === "lenr") ls.sort((a, b) => b.length - a.length)
      if (o.order === "num") ls.sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0))
      return ls.join("\n")
    },
  },
  "shuffle-lines": { type: "text", sample: "one\ntwo\nthree\nfour\nfive", run: (s) => shuffle(lines(s)).join("\n") },
  "reverse-lines": { type: "text", sample: "first\nsecond\nthird", opts: [{ key: "chars", label: "Reverse characters instead", type: "bool", def: false }], run: (s, o) => (o.chars ? [...s].reverse().join("") : lines(s).reverse().join("\n")) },
  "remove-empty-lines": { type: "text", sample: "one\n\n\ntwo\n   \nthree", opts: [{ key: "ws", label: "Treat spaces-only lines as empty", type: "bool", def: true }], run: (s, o) => lines(s).filter((l) => (o.ws ? l.trim() : l)).join("\n") },
  "trim-whitespace": { type: "text", sample: "   indented\ttext   \n  more  ", opts: [{ key: "mode", label: "Trim", type: "select", def: "both", choices: [["both", "Both ends"], ["start", "Start"], ["end", "End"]] }], run: (s, o) => lines(s).map((l) => (o.mode === "start" ? l.trimStart() : o.mode === "end" ? l.trimEnd() : l.trim())).join("\n") },
  "remove-extra-spaces": { type: "text", sample: "Too    many     spaces   here .", run: (s) => lines(s).map((l) => l.replace(/[ \t]{2,}/g, " ").replace(/ +([.,!?;:])/g, "$1").trim()).join("\n") },
  "strip-html-tags": {
    type: "text",
    sample: '<p>Hello <b>world</b> &amp; <a href="#">friends</a></p><script>alert(1)</script>',
    opts: [{ key: "decode", label: "Decode entities", type: "bool", def: true }],
    run: (s, o) => {
      const t = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d|tr)>/gi, "\n").replace(/<[^>]+>/g, "")
      if (!o.decode) return t.trim()
      const d = document.createElement("textarea")
      d.innerHTML = t
      return d.value.replace(/\n{3,}/g, "\n\n").trim()
    },
  },
  "smart-quotes": {
    type: "text",
    mono: false,
    sample: `"Hello," she said. 'It's the 90's -- isn't it...'`,
    opts: [{ key: "dir", label: "Direction", type: "select", def: "smart", choices: [["smart", "Straight → curly"], ["straight", "Curly → straight"]] }],
    run: (s, o) =>
      o.dir === "straight"
        ? s.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'").replace(/—/g, "--").replace(/…/g, "...")
        : s
            .replace(/(^|[\s([{])"/g, "$1“")
            .replace(/"/g, "”")
            .replace(/(^|[\s([{])'/g, "$1‘")
            .replace(/'/g, "’")
            .replace(/--/g, "—")
            .replace(/\.\.\./g, "…"),
  },
  "slug-generator": {
    type: "text",
    sample: "Hello World! Crème Brûlée & Friends\nMy First Blog Post",
    opts: [{ key: "sep", label: "Separator", type: "select", def: "-", choices: [["-", "Hyphen -"], ["_", "Underscore _"]] }],
    run: (s, o) => lines(s).map((l) => slugify(l, o.sep)).join("\n"),
  },
  "line-numbers": {
    type: "text",
    sample: "first line\nsecond line\nthird line",
    opts: [
      { key: "start", label: "Start at", type: "number", def: 1 },
      { key: "sep", label: "Separator", type: "select", def: ". ", choices: [[". ", "1. "], [") ", "1) "], [": ", "1: "], ["\t", "Tab"], [" | ", "1 | "]] },
      { key: "pad", label: "Pad numbers", type: "bool", def: false },
    ],
    run: (s, o) => {
      const ls = lines(s)
      const w = String(ls.length + (o.start || 1) - 1).length
      return ls.map((l, i) => `${o.pad ? String(i + (o.start || 1)).padStart(w, "0") : i + (o.start || 1)}${o.sep}${l}`).join("\n")
    },
  },
  "whitespace-visualizer": {
    type: "text",
    sample: "tabs\there and  double  spaces \nnon breaking​zero-width  ",
    run: (s) =>
      s
        .replace(/ /g, "·")
        .replace(/\t/g, "→\t")
        .replace(/ /g, "⍽")
        .replace(/[​-‍﻿]/g, "⟨ZW⟩")
        .replace(/\r/g, "␍")
        .replace(/\n/g, "¶\n"),
  },
  "extract-urls": { type: "text", sample: SAMPLE + "\nhttp://test.dev/x?y=1 https://example.com/about", opts: [{ key: "u", label: "Remove duplicates", type: "bool", def: true }], run: (s, o) => extract(/\bhttps?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/g, s, o.u) },
  "extract-emails": { type: "text", sample: SAMPLE + "\nsales@shop.co.uk, Hello@Example.com", opts: [{ key: "u", label: "Remove duplicates", type: "bool", def: true }, { key: "lower", label: "Lowercase", type: "bool", def: true }], run: (s, o) => extract(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, o.lower ? s.toLowerCase() : s, o.u) },
  "extract-numbers": { type: "text", sample: "Order 42 costs $19.99, ships in 3-5 days. Temp -4.5°C, 1,250 units.", opts: [{ key: "u", label: "Remove duplicates", type: "bool", def: false }], run: (s, o) => extract(/-?\d{1,3}(,\d{3})+(\.\d+)?|-?\d+(\.\d+)?/g, s, o.u) },
  "extract-phone-numbers": { type: "text", sample: SAMPLE + "\n(212) 555-0100, 020 7946 0958", opts: [{ key: "u", label: "Remove duplicates", type: "bool", def: true }], run: (s, o) => extract(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{2,5}(?:[\s.-]\d{2,5}){1,3}/g, s, o.u).split("\n").filter((x) => x.replace(/\D/g, "").length >= 7).join("\n") },
  "duplicate-word-finder": {
    type: "stats",
    sample: "This is is a test. The the cat sat on on the mat. Words words everywhere words.",
    run: (s) => {
      const doubles = [...s.matchAll(/\b(\p{L}+)\s+\1\b/giu)].map((m) => m[0])
      const m = new Map<string, number>()
      wordsOf(s.toLowerCase()).forEach((w) => m.set(w, (m.get(w) ?? 0) + 1))
      const rows = [...m].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1])
      return {
        stats: [
          { label: "Doubled words (typos)", value: doubles.length, big: true, hint: doubles.slice(0, 8).join(", ") || "None found" },
          { label: "Repeated words", value: rows.length },
        ],
        table: { head: ["Word", "Times used"], rows },
      }
    },
  },
  "repeated-phrase-finder": {
    type: "stats",
    sample: "At the end of the day we ship. At the end of the day quality matters. We ship quality at the end of the day.",
    opts: [
      { key: "n", label: "Phrase length (words)", type: "number", def: 3, min: 2, max: 8 },
      { key: "min", label: "Seen at least", type: "number", def: 2, min: 2 },
    ],
    run: (s, o) => {
      const rows = ngrams(s, Math.max(2, o.n || 3), Math.max(2, o.min || 2))
      return { stats: [{ label: "Repeated phrases", value: rows.length, big: true }], table: { head: ["Phrase", "Times"], rows } }
    },
  },
  "fancy-to-plain-text": { type: "text", mono: false, sample: "𝐁𝐨𝐥𝐝 𝘪𝘵𝘢𝘭𝘪𝘤 𝓈𝒸𝓇𝒾𝓅𝓉 Ⓑⓤⓑⓑⓛⓔ s̶t̶r̶i̶k̶e̶ ｗｉｄｅ", run: plain },
  "unicode-inspector": {
    type: "stats",
    sample: "Héllo 👋🏽 ‎ﬁ",
    run: (s) => ({
      stats: [
        { label: "Characters (graphemes)", value: [...new Intl.Segmenter().segment(s)].length, big: true },
        { label: "Code points", value: [...s].length },
        { label: "UTF-16 units", value: s.length },
        { label: "UTF-8 bytes", value: new TextEncoder().encode(s).length },
      ],
      table: {
        head: ["Char", "Code point", "UTF-8", "Category"],
        rows: [...s].slice(0, 400).map((c) => {
          const cp = c.codePointAt(0)!
          const cat = /\p{Lu}/u.test(c) ? "Uppercase letter" : /\p{Ll}/u.test(c) ? "Lowercase letter" : /\p{L}/u.test(c) ? "Letter" : /\p{N}/u.test(c) ? "Number" : /\p{Zs}/u.test(c) ? "Space" : /\p{P}/u.test(c) ? "Punctuation" : /\p{Extended_Pictographic}/u.test(c) ? "Emoji" : /\p{M}/u.test(c) ? "Mark" : /\p{C}/u.test(c) ? "Control / format" : "Symbol"
          return [/\p{C}|\s/u.test(c) ? "␣" : c, `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`, [...new TextEncoder().encode(c)].map((b) => b.toString(16).padStart(2, "0")).join(" "), cat]
        }),
      },
    }),
  },
  "text-redactor": {
    type: "text",
    mono: false,
    sample: SAMPLE + "\nCard 4111 1111 1111 1111, my name is Jane Doe.",
    opts: [
      { key: "emails", label: "Emails", type: "bool", def: true },
      { key: "phones", label: "Phone numbers", type: "bool", def: true },
      { key: "urls", label: "URLs", type: "bool", def: false },
      { key: "cards", label: "Card numbers", type: "bool", def: true },
      { key: "words", label: "Also redact these words (comma separated)", type: "text", def: "Jane Doe" },
      { key: "mask", label: "Replace with", type: "text", def: "█████" },
    ],
    run: (s, o) => {
      let t = s
      const m = o.mask || "[REDACTED]"
      if (o.cards) t = t.replace(/\b(?:\d[ -]?){13,19}\b/g, m)
      if (o.emails) t = t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, m)
      if (o.urls) t = t.replace(/\bhttps?:\/\/\S+/g, m)
      if (o.phones) t = t.replace(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{2,5}(?:[\s.-]\d{2,5}){1,3}/g, (x) => (x.replace(/\D/g, "").length >= 7 ? m : x))
      for (const w of String(o.words).split(",").map((x) => x.trim()).filter(Boolean)) t = t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), m)
      return t
    },
  },

  "camel-case": caseTool("camel", "user first name\nhello_world-example"),
  "pascal-case": caseTool("pascal", "user first name\nhello_world-example"),
  "snake-case": caseTool("snake", "userFirstName\nHello World Example"),
  "kebab-case": caseTool("kebab", "userFirstName\nHello World Example"),
  "constant-case": caseTool("constant", "apiBaseUrl\nmax retry count"),
  "dot-case": caseTool("dot", "appConfigName\nuser first name"),
  "path-case": caseTool("path", "srcComponentsButton\nuser first name"),
  lowercase: caseTool("lower", "Hello WORLD, This Is TEXT."),
  uppercase: caseTool("upper", "Hello world, this is text."),
  "title-case": caseTool("title", "the lord of the rings: the return of the king"),
  "sentence-case": caseTool("sentence", "THIS IS SHOUTING. please calm down! ok?"),
}

export function shuffle<T>(a: T[]) {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

export default specs
