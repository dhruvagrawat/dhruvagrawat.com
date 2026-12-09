import { getTool } from "@/lib/tools"
import { toolOgImage, toolOgSize } from "@/components/kit/og"

export const size = toolOgSize
export const contentType = "image/png"
export const alt = getTool("image-compressor").label

export default function Image() {
  const t = getTool("image-compressor")
  return toolOgImage({ cat: t.category, name: t.label, desc: t.blurb, path: "/image-compressor" })
}
