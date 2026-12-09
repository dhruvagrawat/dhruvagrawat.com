import type { Metadata } from "next"
import { Lock, WifiOff, Zap } from "lucide-react"
import { DATA } from "@/data/resume"
import { seoTitle } from "@/lib/seo"
import { KIT, KIT_CATS, KIT_CAT_INFO, kitHref } from "@/lib/kit/catalog"
import { TOOLS } from "@/lib/tools"
import { TOOL_COUNT_ROUND } from "@/lib/toolcount"
import { ShareBar } from "@/components/kit/share"
import { ToolExplorer, type ExplorerItem, type Featured } from "@/components/kit/explorer"

const title = `${TOOL_COUNT_ROUND} Free Online Tools — PDF, Image, Video, Dev & More`
const description = `${TOOL_COUNT_ROUND} free tools that run in your browser: merge and compress PDFs, convert and resize images, trim video, format JSON, make invoices, generate passwords and more. No sign-up, nothing uploaded.`

export const metadata: Metadata = {
  title: seoTitle(title),
  description,
  alternates: { canonical: "/tools" },
  openGraph: { title, description, url: "/tools", type: "website", siteName: DATA.name },
  twitter: { card: "summary_large_image", title, description },
  keywords: ["free online tools", "browser tools", "pdf tools", "image tools", "video tools", "developer tools", "no upload", "no sign up"],
}

// standalone pages that aren't already in the toolkit catalog (live data, games, services)
const linked = new Set(KIT.map((t) => t.href).filter(Boolean))
const featured: Featured[] = TOOLS.filter((t) => !linked.has(`/${t.slug}`) && !t.noindex).map((t) => ({
  href: `/${t.slug}`,
  name: t.label,
  desc: t.blurb,
  group: t.category,
}))

const items: ExplorerItem[] = KIT.map((t) => ({ s: t.slug, n: t.name, d: t.desc, c: t.cat, a: t.also, h: t.href ? kitHref(t) : undefined }))
const counts = Object.fromEntries(KIT_CATS.map((c) => [c, KIT.filter((t) => t.cat === c).length]))

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name: "Free online tools",
  url: `${DATA.url}/tools`,
  description,
  hasPart: KIT_CATS.map((c) => ({
    "@type": "ItemList",
    name: `${c} tools`,
    numberOfItems: counts[c],
    itemListElement: KIT.filter((t) => t.cat === c)
      .slice(0, 30)
      .map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: `${DATA.url}${kitHref(t)}` })),
  })),
}

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-6xl px-1 pt-4 sm:px-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="mb-10 grid gap-8 border-b pb-10 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">Supply tent · The toolkit</p>
          <h1 className="mt-3 text-5xl leading-[0.98] sm:text-7xl">
            {TOOL_COUNT_ROUND} tools, <em className="text-primary">all in your browser.</em>
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            PDFs, images, video, audio, data, code, invoices and everyday calculators. Every one runs on your own device, so your files never get uploaded anywhere. Free, no account, no ads.
          </p>
          <ShareBar url={`${DATA.url}/tools`} title={`${TOOL_COUNT_ROUND} free tools that run in your browser`} className="mt-6" />
        </div>
        <ul className="flex flex-wrap gap-2 text-xs lg:flex-col lg:items-end">
          {[
            [Lock, "Runs on your device"],
            [WifiOff, "Nothing uploaded"],
            [Zap, "Free, no sign-up"],
          ].map(([Icon, label]) => {
            const I = Icon as typeof Lock
            return (
              <li key={label as string} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1">
                <I className="size-3.5 text-primary" /> {label as string}
              </li>
            )
          })}
        </ul>
      </header>
      <ToolExplorer items={items} cats={KIT_CATS.map((c) => ({ name: c, info: KIT_CAT_INFO[c], count: counts[c] }))} featured={featured} />
    </div>
  )
}
