"use client"

import type { CanvasSpec, ImageSpec, Opt, SpecMap, TextSpec, Vals } from "../types"

/* ── Unicode "fonts" ─────────────────────────────────────────────────────── */
const EXC: Record<string, Record<string, number>> = {
  italic: { h: 0x210e },
  script: { B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b, e: 0x212f, g: 0x210a, o: 0x2134 },
  fraktur: { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 },
  double: { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 },
}
const MATH: Record<string, [number, number, number?]> = {
  bold: [0x1d400, 0x1d41a, 0x1d7ce], italic: [0x1d434, 0x1d44e], boldItalic: [0x1d468, 0x1d482], script: [0x1d49c, 0x1d4b6], boldScript: [0x1d4d0, 0x1d4ea],
  fraktur: [0x1d504, 0x1d51e], boldFraktur: [0x1d56c, 0x1d586], double: [0x1d538, 0x1d552, 0x1d7d8], sans: [0x1d5a0, 0x1d5ba, 0x1d7e2], sansBold: [0x1d5d4, 0x1d5ee, 0x1d7ec],
  sansItalic: [0x1d608, 0x1d622], sansBoldItalic: [0x1d63c, 0x1d656], mono: [0x1d670, 0x1d68a, 0x1d7f6],
}
function mathStyle(s: string, style: string) {
  const [U, L, D] = MATH[style]
  const ex = EXC[style] ?? {}
  return [...s].map((c) => {
    if (ex[c]) return String.fromCodePoint(ex[c])
    const k = c.charCodeAt(0)
    if (c.length === 1 && k >= 65 && k <= 90) return String.fromCodePoint(U + k - 65)
    if (c.length === 1 && k >= 97 && k <= 122) return String.fromCodePoint(L + k - 97)
    if (D && c.length === 1 && k >= 48 && k <= 57) return String.fromCodePoint(D + k - 48)
    return c
  }).join("")
}
const SMALL = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ"
const smallCaps = (s: string) => s.replace(/[a-z]/gi, (c) => SMALL[c.toLowerCase().charCodeAt(0) - 97])
const circled = (s: string) => s.replace(/[A-Za-z0-9]/g, (c) => { const k = c.charCodeAt(0); return String.fromCodePoint(k <= 57 ? (k === 48 ? 0x24ea : 0x2460 + k - 49) : k <= 90 ? 0x24b6 + k - 65 : 0x24d0 + k - 97) })
const negCircled = (s: string) => s.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f150 + c.charCodeAt(0) - 65))
const squared = (s: string) => s.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f130 + c.charCodeAt(0) - 65))
const negSquared = (s: string) => s.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f170 + c.charCodeAt(0) - 65))
const wide = (s: string) => s.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replace(/ /g, "　")
const comb = (mark: string) => (s: string) => [...s].map((c) => (c === " " || c === "\n" ? c : c + mark)).join("")
const UP: Record<string, string> = { a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ᴉ", j: "ɾ", k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d", q: "b", r: "ɹ", s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z", A: "∀", B: "ꓭ", C: "Ɔ", D: "ꓷ", E: "Ǝ", F: "Ⅎ", G: "⅁", H: "H", I: "I", J: "ſ", K: "ꓘ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ", Q: "Ό", R: "ꓤ", S: "S", T: "⊥", U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z", "1": "Ɩ", "2": "ᄅ", "3": "Ɛ", "4": "ㄣ", "5": "ϛ", "6": "9", "7": "ㄥ", "8": "8", "9": "6", "0": "0", ".": "˙", ",": "'", "'": ",", '"': "„", "?": "¿", "!": "¡", "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "&": "⅋", _: "‾", ";": "؛" }
const upsideDown = (s: string) => [...s].reverse().map((c) => UP[c] ?? c).join("")
const mirror = (s: string) => [...s].reverse().join("")

const STYLES: [string, (s: string) => string][] = [
  ["Bold", (s) => mathStyle(s, "bold")], ["Italic", (s) => mathStyle(s, "italic")], ["Bold italic", (s) => mathStyle(s, "boldItalic")],
  ["Sans bold", (s) => mathStyle(s, "sansBold")], ["Sans italic", (s) => mathStyle(s, "sansItalic")], ["Sans bold italic", (s) => mathStyle(s, "sansBoldItalic")], ["Sans", (s) => mathStyle(s, "sans")],
  ["Script", (s) => mathStyle(s, "script")], ["Bold script", (s) => mathStyle(s, "boldScript")], ["Fraktur", (s) => mathStyle(s, "fraktur")], ["Bold fraktur", (s) => mathStyle(s, "boldFraktur")],
  ["Double-struck", (s) => mathStyle(s, "double")], ["Monospace", (s) => mathStyle(s, "mono")], ["Small caps", smallCaps], ["Circled", circled], ["Negative circled", negCircled], ["Squared", squared], ["Negative squared", negSquared],
  ["Full width", wide], ["Strikethrough", comb("̶")], ["Underline", comb("̲")], ["Double underline", comb("̳")], ["Slash through", comb("̸")], ["Upside down", upsideDown], ["Mirrored", mirror],
]
const allStyles = (s: string) => STYLES.map(([n, f]) => `${n}\n${f(s)}`).join("\n\n")
const one = (f: (s: string) => string, sample = "Make your bio stand out"): TextSpec => ({ type: "text", mono: false, sample, run: (s) => f(s) })

/* ── canvas helpers ──────────────────────────────────────────────────────── */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = []
  for (const para of text.split("\n")) {
    let line = ""
    for (const w of para.split(/\s+/)) {
      const t = line ? `${line} ${w}` : w
      if (ctx.measureText(t).width > maxW && line) {
        out.push(line)
        line = w
      } else line = t
    }
    out.push(line)
  }
  return out
}
/** Largest font size (<= max) where text fits in box. Returns lines and size. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, maxH: number, max: number, lh = 1.15) {
  for (let px = max; px > 10; px -= 2) {
    ctx.font = font(px)
    const lines = wrapLines(ctx, text, maxW)
    if (lines.length * px * lh <= maxH && lines.every((l) => ctx.measureText(l).width <= maxW)) return { lines, px }
  }
  ctx.font = font(12)
  return { lines: wrapLines(ctx, text, maxW), px: 12 }
}
function cover(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height)
  const iw = img.width * s
  const ih = img.height * s
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih)
}
const SANS = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
const SERIF = "Georgia, 'Times New Roman', serif"
const THEMES: Record<string, [string, string, string, string]> = {
  // bg1, bg2, text, accent
  cream: ["#f6f1e7", "#efe6d4", "#1c1917", "#b45309"],
  ink: ["#0c0a09", "#292524", "#fafaf9", "#fbbf24"],
  ocean: ["#0f172a", "#1e3a8a", "#f8fafc", "#38bdf8"],
  sunset: ["#f97316", "#db2777", "#ffffff", "#fde68a"],
  forest: ["#052e16", "#166534", "#f0fdf4", "#86efac"],
  grape: ["#2e1065", "#7c3aed", "#faf5ff", "#f0abfc"],
  mint: ["#ecfdf5", "#d1fae5", "#064e3b", "#059669"],
  mono: ["#ffffff", "#f4f4f5", "#09090b", "#09090b"],
}
const themeOpt: Opt = { key: "theme", label: "Theme", type: "select", def: "cream", choices: Object.keys(THEMES) }

type CardCfg = { w: number; h: number; title: string; sub?: string; kicker?: string; handle?: string; layout?: "left" | "center" }
function cardOpts(c: CardCfg): Opt[] {
  return [
    { key: "title", label: "Headline", type: "textarea", def: c.title },
    { key: "sub", label: "Subtext", type: "textarea", def: c.sub ?? "" },
    { key: "kicker", label: "Small label", type: "text", def: c.kicker ?? "" },
    { key: "handle", label: "Handle / URL", type: "text", def: c.handle ?? "dhruvagrawat.com" },
    themeOpt,
    { key: "layout", label: "Layout", type: "select", def: c.layout ?? "left", choices: [["left", "Left aligned"], ["center", "Centred"]] },
    { key: "font", label: "Headline font", type: "select", def: "serif", choices: [["serif", "Serif"], ["sans", "Sans"]] },
    { key: "img", label: "Image placement", type: "select", def: "bg", choices: [["bg", "Background (darkened)"], ["side", "Right side"], ["none", "Ignore image"]] },
    { key: "deco", label: "Decorative shapes", type: "bool", def: true },
  ]
}
function card(c: CardCfg): CanvasSpec {
  return {
    type: "canvas",
    image: "optional",
    opts: cardOpts(c),
    size: () => [c.w, c.h],
    draw: (ctx, o, img) => drawCard(ctx, c.w, c.h, o, img),
  }
}
function drawCard(ctx: CanvasRenderingContext2D, W: number, H: number, o: Vals, img?: HTMLImageElement) {
  const [b1, b2, fg0, ac] = THEMES[o.theme] ?? THEMES.cream
  let fg = fg0
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, b1)
  g.addColorStop(1, b2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const u = Math.min(W, H) / 100
  let textW = W
  if (img && o.img === "bg") {
    cover(ctx, img, 0, 0, W, H)
    const sh = ctx.createLinearGradient(0, 0, 0, H)
    sh.addColorStop(0, "rgba(0,0,0,.35)")
    sh.addColorStop(1, "rgba(0,0,0,.8)")
    ctx.fillStyle = sh
    ctx.fillRect(0, 0, W, H)
    fg = "#ffffff"
  } else if (img && o.img === "side" && W >= H) {
    const iw = W * 0.42
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(W - iw - 5 * u, 5 * u, iw, H - 10 * u, 3 * u)
    ctx.clip()
    cover(ctx, img, W - iw - 5 * u, 5 * u, iw, H - 10 * u)
    ctx.restore()
    textW = W - iw - 5 * u
  } else if (o.deco) {
    ctx.globalAlpha = 0.14
    ctx.fillStyle = ac
    ctx.beginPath()
    ctx.arc(W * 0.92, H * 0.12, Math.min(W, H) * 0.35, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(W * 0.05, H * 1.02, Math.min(W, H) * 0.25, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  const pad = 8 * u
  const center = o.layout === "center"
  ctx.textAlign = center ? "center" : "left"
  ctx.textBaseline = "top"
  const x = center ? textW / 2 : pad
  const maxW = textW - pad * 2
  let y = pad
  if (o.kicker) {
    ctx.font = `600 ${3.2 * u}px ui-monospace, Menlo, monospace`
    ctx.fillStyle = ac
    ctx.fillText(o.kicker.toUpperCase().split("").join(String.fromCharCode(8202)), x, y)
    y += 7 * u
  }
  const footer = o.handle ? 9 * u : 0
  ctx.font = `${3.6 * u}px ${SANS}`
  const subLines = o.sub ? wrapLines(ctx, o.sub, maxW) : []
  const subH = subLines.length * 3.6 * u * 1.4
  const font = (px: number) => (o.font === "sans" ? `800 ${px}px ${SANS}` : `500 ${px}px ${SERIF}`)
  const { lines, px } = fit(ctx, o.title || " ", font, maxW, H - y - pad - footer - subH - 4 * u, 16 * u, 1.1)
  const blockH = lines.length * px * 1.1 + (subLines.length ? subH + 3 * u : 0)
  y = Math.max(y, (H - footer - blockH) / 2 + (o.kicker ? 2 * u : 0))
  ctx.fillStyle = fg
  ctx.font = font(px)
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * px * 1.1))
  y += lines.length * px * 1.1 + 3 * u
  ctx.font = `${3.6 * u}px ${SANS}`
  ctx.globalAlpha = 0.75
  subLines.forEach((l, i) => ctx.fillText(l, x, y + i * 3.6 * u * 1.4))
  ctx.globalAlpha = 1
  if (o.handle) {
    ctx.font = `600 ${3 * u}px ${SANS}`
    ctx.fillStyle = fg
    ctx.globalAlpha = 0.85
    ctx.textBaseline = "bottom"
    if (!center) {
      ctx.fillStyle = ac
      ctx.fillRect(pad, H - pad - 3.6 * u, 1.2 * u, 3.6 * u)
      ctx.fillStyle = fg
      ctx.fillText(o.handle, pad + 2.6 * u, H - pad)
    } else ctx.fillText(o.handle, x, H - pad)
    ctx.globalAlpha = 1
  }
}

/* ── code to image ───────────────────────────────────────────────────────── */
const KW = /\b(const|let|var|function|return|if|else|for|while|import|from|export|default|class|new|async|await|try|catch|throw|type|interface|extends|def|print|in|of|true|false|null|undefined|None|True|False|self|this|public|private|static|void|int|string|fn|pub|use|struct|impl|match|package|func|go|select|where|and|or|not)\b/
const CODE_THEMES: Record<string, Record<string, string>> = {
  midnight: { bg: "#0d1117", fg: "#e6edf3", kw: "#ff7b72", str: "#a5d6ff", num: "#79c0ff", com: "#8b949e", fn: "#d2a8ff", bar: "#161b22" },
  paper: { bg: "#fbf8f1", fg: "#292524", kw: "#b91c1c", str: "#15803d", num: "#1d4ed8", com: "#a8a29e", fn: "#7c3aed", bar: "#f1ece1" },
  dracula: { bg: "#282a36", fg: "#f8f8f2", kw: "#ff79c6", str: "#f1fa8c", num: "#bd93f9", com: "#6272a4", fn: "#50fa7b", bar: "#21222c" },
  nord: { bg: "#2e3440", fg: "#d8dee9", kw: "#81a1c1", str: "#a3be8c", num: "#b48ead", com: "#616e88", fn: "#88c0d0", bar: "#3b4252" },
}
function tokens(line: string): [string, string][] {
  const out: [string, string][] = []
  const re = /(\/\/.*|#.*|--.*)|("(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)|(\s+)|(.)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(line))) {
    if (m[1]) out.push([m[1], "com"])
    else if (m[2]) out.push([m[2], "str"])
    else if (m[3]) out.push([m[3], "num"])
    else if (m[4]) out.push([m[4], KW.test(m[4]) ? "kw" : "fn"])
    else if (m[5]) out.push([m[5], KW.test(m[5]) ? "kw" : "fg"])
    else out.push([m[0], "fg"])
  }
  return out
}
const codeImage: CanvasSpec = {
  type: "canvas",
  fileName: "code.png",
  opts: [
    { key: "code", label: "Code", type: "textarea", def: `async function getUser(id: string) {\n  // fetch a user and cache it\n  const res = await fetch(\`/api/users/\${id}\`)\n  if (!res.ok) throw new Error("Not found")\n  return res.json()\n}` },
    { key: "theme", label: "Theme", type: "select", def: "midnight", choices: Object.keys(CODE_THEMES) },
    { key: "bg", label: "Backdrop", type: "select", def: "sunset", choices: [["sunset", "Sunset"], ["ocean", "Ocean"], ["grape", "Grape"], ["mint", "Mint"], ["cream", "Cream"], ["none", "None (transparent)"]] },
    { key: "title", label: "File name", type: "text", def: "user.ts" },
    { key: "nums", label: "Line numbers", type: "bool", def: true },
    { key: "size", label: "Font size", type: "range", def: 22, min: 14, max: 36 },
    { key: "pad", label: "Padding", type: "range", def: 64, min: 0, max: 128 },
  ],
  size: (o) => {
    const lines = String(o.code).split("\n")
    const longest = Math.max(20, ...lines.map((l) => l.replace(/\t/g, "  ").length))
    const cw = o.size * 0.6
    const w = longest * cw + (o.nums ? cw * 4 : 0) + 64 + o.pad * 2
    const h = lines.length * o.size * 1.55 + 56 + 48 + o.pad * 2
    return [Math.round(Math.max(480, w)), Math.round(h)]
  },
  draw: (ctx, o) => {
    const [W, H] = [ctx.canvas.width, ctx.canvas.height]
    const t = CODE_THEMES[o.theme]
    if (o.bg !== "none") {
      const [a, b] = THEMES[o.bg] ?? THEMES.sunset
      const g = ctx.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, a)
      g.addColorStop(1, b)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    const p = o.pad
    ctx.save()
    ctx.shadowColor = "rgba(0,0,0,.35)"
    ctx.shadowBlur = p ? 40 : 0
    ctx.shadowOffsetY = p ? 16 : 0
    ctx.fillStyle = t.bg
    ctx.beginPath()
    ctx.roundRect(p, p, W - 2 * p, H - 2 * p, 14)
    ctx.fill()
    ctx.restore()
    ;["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(p + 24 + i * 22, p + 26, 7, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.fillStyle = t.com
    ctx.font = `14px ${SANS}`
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(o.title, W / 2, p + 26)
    ctx.textAlign = "left"
    ctx.textBaseline = "top"
    ctx.font = `${o.size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`
    const cw = ctx.measureText("M").width
    String(o.code).split("\n").forEach((line, i) => {
      const y = p + 56 + 12 + i * o.size * 1.55
      let x = p + 32
      if (o.nums) {
        ctx.fillStyle = t.com
        ctx.globalAlpha = 0.6
        ctx.textAlign = "right"
        ctx.fillText(String(i + 1), x + cw * 2.5, y)
        ctx.textAlign = "left"
        ctx.globalAlpha = 1
        x += cw * 4
      }
      for (const [tok, kind] of tokens(line.replace(/\t/g, "  "))) {
        ctx.fillStyle = t[kind] ?? t.fg
        ctx.fillText(tok, x, y)
        x += ctx.measureText(tok).width
      }
    })
  },
}

/* ── platform image presets ──────────────────────────────────────────────── */
const SIZES: Record<string, [number, number]> = {
  "Instagram post (square)": [1080, 1080], "Instagram portrait": [1080, 1350], "Instagram story / Reel": [1080, 1920], "X / Twitter post": [1600, 900], "X header": [1500, 500],
  "LinkedIn post": [1200, 627], "LinkedIn banner": [1584, 396], "Facebook post": [1200, 630], "Facebook cover": [1640, 624], "YouTube thumbnail": [1280, 720], "YouTube banner": [2560, 1440],
  "Pinterest pin": [1000, 1500], "Open Graph": [1200, 630], "TikTok": [1080, 1920], "WhatsApp status": [1080, 1920],
}
const resizer: ImageSpec = {
  type: "image",
  multi: true,
  opts: [
    { key: "size", label: "Platform", type: "select", def: "Instagram post (square)", choices: Object.keys(SIZES) },
    { key: "fit", label: "Fit", type: "select", def: "cover", choices: [["cover", "Fill and crop"], ["blur", "Fit with blurred background"], ["pad", "Fit with colour bars"]] },
    { key: "color", label: "Bar colour", type: "color", def: "#ffffff" },
  ],
  format: () => "image/jpeg",
  quality: () => 0.92,
  rename: (n, o) => `${n.replace(/\.[^.]+$/, "")}-${SIZES[o.size].join("x")}.jpg`,
  run: (src, o) => {
    const [W, H] = SIZES[o.size]
    const c = document.createElement("canvas")
    c.width = W
    c.height = H
    const ctx = c.getContext("2d")!
    if (o.fit === "cover") cover(ctx, src, 0, 0, W, H)
    else {
      if (o.fit === "blur") {
        ctx.filter = "blur(40px) brightness(.8)"
        cover(ctx, src, -60, -60, W + 120, H + 120)
        ctx.filter = "none"
      } else {
        ctx.fillStyle = o.color
        ctx.fillRect(0, 0, W, H)
      }
      const s = Math.min(W / src.width, H / src.height)
      ctx.drawImage(src, (W - src.width * s) / 2, (H - src.height * s) / 2, src.width * s, src.height * s)
    }
    return c
  },
}

const meme: CanvasSpec = {
  type: "canvas",
  image: "required",
  fileName: "meme.png",
  opts: [
    { key: "top", label: "Top text", type: "text", def: "When the build passes" },
    { key: "bottom", label: "Bottom text", type: "text", def: "on the first try" },
    { key: "size", label: "Text size", type: "range", def: 10, min: 5, max: 18, suffix: "%" },
    { key: "color", label: "Text colour", type: "color", def: "#ffffff" },
    { key: "upper", label: "ALL CAPS", type: "bool", def: true },
  ],
  size: () => [1080, 1080],
  draw: (ctx, o, img) => {
    const W = 1080
    let H = 1080
    if (img) {
      H = Math.round((img.height / img.width) * W)
      ctx.canvas.height = H
      ctx.drawImage(img, 0, 0, W, H)
    } else {
      ctx.fillStyle = "#222"
      ctx.fillRect(0, 0, W, H)
    }
    const px = (W * o.size) / 100
    ctx.font = `900 ${px}px Impact, "Arial Black", "Helvetica Neue", sans-serif`
    ctx.textAlign = "center"
    ctx.lineJoin = "round"
    ctx.lineWidth = px / 7
    ctx.strokeStyle = "#000"
    ctx.fillStyle = o.color
    const draw = (t: string, top: boolean) => {
      const lines = wrapLines(ctx, o.upper ? t.toUpperCase() : t, W * 0.92)
      lines.forEach((l, i) => {
        const y = top ? px * 0.2 + (i + 1) * px : H - px * 0.3 - (lines.length - 1 - i) * px
        ctx.textBaseline = "alphabetic"
        ctx.strokeText(l, W / 2, y)
        ctx.fillText(l, W / 2, y)
      })
    }
    if (o.top) draw(o.top, true)
    if (o.bottom) draw(o.bottom, false)
  },
}

const profile: CanvasSpec = {
  type: "canvas",
  image: "required",
  fileName: "profile-picture.png",
  opts: [
    { key: "shape", label: "Shape", type: "select", def: "circle", choices: [["circle", "Circle"], ["rounded", "Rounded square"], ["square", "Square"]] },
    { key: "bg", label: "Background", type: "select", def: "grad", choices: [["grad", "Gradient"], ["solid", "Solid colour"], ["photo", "Photo fills it"]] },
    { key: "c1", label: "Colour 1", type: "color", def: "#f97316" },
    { key: "c2", label: "Colour 2", type: "color", def: "#db2777" },
    { key: "zoom", label: "Photo size", type: "range", def: 84, min: 40, max: 100, suffix: "%" },
    { key: "ring", label: "Ring width", type: "range", def: 0, min: 0, max: 40 },
    { key: "ringc", label: "Ring colour", type: "color", def: "#ffffff" },
  ],
  size: () => [1000, 1000],
  draw: (ctx, o, img) => {
    const S = 1000
    ctx.save()
    ctx.beginPath()
    if (o.shape === "circle") ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2)
    else ctx.roundRect(0, 0, S, S, o.shape === "rounded" ? S * 0.18 : 0)
    ctx.clip()
    if (o.bg === "grad") {
      const g = ctx.createLinearGradient(0, 0, S, S)
      g.addColorStop(0, o.c1)
      g.addColorStop(1, o.c2)
      ctx.fillStyle = g
    } else ctx.fillStyle = o.c1
    ctx.fillRect(0, 0, S, S)
    if (img) {
      if (o.bg === "photo") cover(ctx, img, 0, 0, S, S)
      else {
        const d = (S * o.zoom) / 100
        ctx.save()
        ctx.beginPath()
        if (o.shape === "circle") ctx.arc(S / 2, S / 2, d / 2, 0, Math.PI * 2)
        else ctx.roundRect((S - d) / 2, (S - d) / 2, d, d, o.shape === "rounded" ? d * 0.16 : 0)
        ctx.clip()
        cover(ctx, img, (S - d) / 2, (S - d) / 2, d, d)
        ctx.restore()
      }
    }
    ctx.restore()
    if (o.ring) {
      ctx.strokeStyle = o.ringc
      ctx.lineWidth = o.ring
      ctx.beginPath()
      if (o.shape === "circle") ctx.arc(S / 2, S / 2, S / 2 - o.ring / 2, 0, Math.PI * 2)
      else ctx.roundRect(o.ring / 2, o.ring / 2, S - o.ring, S - o.ring, o.shape === "rounded" ? S * 0.18 : 0)
      ctx.stroke()
    }
  },
}

