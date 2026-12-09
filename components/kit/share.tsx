"use client"

import { useEffect, useState } from "react"
import { Check, Link2, Mail, Share2 } from "lucide-react"
import { cn } from "@/lib/utils"

/* Brand marks as tiny inline SVGs (no extra icon packages). */
const P = {
  x: "M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.5-7.2L4.5 22H1.4l8.1-9.3L1 2h7.2l5 6.6L18.9 2Zm-1.2 18h1.7L6.4 3.9H4.6L17.7 20Z",
  linkedin: "M4.98 3.5A2.5 2.5 0 1 1 5 8.5a2.5 2.5 0 0 1 0-5ZM3 9.75h4V21H3V9.75Zm6.5 0h3.8v1.6h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5c0-1.2-.02-2.73-1.66-2.73-1.67 0-1.92 1.3-1.92 2.65V21h-4V9.75Z",
  whatsapp: "M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3 .78.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.16.25-.64.8-.78.97-.15.16-.29.18-.54.06a6.7 6.7 0 0 1-3.34-2.92c-.25-.43.25-.4.72-1.34.08-.16.04-.3-.02-.43l-.76-1.82c-.2-.48-.4-.41-.56-.42h-.47a.9.9 0 0 0-.66.31 2.77 2.77 0 0 0-.86 2.06 4.8 4.8 0 0 0 1 2.56 11 11 0 0 0 4.2 3.7c1.56.68 2.18.73 2.96.62.48-.07 1.46-.6 1.67-1.18.2-.58.2-1.07.14-1.18-.06-.1-.22-.16-.47-.29Z",
  facebook: "M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14A28 28 0 0 0 14.64 2C11.93 2 10 3.66 10 6.7v2.8H7v4h3V22h4v-8.5Z",
  reddit: "M22 12.1a2.2 2.2 0 0 0-3.7-1.6 10.8 10.8 0 0 0-5.8-1.8l1-4.6 3.2.7a1.6 1.6 0 1 0 .2-1l-3.6-.8a.5.5 0 0 0-.6.4l-1.1 5.3a10.9 10.9 0 0 0-5.9 1.8A2.2 2.2 0 1 0 3.3 14a4.3 4.3 0 0 0 0 .66c0 3.37 3.93 6.1 8.77 6.1s8.77-2.73 8.77-6.1a4.3 4.3 0 0 0-.05-.65A2.2 2.2 0 0 0 22 12.1ZM7 13.7a1.6 1.6 0 1 1 1.6 1.6A1.6 1.6 0 0 1 7 13.7Zm8.9 4.2a5.8 5.8 0 0 1-3.9 1.2 5.8 5.8 0 0 1-3.9-1.2.4.4 0 0 1 .58-.58 5 5 0 0 0 3.32.98 5 5 0 0 0 3.32-.98.4.4 0 1 1 .58.58Zm-.3-2.6a1.6 1.6 0 1 1 1.6-1.6 1.6 1.6 0 0 1-1.6 1.6Z",
  telegram: "M21.9 4.3 18.7 19.4c-.24 1.07-.87 1.33-1.76.83l-4.86-3.58-2.35 2.26c-.26.26-.48.48-.98.48l.35-4.96 9.03-8.16c.39-.35-.09-.54-.6-.2L6.37 13.1l-4.8-1.5c-1.05-.33-1.07-1.05.22-1.55L20.56 2.8c.87-.32 1.63.2 1.34 1.5Z",
}
function Brand({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
      <path d={d} />
    </svg>
  )
}

/** Share row for a page: copy link, native share sheet, and the usual networks. */
export function ShareBar({ url, title, text, className, compact }: { url: string; title: string; text?: string; className?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const [native, setNative] = useState(false)
  useEffect(() => setNative(typeof navigator !== "undefined" && "share" in navigator), [])
  const msg = text ? `${title}: ${text}` : title
  const u = encodeURIComponent(url)
  const m = encodeURIComponent(msg)
  const links: [string, string, React.ReactNode][] = [
    ["X", `https://x.com/intent/post?text=${m}&url=${u}`, <Brand key="x" d={P.x} />],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, <Brand key="li" d={P.linkedin} />],
    ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(`${msg} ${url}`)}`, <Brand key="wa" d={P.whatsapp} />],
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`, <Brand key="fb" d={P.facebook} />],
    ["Reddit", `https://www.reddit.com/submit?url=${u}&title=${encodeURIComponent(title)}`, <Brand key="rd" d={P.reddit} />],
    ["Telegram", `https://t.me/share/url?url=${u}&text=${m}`, <Brand key="tg" d={P.telegram} />],
    ["Email", `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${msg}\n\n${url}`)}`, <Mail key="em" className="size-4" aria-hidden />],
  ]
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const t = document.createElement("textarea")
      t.value = url
      document.body.appendChild(t)
      t.select()
      document.execCommand("copy")
      t.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  const icon = "inline-flex size-9 items-center justify-center rounded-full border bg-card text-muted-foreground transition hover:-translate-y-px hover:border-primary/40 hover:text-primary"
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {!compact && <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Share</span>}
      <button type="button" onClick={copy} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition", copied ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-card hover:border-primary/40 hover:text-primary")} aria-live="polite">
        {copied ? <Check className="size-4" /> : <Link2 className="size-4" />}
        {copied ? "Link copied" : "Copy link"}
      </button>
      {native && (
        <button type="button" onClick={() => navigator.share({ title, text: text ?? title, url }).catch(() => {})} className={icon} aria-label="Share via…" title="Share via…">
          <Share2 className="size-4" />
        </button>
      )}
      {links.map(([name, href, el]) => (
        <a key={name} href={href} target="_blank" rel="noopener noreferrer" className={icon} aria-label={`Share on ${name}`} title={`Share on ${name}`}>
          {el}
        </a>
      ))}
    </div>
  )
}
