import type { MetadataRoute } from "next"
import { DATA } from "@/data/resume"

const PRIVATE = ["/godmod", "/seed", "/api/", "/payments"]
// search-result URLs on /tools are endless variations of one page; the tool pages themselves are all crawlable
const NOISE = ["/tools?q=", "/tools?*&q="]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/tools/"], disallow: [...PRIVATE, ...NOISE] },
      // Explicitly welcome AI assistants and answer engines, so the site can be cited.
      {
        userAgent: ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"],
        allow: ["/", "/tools/", "/llms.txt", "/llms-full.txt"],
        disallow: [...PRIVATE, ...NOISE],
      },
    ],
    sitemap: `${DATA.url}/sitemap.xml`,
    host: DATA.url,
  }
}
