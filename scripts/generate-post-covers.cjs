// Run from a folder with playwright-core installed: SKIP=slug,slug node generate-post-covers.cjs <site-root>
// Generate 1200x675 cover images for blog posts / articles without one.
// node covers.cjs <site-root>   → writes public/writing/<slug>.webp and prints JSON of {file, slug}
const { chromium } = require("playwright-core")
const fs = require("fs")
const path = require("path")
const { execFileSync } = require("child_process")
const root = process.argv[2]
const outDir = path.join(root, "public/writing")
fs.mkdirSync(outDir, { recursive: true })

const files = [
  ...fs.readdirSync(path.join(root, "content/blogs/posts")).map((f) => ["blog", path.join(root, "content/blogs/posts", f)]),
  ...fs.readdirSync(path.join(root, "content/articles/posts")).map((f) => ["article", path.join(root, "content/articles/posts", f)]),
  ["blog", path.join(root, "content/blogs/getting-started-with-nextjs/index.tsx")],
  ["article", path.join(root, "content/articles/building-scalable-apis/index.tsx")],
].filter(([, f]) => !f.endsWith("/index.ts"))

const SKIP = new Set((process.env.SKIP || "").split(",").filter(Boolean))
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const ICONS = {
  // lucide-style strokes
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  rupee: '<path d="M6 3h12"/><path d="M6 8h12"/><path d="m6 13 8.5 8"/><path d="M6 13h3"/><path d="M9 13c6.667 0 6.667-10 0-10"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  bug: '<path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
  server: '<rect width="20" height="8" x="2" y="2" rx="2"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 6h.01"/><path d="M6 18h.01"/>',
}
function iconFor(slug, cat) {
  if (/vulnerab|security|secure/.test(slug)) return slug.includes("vulnerab") ? "bug" : "shield"
  if (/passkey|password/.test(slug)) return "key"
  if (/pricing/.test(slug)) return "rupee"
  if (/contract/.test(slug)) return "file"
  if (/agency/.test(slug)) return "briefcase"
  if (/api/.test(slug)) return "server"
  return "file"
}
const HUES = { Linux: 200, "Arch Linux": 205, Hyprland: 260, Tools: 160, Security: 10, Agency: 45, Engineering: 190, "Build log": 175, Travel: 140, "Web Development": 230 }