const thumb: CanvasSpec = {
  type: "canvas",
  image: "optional",
  fileName: "youtube-thumbnail.png",
  opts: [
    { key: "title", label: "Big text", type: "textarea", def: "I built 500 tools in a weekend" },
    { key: "tag", label: "Badge", type: "text", def: "NEW" },
    { key: "color", label: "Text colour", type: "color", def: "#ffffff" },
    { key: "hl", label: "Highlight colour", type: "color", def: "#facc15" },
    { key: "bg1", label: "Background 1", type: "color", def: "#dc2626" },
    { key: "bg2", label: "Background 2", type: "color", def: "#1e1b4b" },
    { key: "side", label: "Text side", type: "select", def: "left", choices: ["left", "right"] },
  ],
  size: () => [1280, 720],
  draw: (ctx, o, img) => {
    const [W, H] = [1280, 720]
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, o.bg1)
    g.addColorStop(1, o.bg2)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    if (img) {
      ctx.save()
      const x0 = o.side === "left" ? W * 0.45 : 0
      cover(ctx, img, x0, 0, W * 0.55, H)
      const sh = ctx.createLinearGradient(o.side === "left" ? x0 : W * 0.55, 0, o.side === "left" ? x0 + 200 : W * 0.55 - 200, 0)
      sh.addColorStop(0, "rgba(0,0,0,0)")
      sh.addColorStop(1, "rgba(0,0,0,0)")
      ctx.restore()
    }
    const words = String(o.title).toUpperCase()
    const maxW = W * 0.52
    const x = o.side === "left" ? 60 : W - 60 - maxW
    const { lines, px } = fit(ctx, words, (p) => `900 ${p}px Impact, "Arial Black", ${SANS}`, maxW, H - 160, 150, 1.0)
    ctx.textBaseline = "top"
    ctx.textAlign = "left"
    ctx.lineJoin = "round"
    let y = (H - lines.length * px) / 2
    lines.forEach((l, i) => {
      ctx.font = `900 ${px}px Impact, "Arial Black", ${SANS}`
      ctx.lineWidth = px / 6
      ctx.strokeStyle = "#000"
      ctx.strokeText(l, x, y)
      ctx.fillStyle = i === lines.length - 1 ? o.hl : o.color
      ctx.fillText(l, x, y)
      y += px
    })
    if (o.tag) {
      ctx.font = `900 44px ${SANS}`
      const w = ctx.measureText(o.tag).width + 40
      ctx.fillStyle = o.hl
      ctx.save()
      ctx.translate(o.side === "left" ? 60 : W - 60 - w, 40)
      ctx.rotate(-0.04)
      ctx.beginPath()
      ctx.roundRect(0, 0, w, 64, 10)
      ctx.fill()
      ctx.fillStyle = "#000"
      ctx.fillText(o.tag, 20, 10)
      ctx.restore()
    }
  },
}

