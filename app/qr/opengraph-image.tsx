import { getTool } from "@/lib/tools"
import { toolOgImage, toolOgSize } from "@/components/kit/og"

export const size = toolOgSize
export const contentType = "image/png"
export const alt = getTool("qr").label

export default function Image() {
  const t = getTool("qr")
  return toolOgImage({ cat: t.category, name: t.label, desc: t.blurb, path: "/qr" })
}
