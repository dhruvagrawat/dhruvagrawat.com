import { getTool } from "@/lib/tools"
import { toolOgImage, toolOgSize } from "@/components/kit/og"

export const size = toolOgSize
export const contentType = "image/png"
export const alt = getTool("uuid-generator").label

export default function Image() {
  const t = getTool("uuid-generator")
  return toolOgImage({ cat: t.category, name: t.label, desc: t.blurb, path: "/uuid-generator" })
}
