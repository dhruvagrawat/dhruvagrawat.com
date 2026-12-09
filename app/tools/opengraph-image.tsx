import { toolOgImage, toolOgSize } from "@/components/kit/og"
import { TOOL_COUNT_ROUND } from "@/lib/toolcount"

export const size = toolOgSize
export const contentType = "image/png"
export const alt = "Free browser tools"

export default function Image() {
  return toolOgImage({ cat: "Toolkit", name: `${TOOL_COUNT_ROUND} free tools`, desc: "PDF, image, video, audio, data, dev and business tools that run entirely in your browser.", path: "/tools" })
}
