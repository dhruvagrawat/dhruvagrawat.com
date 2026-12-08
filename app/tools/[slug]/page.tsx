import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Lock, WifiOff, Zap } from "lucide-react"
import { DATA } from "@/data/resume"
import { personRef } from "@/lib/person"
import { seoTitle } from "@/lib/seo"
import { KIT, getKit, kitHref } from "@/lib/kit/catalog"
import { KitRunner } from "@/components/kit/runner"

export const dynamicParams = false

export function generateStaticParams() {
  return KIT.filter((t) => !t.href).map((t) => ({ slug: t.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = getKit((await params).slug)
  if (!t) return {}
  const title = `${t.name} — Free, In Your Browser`
  return {
    title: seoTitle(title),
    description: `${t.desc} Free, no sign-up, and nothing leaves your device.`,
    alternates: { canonical: `/tools/${t.slug}` },
    openGraph: { title, description: t.desc, url: `/tools/${t.slug}` },
  }
}

export default async function KitToolPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = getKit((await params).slug)
  if (!t || t.href) notFound()

  const related = KIT.filter((x) => x.slug !== t.slug && (x.cat === t.cat || x.also.includes(t.cat))).slice(0, 200)
  // a stable, varied pick of neighbours
  const start = Math.max(0, related.findIndex((x) => x.slug > t.slug))
  const more = [...related.slice(start), ...related.slice(0, start)].slice(0, 8)

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: t.name,
        url: `${DATA.url}/tools/${t.slug}`,
        description: t.desc,
        applicationCategory: t.cat === "Developer" || t.cat === "Data" ? "DeveloperApplication" : "UtilitiesApplication",
        operatingSystem: "Any (web browser)",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        author: personRef,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: DATA.url },
          { "@type": "ListItem", position: 2, name: "Tools", item: `${DATA.url}/tools` },
          { "@type": "ListItem", position: 3, name: t.cat, item: `${DATA.url}/tools?c=${encodeURIComponent(t.cat)}` },
          { "@type": "ListItem", position: 4, name: t.name, item: `${DATA.url}/tools/${t.slug}` },
        ],
      },
    ],
  }

  return (
    <div className="mx-auto max-w-6xl px-1 pt-4 sm:px-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <ChevronRight className="size-3" aria-hidden />
        <Link href="/tools" className="hover:text-foreground">Tools</Link>
        <ChevronRight className="size-3" aria-hidden />
        <Link href={`/tools?c=${encodeURIComponent(t.cat)}`} className="hover:text-foreground">{t.cat}</Link>
        <ChevronRight className="size-3" aria-hidden />
        <span className="text-foreground">{t.name}</span>
      </nav>

      <header className="mb-8 flex flex-col gap-5 border-b pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
            {t.cat}
            {t.also.length > 0 && <span className="opacity-60"> · {t.also.join(" · ")}</span>}
          </p>
          <h1 className="mt-3 text-4xl leading-[1.02] sm:text-6xl">{t.name}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{t.desc}</p>
        </div>
        <ul className="flex shrink-0 flex-wrap gap-2 text-xs sm:flex-col sm:items-end">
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

      <KitRunner slug={t.slug} mod={t.mod} />

      {more.length > 0 && (
        <section className="mt-20" aria-labelledby="more-tools">
          <div className="mb-5 flex items-baseline justify-between gap-4 border-b pb-3">
            <h2 id="more-tools" className="font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
              More {t.cat.toLowerCase()} tools
            </h2>
            <Link href={`/tools?c=${encodeURIComponent(t.cat)}`} className="text-sm text-muted-foreground hover:text-primary">
              See all →
            </Link>
          </div>
          <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {more.map((x) => (
              <li key={x.slug}>
                <Link href={kitHref(x)} className="group -mx-2 block rounded-xl px-2 py-2.5 hover:bg-card">
                  <span className="block font-medium group-hover:text-primary">{x.name}</span>
                  <span className="line-clamp-1 text-sm text-muted-foreground">{x.desc}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
