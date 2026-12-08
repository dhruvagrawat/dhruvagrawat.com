/* pdf.js loader (rendering + text). The worker is served from /vendor so nothing leaves the site. */
import type { PDFDocumentProxy } from "pdfjs-dist"

let lib: typeof import("pdfjs-dist") | null = null
export async function pdfjs() {
  if (!lib) {
    lib = await import("pdfjs-dist")
    lib.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs"
  }
  return lib
}
export async function openPdf(data: ArrayBuffer | Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const l = await pdfjs()
  try {
    return await l.getDocument({ data: new Uint8Array(data).slice(), password }).promise
  } catch (e) {
    const name = (e as { name?: string }).name
    if (name === "PasswordException") throw new Error(password ? "That password didn't work." : "This PDF is password-protected. Unlock it first with PDF Unlock.")
    throw new Error("Couldn't read that PDF. It may be damaged.")
  }
}
export async function renderPage(doc: PDFDocumentProxy, n: number, scale: number, bg = "#ffffff") {
  const page = await doc.getPage(n)
  const vp = page.getViewport({ scale })
  const c = document.createElement("canvas")
  c.width = Math.ceil(vp.width)
  c.height = Math.ceil(vp.height)
  const ctx = c.getContext("2d")!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, c.width, c.height)
  await page.render({ canvasContext: ctx, canvas: c, viewport: vp }).promise
  page.cleanup()
  return c
}
export type Line = { y: number; x: number; text: string; size: number; items: { x: number; w: number; str: string; size: number }[] }
/** Text of a page grouped into lines (top to bottom). */
export async function pageLines(doc: PDFDocumentProxy, n: number): Promise<Line[]> {
  const page = await doc.getPage(n)
  const vp = page.getViewport({ scale: 1 })
  const tc = await page.getTextContent()
  const items = (tc.items as any[]).filter((i) => "str" in i && i.str.trim() !== "").map((i) => ({ x: i.transform[4], y: vp.height - i.transform[5], w: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || i.height, str: i.str as string }))
  items.sort((a, b) => a.y - b.y || a.x - b.x)
  const lines: Line[] = []
  for (const it of items) {
    const l = lines[lines.length - 1]
    if (l && Math.abs(l.y - it.y) < Math.max(2, it.size * 0.45)) l.items.push(it)
    else lines.push({ y: it.y, x: it.x, text: "", size: it.size, items: [it] })
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x)
    let t = ""
    let end = -Infinity
    for (const it of l.items) {
      if (t && it.x - end > l.size * 0.15 && !t.endsWith(" ") && !it.str.startsWith(" ")) t += " "
      t += it.str
      end = it.x + it.w
    }
    l.text = t
    l.x = l.items[0].x
    l.size = Math.max(...l.items.map((i) => i.size))
  }
  return lines
}
export async function pdfText(doc: PDFDocumentProxy, sep = "\n\n") {
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) pages.push((await pageLines(doc, i)).map((l) => l.text).join("\n"))
  return pages.join(sep)
}
