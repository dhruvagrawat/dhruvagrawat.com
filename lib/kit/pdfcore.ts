import { PDFDocument } from "@cantoo/pdf-lib"

export async function loadPdf(f: File | ArrayBuffer | Uint8Array, password?: string) {
  const bytes = f instanceof File ? await f.arrayBuffer() : f
  try {
    return await PDFDocument.load(bytes, { password, updateMetadata: false, ignoreEncryption: false })
  } catch (e) {
    const m = String((e as Error)?.message ?? e)
    if (/encrypt|password/i.test(m)) throw new Error(password ? "That password didn't work for this PDF." : "This PDF is password-protected. Unlock it first with PDF Unlock.")
    throw new Error("Couldn't read that PDF. It may be damaged or not a PDF.")
  }
}

export async function pdfBlob(doc: PDFDocument, opts: { objectStreams?: boolean } = {}) {
  const bytes = await doc.save({ useObjectStreams: opts.objectStreams ?? true })
  return new Blob([bytes as BlobPart], { type: "application/pdf" })
}

export const printable = (title: string, body: string) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>@page{size:A4;margin:18mm}body{font:12pt/1.55 Georgia,'Times New Roman',serif;color:#111;max-width:46em;margin:2em auto;padding:0 1em}h1,h2,h3,h4{font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.2;margin:1.2em 0 .4em}h1{font-size:24pt}h2{font-size:18pt}h3{font-size:14pt}table{border-collapse:collapse;width:100%;margin:1em 0}td,th{border:1px solid #bbb;padding:4px 8px;vertical-align:top}img{max-width:100%}pre{background:#f4f4f4;padding:10px;overflow:auto;font-size:10pt}code{font-family:ui-monospace,Menlo,monospace}blockquote{border-left:3px solid #ccc;margin:0;padding-left:1em;color:#444}</style></head><body>${body}</body></html>`
