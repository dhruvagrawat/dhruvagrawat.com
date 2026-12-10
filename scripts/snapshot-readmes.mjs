#!/usr/bin/env node
/**
 * Snapshot each project's GitHub README into the site, so the project popup can show it
 * the way GitHub does, even for private repositories.
 *
 *   node scripts/snapshot-readmes.mjs            # every project with a githubUrl
 *   node scripts/snapshot-readmes.mjs talos argos # just these slugs
 *
 * Needs the GitHub CLI (`gh`), logged in with access to the repos, and ffmpeg.
 * Writes content/projects/readmes/<slug>.md and copies the images a README uses into
 * public/projects/<slug>/readme/. GIFs over ~600 KB become muted looping .mp4 clips;
 * the renderer turns <img src="….mp4"> into <video>.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")
const OUT_MD = path.join(ROOT, "content/projects/readmes")
const MIN_README_BYTES = 900 // shorter ones are stubs; the popup keeps the hand-written overview

const gh = (args, binary = false) =>
  execFileSync("gh", args, { maxBuffer: 256 * 1024 * 1024, encoding: binary ? undefined : "utf8", stdio: ["ignore", "pipe", "pipe"] })

/** slug → { owner, repo, ref? } read from content/projects/index.ts */
function projectRepos() {
  const src = fs.readFileSync(path.join(ROOT, "content/projects/index.ts"), "utf8")
  const out = {}
  for (const block of src.split(/\n  \{\n/).slice(1)) {
    const slug = block.match(/slug: "([^"]+)"/)?.[1]
    const url = block.match(/githubUrl: [`"]([^`"]+)[`"]/)?.[1]
    if (!slug || !url) continue
    const full = url.replace("${GH}", "https://github.com/dhruvagrawat")
    const m = full.match(/github\.com\/([^/]+)\/([^/]+)(?:\/tree\/(.+))?/)
    if (m) out[slug] = { owner: m[1], repo: m[2], ref: m[3] }
  }
  return out
}

function download(owner, repo, ref, file) {
  return gh(["api", "-H", "Accept: application/vnd.github.raw", `repos/${owner}/${repo}/contents/${encodeURI(file)}?ref=${encodeURIComponent(ref)}`], true)
}

function snapshot(slug, { owner, repo, ref }) {
  const meta = JSON.parse(gh(["api", `repos/${owner}/${repo}`]))
  ref ||= meta.default_branch
  const info = JSON.parse(gh(["api", `repos/${owner}/${repo}/readme?ref=${encodeURIComponent(ref)}`]))
  const readmeDir = path.posix.dirname(info.path) === "." ? "" : path.posix.dirname(info.path)
  let md = download(owner, repo, ref, info.path).toString("utf8")
  if (Buffer.byteLength(md) < MIN_README_BYTES) {
    console.log(`· ${slug}: README is a stub (${Buffer.byteLength(md)} B), skipped`)
    fs.rmSync(path.join(OUT_MD, `${slug}.md`), { force: true })
    return
  }

  const assetDir = path.join(ROOT, "public/projects", slug, "readme")
  fs.rmSync(assetDir, { recursive: true, force: true })
  const web = `/projects/${slug}/readme`
  const blob = `https://github.com/${owner}/${repo}/blob/${ref}/`
  const own = new RegExp(`^https://(?:raw\\.githubusercontent\\.com/${owner}/${repo}/(?:refs/heads/)?[^/]+/|github\\.com/${owner}/${repo}/(?:raw|blob)/[^/]+/)`, "i")
  const cache = new Map()

  /** copy one image the README uses into public/, returning its new URL (or null to leave it alone) */
  const localise = (src) => {
    if (cache.has(src)) return cache.get(src)
    let rel = null
    if (own.test(src)) rel = decodeURI(src.replace(own, "").split(/[?#]/)[0])
    else if (!/^(https?:|data:|#|mailto:)/i.test(src)) rel = path.posix.normalize(path.posix.join(readmeDir, decodeURI(src.split(/[?#]/)[0]))).replace(/^\/+/, "")
    if (!rel) return cache.set(src, null), null
    let bytes
    try {
      bytes = download(owner, repo, ref, rel)
    } catch {
      console.warn(`  ! ${slug}: could not fetch ${rel}`)
      return cache.set(src, null), null
    }
    fs.mkdirSync(assetDir, { recursive: true })
    const ext = path.extname(rel).toLowerCase()
    const base = `${path.basename(rel, ext).replace(/[^a-z0-9_-]+/gi, "-")}-${crypto.createHash("sha1").update(rel).digest("hex").slice(0, 6)}`
    let name = base + ext
    fs.writeFileSync(path.join(assetDir, name), bytes)
    if (ext === ".gif" && bytes.length > 600_000) {
      const mp4 = `${base}.mp4`
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path.join(assetDir, name), "-movflags", "+faststart", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(min(iw\\,1280)/2)*2:-2", "-c:v", "libx264", "-crf", "26", "-an", path.join(assetDir, mp4)])
      fs.rmSync(path.join(assetDir, name))
      name = mp4
    } else if ([".png", ".jpg", ".jpeg"].includes(ext) && bytes.length > 250_000) {
      const webp = `${base}.webp`
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path.join(assetDir, name), "-vf", "scale='min(iw,1600)':-2", "-quality", "82", path.join(assetDir, webp)])
      fs.rmSync(path.join(assetDir, name))
      name = webp
    }
    const url = `${web}/${name}`
    cache.set(src, url)
    return url
  }

  const imgExt = /\.(png|jpe?g|gif|webp|svg|avif|mp4|webm)(\?.*)?$/i
  // images in markdown and HTML
  md = md
    .replace(/(!\[[^\]]*\]\()(<?)([^)\s>]+)(>?)((?:\s+"[^"]*")?\))/g, (all, a, lt, src, gt, b) => {
      const u = localise(src)
      return u ? `${a}${u}${b}` : all
    })
    .replace(/(<(?:img|source|video)\b[^>]*?\b(?:src|srcset|poster)=["'])([^"']+)(["'])/gi, (all, a, src, b) => {
      const u = localise(src)
      return u ? `${a}${u}${b}` : all
    })
    // other relative links point at the file on GitHub
    .replace(/(\]\()(?!https?:|#|mailto:|\/projects\/)([^)\s]+)(\))/g, (all, a, href, b) =>
      imgExt.test(href) ? all : `${a}${blob}${path.posix.join(readmeDir, href)}${b}`
    )
    .replace(/(<a\b[^>]*?\bhref=["'])(?!https?:|#|mailto:|\/projects\/)([^"']+)(["'])/gi, (all, a, href, b) => `${a}${blob}${path.posix.join(readmeDir, href)}${b}`)

  fs.mkdirSync(OUT_MD, { recursive: true })
  const header = `<!-- Snapshot of ${owner}/${repo}@${ref}:${info.path}, ${new Date().toISOString().slice(0, 10)}. Regenerate with: node scripts/snapshot-readmes.mjs ${slug} -->\n`
  fs.writeFileSync(path.join(OUT_MD, `${slug}.md`), header + md)
  const n = fs.existsSync(assetDir) ? fs.readdirSync(assetDir).length : 0
  console.log(`✓ ${slug}: ${owner}/${repo}@${ref} (${n} media files)`)
}

const repos = projectRepos()
const only = process.argv.slice(2)
for (const [slug, r] of Object.entries(repos)) {
  if (only.length && !only.includes(slug)) continue
  try {
    snapshot(slug, r)
  } catch (e) {
    console.error(`✗ ${slug}: ${String(e.stderr || e.message).split("\n")[0]}`)
  }
}