/* ── text helpers ────────────────────────────────────────────────────────── */
const LIMITS: [string, number][] = [["X / Twitter", 280], ["Bluesky", 300], ["Threads", 500], ["Mastodon", 500], ["Instagram caption", 2200], ["TikTok caption", 2200], ["LinkedIn post", 3000], ["YouTube title", 100], ["YouTube description", 5000], ["Facebook post", 63206], ["Pinterest description", 500], ["SMS (1 segment)", 160]]
const graphemes = (s: string) => {
  try {
    return [...new (Intl as any).Segmenter(undefined, { granularity: "grapheme" }).segment(s)].length
  } catch {
    return [...s].length
  }
}
const xLength = (s: string) => {
  const urls = s.match(/https?:\/\/\S+/g) ?? []
  let t = s
  for (const u of urls) t = t.replace(u, "")
  let n = urls.length * 23
  for (const ch of t) n += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|\p{Extended_Pictographic}/u.test(ch) ? 2 : 1
  return n
}

const specs: SpecMap = {
  "fancy-text-generator": { type: "text", mono: false, sample: "Dhruv builds things", run: allStyles },
  "bold-text-generator": { type: "text", mono: false, sample: "Make your bio stand out", opts: [{ key: "s", label: "Style", type: "select", def: "bold", choices: [["bold", "Serif bold"], ["sansBold", "Sans bold"], ["boldItalic", "Bold italic"], ["sansBoldItalic", "Sans bold italic"], ["boldScript", "Bold script"], ["boldFraktur", "Bold fraktur"]] }], run: (s, o) => mathStyle(s, o.s) },
  "italic-text-generator": { type: "text", mono: false, sample: "a little emphasis goes a long way", opts: [{ key: "s", label: "Style", type: "select", def: "italic", choices: [["italic", "Serif italic"], ["sansItalic", "Sans italic"], ["boldItalic", "Bold italic"], ["sansBoldItalic", "Sans bold italic"]] }], run: (s, o) => mathStyle(s, o.s) },
  "cursive-text-generator": { type: "text", mono: false, sample: "Good vibes only", opts: [{ key: "s", label: "Style", type: "select", def: "script", choices: [["script", "Script"], ["boldScript", "Bold script"]] }], run: (s, o) => mathStyle(s, o.s) },
  "strikethrough-text": { type: "text", mono: false, sample: "old price ₹999", opts: [{ key: "m", label: "Line", type: "select", def: "̶", choices: [["̶", "Strikethrough"], ["̵", "Short stroke"], ["̸", "Slash"], ["̲", "Underline"], ["̳", "Double underline"], ["̅", "Overline"]] }], run: (s, o) => comb(o.m)(s) },
  "upside-down-text": one(upsideDown, "Hello, world!"),
  "small-caps-text": one(smallCaps, "Quietly confident"),
  "bubble-text": { type: "text", mono: false, sample: "Bubble 123", opts: [{ key: "s", label: "Style", type: "select", def: "c", choices: [["c", "Circled"], ["n", "Filled circles"], ["q", "Squares"], ["nq", "Filled squares"]] }], run: (s, o) => (o.s === "c" ? circled : o.s === "n" ? negCircled : o.s === "q" ? squared : negSquared)(s) },
  "extract-hashtags": { type: "text", sample: "Loving the new #NextJS release! #webdev #react #nextjs and #WebDev again", opts: [{ key: "dedupe", label: "Remove duplicates (ignoring case)", type: "bool", def: true }, { key: "hash", label: "Keep the #", type: "bool", def: true }, { key: "sep", label: "Output", type: "select", def: "\n", choices: [["\n", "One per line"], [" ", "Space separated"], [", ", "Comma separated"]] }], run: (s, o) => {
    const seen = new Set<string>()
    const tags = (s.match(/#[\p{L}\p{N}_]+/gu) ?? []).filter((t) => (o.dedupe ? (seen.has(t.toLowerCase()) ? false : (seen.add(t.toLowerCase()), true)) : true))
    return tags.map((t) => (o.hash ? t : t.slice(1))).join(o.sep)
  } },
  "extract-mentions": { type: "text", sample: "Thanks @vercel and @nextjs for the launch, cc @Dhruv_A and @vercel", opts: [{ key: "dedupe", label: "Remove duplicates", type: "bool", def: true }, { key: "at", label: "Keep the @", type: "bool", def: true }], run: (s, o) => {
    const seen = new Set<string>()
    return (s.match(/(?<![\w.])@[A-Za-z0-9_.]+[A-Za-z0-9_]/g) ?? []).filter((t) => (o.dedupe ? (seen.has(t.toLowerCase()) ? false : (seen.add(t.toLowerCase()), true)) : true)).map((t) => (o.at ? t : t.slice(1))).join("\n")
  } },
  "hashtag-formatter": { type: "text", sample: "travel photography, golden hour, india travel, wanderlust, travel photography", opts: [{ key: "case", label: "Style", type: "select", def: "camel", choices: [["camel", "#CamelCase"], ["lower", "#lowercase"], ["keep", "#Keep as typed"]] }, { key: "max", label: "Max tags", type: "number", def: 30, min: 1, max: 100 }, { key: "sep", label: "Separator", type: "select", def: " ", choices: [[" ", "Space"], ["\n", "New line"]] }, { key: "dots", label: "Add spacer dots above (Instagram)", type: "bool", def: false }], run: (s, o) => {
    const seen = new Set<string>()
    const tags = s.split(/[,\n#]+/).map((t) => t.trim()).filter(Boolean).map((t) => {
      const w = t.replace(/[^\p{L}\p{N}\s_]/gu, "").split(/\s+/).filter(Boolean)
      return "#" + (o.case === "camel" ? w.map((x) => x[0].toUpperCase() + x.slice(1)).join("") : o.case === "lower" ? w.join("").toLowerCase() : w.join(""))
    }).filter((t) => t.length > 1 && !seen.has(t.toLowerCase()) && (seen.add(t.toLowerCase()), true)).slice(0, o.max)
    return (o.dots ? ".\n.\n.\n.\n.\n" : "") + tags.join(o.sep)
  } },
  "caption-formatter": { type: "text", mono: false, sample: "Golden hour in Jaipur 🌅\n\n\nThe city turns pink for about ten minutes every evening.\n\n\nWorth the 5am alarm? Absolutely.\n\n#jaipur #travel", opts: [{ key: "blank", label: "Keep blank lines (Instagram strips them)", type: "bool", def: true }, { key: "trim", label: "Trim spaces at line ends", type: "bool", def: true }, { key: "collapse", label: "At most one blank line in a row", type: "bool", def: true }, { key: "tags", label: "Move hashtags to the end", type: "bool", def: false }], note: "Blank lines get an invisible braille-blank character so Instagram, LinkedIn and TikTok keep your spacing.", run: (s, o) => {
    let t = s.replace(/\r/g, "")
    let tags: string[] = []
    if (o.tags) {
      tags = t.match(/#[\p{L}\p{N}_]+/gu) ?? []
      t = t.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/[ \t]+$/gm, "")
    }
    if (o.trim) t = t.replace(/[ \t]+$/gm, "")
    if (o.collapse) t = t.replace(/\n{3,}/g, "\n\n")
    t = t.trim()
    if (tags.length) t += "\n\n" + [...new Set(tags)].join(" ")
    return o.blank ? t.replace(/\n(?=\n)/g, "\n⠀") : t
  } },
  "line-break-formatter": { type: "text", mono: false, sample: "First paragraph.\n\nSecond paragraph after a gap.\n\n\nThird one.", opts: [{ key: "char", label: "Invisible filler", type: "select", def: "⠀", choices: [["⠀", "Braille blank (best for Instagram)"], ["​", "Zero-width space"], ["ㅤ", "Hangul filler"]] }], note: "Paste the result straight into your caption or bio. The spacing survives.", run: (s, o) => s.replace(/\r/g, "").replace(/^[ \t]*$/gm, o.char) },
  "thread-splitter": { type: "text", mono: false, sample: "I rebuilt my personal site's tools section this weekend. Everything runs in the browser, which means no servers, no uploads, and no waiting. Here's what I learned along the way. First, a single shared runner for every tool type keeps the code tiny. Each tool is a small spec, not a page. Second, lazy loading each category means the first visit stays fast even with hundreds of tools. Third, writing honest descriptions takes longer than writing the code. Would I do it again? Absolutely.", opts: [{ key: "max", label: "Characters per post", type: "select", def: "280", choices: [["280", "280 (X)"], ["300", "300 (Bluesky)"], ["500", "500 (Threads, Mastodon)"]] }, { key: "num", label: "Numbering", type: "select", def: "slash", choices: [["slash", "1/5"], ["emoji", "🧵 1/5"], ["none", "None"]] }], run: (s, o) => {
    const max = +o.max
    const words = s.trim().split(/(?<=[.!?])\s+|\s+/)
    const reserve = o.num === "none" ? 0 : o.num === "emoji" ? 10 : 7
    const posts: string[] = []
    let cur = ""
    for (const w of s.trim().split(/\s+/)) {
      if (xLength(cur ? cur + " " + w : w) > max - reserve && cur) {
        posts.push(cur)
        cur = w
      } else cur = cur ? cur + " " + w : w
    }
    if (cur) posts.push(cur)
    void words
    return posts.map((p, i) => (o.num === "none" ? p : `${p} ${o.num === "emoji" && i === 0 ? "🧵 " : ""}${i + 1}/${posts.length}`)).join("\n\n———\n\n")
  } },
  "social-character-counter": { type: "stats", sample: "Shipping 500+ browser-only tools today 🚀 No sign-up, nothing uploaded. https://dhruvagrawat.com/tools", run: (s) => {
    const g = graphemes(s)
    const x = xLength(s)
    return {
      stats: [{ label: "Characters", value: g, big: true }, { label: "X count (links = 23)", value: x }, { label: "Words", value: (s.match(/\S+/g) ?? []).length }, { label: "Hashtags", value: (s.match(/#[\p{L}\p{N}_]+/gu) ?? []).length }],
      table: { head: ["Platform", "Limit", "Left"], rows: LIMITS.map(([p, l]) => { const used = p.startsWith("X") ? x : g; return [p, l.toLocaleString(), used > l ? `✕ ${(used - l).toLocaleString()} over` : (l - used).toLocaleString()] }) },
    }
  } },

  "og-image-maker": card({ w: 1200, h: 630, title: "Hundreds of free tools that run in your browser", sub: "Nothing uploaded. No sign-up. Just open and use.", kicker: "dhruvagrawat.com / tools" }),
  "social-image-maker": { ...card({ w: 1080, h: 1080, title: "Your words, beautifully set", sub: "Pick a size, a theme and go.", kicker: "Quote of the day" }), opts: [{ key: "size", label: "Size", type: "select", def: "Instagram post (square)", choices: Object.keys(SIZES) }, ...cardOpts({ w: 0, h: 0, title: "Your words, beautifully set", sub: "Pick a size, a theme and go.", kicker: "Quote of the day" })], size: (o) => SIZES[o.size] ?? [1080, 1080], draw: (ctx, o, img) => drawCard(ctx, ...(SIZES[o.size] ?? [1080, 1080]), o, img) },
  "instagram-post-image": card({ w: 1080, h: 1350, title: "Small habits, big results", sub: "Three things I changed this year →", kicker: "Thread", layout: "left" }),
  "instagram-story-image": card({ w: 1080, h: 1920, title: "New post is live", sub: "Tap the link to read it", kicker: "Story", layout: "center" }),
  "x-post-image": card({ w: 1600, h: 900, title: "Ship small, ship often.", sub: "Notes from a year of side projects", kicker: "Lesson #12" }),
  "x-header-image": card({ w: 1500, h: 500, title: "Designer & developer building useful little things", kicker: "Hello 👋", layout: "left" }),
  "linkedin-post-image": card({ w: 1200, h: 627, title: "We're hiring a frontend engineer", sub: "Remote · Full time · React & TypeScript", kicker: "Join us" }),
  "linkedin-banner-image": card({ w: 1584, h: 396, title: "Building calm software for busy people", kicker: "Product engineer", layout: "left" }),
  "youtube-banner-image": card({ w: 2560, h: 1440, title: "New videos every Friday", sub: "Code, design and the stuff in between", kicker: "Subscribe", layout: "center" }),
  "youtube-thumbnail-image": thumb,
  "social-image-resizer": resizer,
  "meme-generator": meme,
  "profile-picture-maker": profile,
  "code-to-image": codeImage,
}

export default specs
