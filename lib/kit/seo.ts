import type { KitEntry } from "./catalog"

/* =========================================================================
   Per-tool SEO copy: keywords, "how to use" steps and FAQs, written per
   category and filled in with the tool's own name. Server-only, no code.
   ========================================================================= */

type Kind = "file" | "text" | "form" | "live"
const KIND: Record<string, Kind> = { Images: "file", PDF: "file", Files: "file", Media: "file", Data: "text", Developer: "text", Text: "text", Design: "form", Utilities: "form", Business: "form", Social: "form", Security: "form" }

const LIVE = /recorder|webcam|tone-generator|noise-generator|metronome|binaural|sweep|dtmf|stopwatch|timer|countdown|pomodoro|clock|scanner/
const kindOf = (t: KitEntry): Kind => (LIVE.test(t.slug) ? "live" : (KIND[t.cat] ?? "form"))

const FORMATS: Partial<Record<string, string>> = {
  Images: "JPG, PNG, WebP, GIF, BMP, AVIF and SVG, plus HEIC where your browser can open it",
  PDF: "standard PDF files, including large ones with hundreds of pages",
  Media: "anything your browser can play: MP4, WebM and MOV video, and MP3, WAV, M4A, OGG and FLAC audio",
  Files: "any file type; nothing is restricted",
}

export function steps(t: KitEntry) {
  const n = t.name
  switch (kindOf(t)) {
    case "file":
      return [
        { name: "Add your file", text: `Drop a file onto ${n} or click to choose one from your device. It opens locally in this tab.` },
        { name: "Pick your options", text: "Adjust the settings. Most tools show a preview or result straight away." },
        { name: "Download the result", text: "Save the finished file. Close the tab and everything is gone from memory." },
      ]
    case "text":
      return [
        { name: "Paste your input", text: `Paste or type into ${n}, or load a sample to see how it works.` },
        { name: "Choose options", text: "Tweak the settings; the output updates as you type." },
        { name: "Copy or download", text: "Copy the result to your clipboard or download it as a file." },
      ]
    case "live":
      return [
        { name: `Open ${n}`, text: "Allow camera, microphone or audio access if the tool asks for it. Permission stays with your browser." },
        { name: "Start", text: "Press start or record. Everything happens on your device in real time." },
        { name: "Save", text: "Download what you made. Nothing is kept or sent anywhere else." },
      ]
    default:
      return [
        { name: "Enter your details", text: `Fill in the fields in ${n}. Sensible defaults are already filled in.` },
        { name: "See the result", text: "Results update instantly as you change things." },
        { name: "Copy, download or print", text: "Copy the output, save it as a file, or print it." },
      ]
  }
}

export function faqs(t: KitEntry) {
  const n = t.name
  const out = [
    { q: `Is ${n} free?`, a: `Yes. ${n} is completely free with no sign-up, no watermark and no usage limits beyond what your own device can handle.` },
    {
      q: kindOf(t) === "file" ? `Are my files uploaded to a server?` : `Is my data private?`,
      a: `Yes, it stays private. ${n} runs entirely in your web browser using JavaScript, so ${kindOf(t) === "file" ? "your files never leave your device" : "what you type never leaves your device"}. There's no server processing, no account and no tracking of your content.`,
    },
    { q: `Does ${n} work on my phone?`, a: `Yes. It works in any modern browser (Chrome, Safari, Firefox or Edge) on desktop, laptop, tablet and phone. Once the page has loaded it keeps working even if your connection drops.` },
  ]
  const fmt = FORMATS[t.cat]
  if (fmt) out.push({ q: `Which formats does ${n} support?`, a: `It works with ${fmt}. Very large files are limited only by your device's memory.` })
  if (t.cat === "PDF") out.push({ q: "Is there a page or size limit?", a: "There is no fixed limit. Because the work happens on your device, big PDFs depend on your computer's memory; documents with hundreds of pages are fine on most machines." })
  if (t.cat === "Developer" || t.cat === "Data" || t.cat === "Text") out.push({ q: "Can I use it for work or sensitive data?", a: "Yes. Since nothing is sent anywhere, it's safe to use with API keys, customer data or internal documents. You can check this yourself in your browser's network tab." })
  if (t.cat === "Business") out.push({ q: "Can I use the output commercially?", a: "Yes. Anything you create is yours to use however you like, with no branding added." })
  if (t.cat === "Security") out.push({ q: "How is randomness generated?", a: "With your browser's Web Crypto API (crypto.getRandomValues), the same cryptographically secure source browsers use for HTTPS." })
  return out
}

export function keywords(t: KitEntry) {
  const n = t.name.toLowerCase()
  const words = t.slug.replace(/-/g, " ")
  return Array.from(new Set([n, words, `free ${n}`, `${n} online`, `${words} online free`, `${n} no upload`, `${t.cat.toLowerCase()} tools`, "browser tool", "no sign up"]))
}
