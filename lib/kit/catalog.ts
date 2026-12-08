import { ALSO } from "./also"
import text from "./cat/text"
import dev from "./cat/dev"
import data from "./cat/data"
import calc from "./cat/calc"
import biz from "./cat/biz"
import security from "./cat/security"
import social from "./cat/social"
import design from "./cat/design"
import image from "./cat/image"
import pdf from "./cat/pdf"
import files from "./cat/files"
import media from "./cat/media"

/* =========================================================================
   The toolkit catalog: names, descriptions and categories only (no code),
   so it is cheap to import on the server for pages, metadata and sitemap.
   ========================================================================= */

export const KIT_CATS = ["Images", "PDF", "Data", "Developer", "Text", "Design", "Files", "Utilities", "Business", "Social", "Security", "Media"] as const
export type KitCat = (typeof KIT_CATS)[number]

export const KIT_CAT_INFO: Record<KitCat, string> = {
  Images: "Compress, resize, convert, crop, filter and frame images",
  PDF: "Merge, split, rotate, watermark, inspect and convert PDFs",
  Data: "JSON, CSV and YAML formatting, conversion and analysis",
  Developer: "Encoders, formatters, network, Git and API helpers",
  Text: "Count, clean, sort, extract and convert text",
  Design: "CSS generators, colour, type and SVG tools",
  Files: "ZIP, hashes, hex, encryption and file inspection",
  Utilities: "Calculators, converters, timers, QR codes and randomisers",
  Business: "Invoices, receipts and money calculators",
  Social: "Post images, fancy text and caption helpers",
  Security: "Passwords, keys, 2FA codes and encryption",
  Media: "Audio, video, recording and sound generators",
}

export type KitEntry = {
  slug: string
  name: string
  desc: string
  cat: KitCat
  also: KitCat[]
  mod: string
  /** an existing standalone page on the site */
  href?: string
}

function parse(raw: string): KitEntry[] {
  let cat: KitCat = "Text"
  let mod = "text"
  const out: KitEntry[] = []
  for (const line of raw.split("\n")) {
    const l = line.trim()
    if (!l || l.startsWith("//")) continue
    if (l.startsWith("@")) {
      const [c, m] = l.slice(1).split(/\s+/)
      cat = c as KitCat
      mod = m
      continue
    }
    const [slug, name, desc, href] = l.split(" | ").map((x) => x.trim())
    out.push({ slug, name, desc, cat, mod, href: href || undefined, also: (ALSO[slug] ?? []).filter((c) => c !== cat) as KitCat[] })
  }
  return out
}

export const KIT: KitEntry[] = [text, dev, data, calc, biz, security, social, design, image, pdf, files, media].flatMap(parse)

const bySlug = new Map(KIT.map((t) => [t.slug, t]))
export const getKit = (slug: string) => bySlug.get(slug)
export const kitHref = (t: KitEntry) => t.href ?? `/tools/${t.slug}`
