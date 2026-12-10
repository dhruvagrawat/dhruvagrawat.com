import fs from "node:fs"
import path from "node:path"
import { Marked } from "marked"

/**
 * Project READMEs, snapshotted from GitHub by scripts/snapshot-readmes.mjs into
 * content/projects/readmes/<slug>.md, rendered to HTML at build time the way GitHub renders them:
 * GitHub-flavoured Markdown with raw HTML, heading anchors, and README GIFs (stored as .mp4) as looping video.
 */

const DIR = path.join(process.cwd(), "content/projects/readmes")

/** GitHub's heading anchor: lowercase, punctuation dropped, spaces to dashes */
function anchor(text: string) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-")
}

function render(md: string, slug: string) {
  const seen = new Map<string, number>()
  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      heading({ tokens, depth, text }) {
        let id = anchor(text)
        const n = seen.get(id) ?? 0
        seen.set(id, n + 1)
        if (n) id = `${id}-${n}`
        return `<h${depth} id="${slug}--${id}"><a class="readme-anchor" href="#${slug}--${id}" aria-hidden="true">#</a>${this.parser.parseInline(tokens)}</h${depth}>\n`
      },
    },
  })
  let html = marked.parse(md.replace(/^<!--[\s\S]*?-->\n/, ""), { async: false }) as string

  html = html
    // never run scripts or inline handlers from a README
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    // README GIFs were converted to .mp4: play them as silent loops
    .replace(/<img\b([^>]*?)\bsrc=["']([^"']+\.(?:mp4|webm))["']([^>]*)>/gi, (_m, a: string, src: string, b: string) => {
      const attrs = `${a} ${b}`
      const alt = attrs.match(/\balt=["']([^"']*)["']/i)?.[1] ?? ""
      const width = attrs.match(/\bwidth=["']?([\d%]+)["']?/i)?.[1]
      return `<video src="${src}" muted loop playsinline preload="metadata" aria-label="${alt}"${width ? ` style="width:${/%$/.test(width) ? width : `${width}px`}"` : ""}></video>`
    })
    // in-page links point at our prefixed heading ids
    .replace(/href="#(?!\w+--)([^"]+)"/g, (_m, id: string) => `href="#${slug}--${id.replace(/^user-content-/, "")}"`)
    // outside links open in a new tab
    .replace(/<a\b(?![^>]*\btarget=)([^>]*\bhref="https?:[^"]*")/gi, '<a target="_blank" rel="noopener noreferrer"$1')
    .replace(/<img\b(?![^>]*\bloading=)/gi, '<img loading="lazy" decoding="async"')

  return html
}

const cache = new Map<string, string | null>()

/** The rendered README for a project, or null when it has none worth showing. */
export function projectReadme(slug: string): string | null {
  if (cache.has(slug)) return cache.get(slug)!
  const file = path.join(DIR, `${slug}.md`)
  const html = fs.existsSync(file) ? render(fs.readFileSync(file, "utf8"), slug) : null
  cache.set(slug, html)
  return html
}

/** Where a README snapshot came from ("owner/repo"), from the header line the snapshot script writes. */
export function projectReadmeSource(slug: string): string | null {
  const file = path.join(DIR, `${slug}.md`)
  if (!fs.existsSync(file)) return null
  return fs.readFileSync(file, "utf8").match(/^<!-- Snapshot of ([^@]+)@/)?.[1] ?? null
}