function parse(kind, file) {
  const src = fs.readFileSync(file, "utf8")
  const get = (k) => src.match(new RegExp(`${k}:\\s*"((?:[^"\\\\]|\\\\.)*)"`))?.[1]
  const slug = get("slug") || path.basename(path.dirname(file))
  const title = get("title")
  const category = get("category") || (kind === "blog" ? "Blog" : "Article")
  const hasCover = /coverImage:\s*"(?!\/placeholder)/.test(src)
  // first fenced code block in the body (fences are escaped in template literals)
  const fence = src.match(/\\`\\`\\`([a-z]*)\n([\s\S]*?)\\`\\`\\`/)
  let code = null
  if (fence) {
    code = fence[2].replace(/\\`/g, "`").replace(/\\\$/g, "$").replace(/\\\\/g, "\\").split("\n").filter((l) => l.trim()).slice(0, 9)
  }
  return { kind, file, slug, title, category, hasCover, code, lang: fence?.[1] || "" }
}

function html(p) {
  const hue = HUES[p.category] ?? ([...p.slug].reduce((a, c) => a + c.charCodeAt(0), 0) % 360)
  const accent = `oklch(0.78 0.12 ${hue})`
  const right = p.code
    ? `<div class="term"><div class="bar"><i></i><i></i><i></i><span>${esc(p.lang === "bash" || p.lang === "sh" || !p.lang ? "~/terminal" : p.lang)}</span></div><pre>${p.code
        .map((line) => { let l = line
          l = l.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F]\s?/gu, "")
          const t = esc(l.length > 46 ? l.slice(0, 45) + "…" : l)
          if (/^\s*(#|\/\/)/.test(l)) return `<span class="c">${t}</span>`
          if (/^\s*\$/.test(l) || /^(sudo|git|npm|pnpm|yay|pacman|cd|mkdir|ssh|systemctl|stow|cp|mv|ls|curl)\b/.test(l.trim())) return `<span class="p">❯ </span>${t.replace(/^\s*\$\s*/, "")}`
          return t
        })
        .join("\n")}</pre></div>`
    : `<div class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${ICONS[iconFor(p.slug, p.category)]}</svg></div>`
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist+Mono:wght@400;500&display=block" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:675px;overflow:hidden;background:oklch(0.175 0.016 258);color:oklch(0.94 0.012 85);font-family:"Instrument Serif",Georgia,serif;position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(70% 90% at 85% 15%, color-mix(in oklch, ${accent} 28%, transparent), transparent 65%)}
.grid{position:absolute;inset:0;opacity:.07;background-image:linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px);background-size:40px 40px;mask-image:radial-gradient(ellipse at 75% 30%,#000 10%,transparent 70%)}
svg.ridge{position:absolute;left:0;right:0;bottom:0;width:100%;height:230px}
.left{position:absolute;left:72px;top:72px;width:560px}
.kick{font-family:"Geist Mono",monospace;font-size:17px;letter-spacing:.28em;text-transform:uppercase;color:${accent}}
.kick b{color:oklch(0.72 0.015 258);font-weight:400}
h1{margin-top:26px;font-weight:400;font-size:${p.title.length > 70 ? 50 : p.title.length > 45 ? 58 : 66}px;line-height:1.02;letter-spacing:-.01em}
.sig{position:absolute;left:72px;bottom:56px;font-family:"Geist Mono",monospace;font-size:15px;letter-spacing:.2em;text-transform:uppercase;color:oklch(0.8 0.015 258);z-index:2}
.term{position:absolute;right:64px;top:110px;width:480px;border-radius:16px;background:oklch(0.13 0.012 258 / .92);border:1px solid oklch(1 0 0 / .12);box-shadow:0 40px 80px -30px #000, 0 0 0 1px oklch(1 0 0/.03);overflow:hidden;transform:rotate(-1.5deg)}
.bar{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid oklch(1 0 0/.08)}
.bar i{width:11px;height:11px;border-radius:50%;background:#ff5f57}.bar i:nth-child(2){background:#febc2e}.bar i:nth-child(3){background:#28c840}
.bar span{margin-left:10px;font-family:"Geist Mono",monospace;font-size:13px;color:oklch(0.65 0.015 258)}
pre{padding:20px 22px 26px;font-family:"Geist Mono",monospace;font-size:17px;line-height:1.65;color:oklch(0.9 0.01 85);white-space:pre}
pre .c{color:oklch(0.6 0.02 258)} pre .p{color:${accent}}
.icon{position:absolute;right:120px;top:120px;width:330px;height:330px;color:${accent};filter:drop-shadow(0 0 40px color-mix(in oklch, ${accent} 45%, transparent))}
.icon svg{width:100%;height:100%}
</style></head><body>
<div class="glow"></div><div class="grid"></div>
<svg class="ridge" viewBox="0 0 1200 230" preserveAspectRatio="none">
<path d="M0 150 L120 95 L210 130 L330 60 L430 120 L540 80 L650 140 L760 70 L880 125 L990 85 L1100 135 L1200 100 L1200 230 L0 230Z" fill="oklch(0.24 0.03 258)"/>
<path d="M0 190 L140 140 L260 175 L380 120 L520 180 L640 135 L780 185 L900 145 L1040 180 L1200 140 L1200 230 L0 230Z" fill="oklch(0.2 0.025 258)"/>
<path d="M330 60 L355 72 L345 80 L360 90 L330 75 L310 82Z M760 70 L785 84 L770 88 L790 98 L760 84 L742 90Z" fill="oklch(0.6 0.03 245 / .6)"/>
</svg>
<div class="left"><p class="kick">${esc(p.category)} <b>· ${p.kind === "blog" ? "Blog" : "Article"}</b></p><h1>${esc(p.title)}</h1></div>
${right}
<p class="sig">dhruvagrawat.com</p>
</body></html>`
}

;(async () => {
  const posts = files.map(([k, f]) => parse(k, f)).filter((p) => p.title && !p.hasCover && !SKIP.has(p.slug))
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome-stable" })
  const page = await browser.newPage({ viewport: { width: 1200, height: 675 } })
  const done = []
  for (const p of posts) {
    await page.setContent(html(p), { waitUntil: "networkidle" })
    await page.evaluate(() => document.fonts.ready)
    const png = path.join(outDir, `${p.slug}.png`)
    await page.screenshot({ path: png })
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", png, "-quality", "84", path.join(outDir, `${p.slug}.webp`)])
    fs.rmSync(png)
    done.push({ file: p.file, slug: p.slug })
  }
  await browser.close()
  console.log(JSON.stringify(done))
})()
