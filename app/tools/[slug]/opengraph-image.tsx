import { KIT, getKit } from "@/lib/kit/catalog"
import { toolOgImage, toolOgSize } from "@/components/kit/og"

export const size = toolOgSize
export const contentType = "image/png"
export const alt = "Free browser tool"

export function generateStaticParams() {
  return KIT.filter((t) => !t.href).map((t) => ({ slug: t.slug }))
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const t = getKit((await params).slug)
  return toolOgImage({ cat: t?.cat ?? "Tools", name: t?.name ?? "Free tools", desc: t?.desc ?? "", path: `/tools/${t?.slug ?? ""}` })
}
