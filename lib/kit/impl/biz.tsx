"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Plus, Printer, Trash2, ImagePlus } from "lucide-react"
import { Btn, Panel, field, kicker, save } from "@/components/kit/ui"
import { cn } from "@/lib/utils"
import type { CalcSpec, Opt, Result, SpecMap, Vals } from "../types"
import { money, num, numberToWords } from "./calc"

const N = (key: string, label: string, def: number, extra: Partial<Opt> = {}): Opt => ({ key, label, type: "number", def, ...extra }) as Opt
const CUR: Opt = { key: "cur", label: "Currency symbol", type: "select", def: "₹", choices: ["₹", "$", "€", "£", "¥", "A$", "C$", "AED ", ""] }
const calc = (fields: Opt[], run: (v: Vals) => Result): CalcSpec => ({ type: "calc", fields, run })
const need = (...xs: number[]) => {
  if (xs.some((x) => !Number.isFinite(x))) throw new Error("Fill in all the numbers")
}

/* ── business documents ──────────────────────────────────────────────────── */
type Kind = {
  title: string
  prefix: string
  from: string
  to: string
  prices?: boolean
  tax?: boolean
  hours?: boolean
  expense?: boolean
  dueLabel?: string
  extra?: [string, string][]
  notes: string
  sign?: boolean
}
const KINDS: Record<string, Kind> = {
  "invoice-generator": { title: "Invoice", prefix: "INV", from: "From", to: "Bill to", prices: true, tax: true, dueLabel: "Due date", notes: "Thank you for your business. Payment within 15 days by bank transfer or UPI.", extra: [["PO number", ""]] },
  "proforma-invoice": { title: "Proforma Invoice", prefix: "PI", from: "Seller", to: "Buyer", prices: true, tax: true, dueLabel: "Valid until", notes: "This is a proforma invoice and not a demand for payment. Final invoice follows on shipment.", extra: [["Terms of delivery", "Ex works"]] },
  "receipt-generator": { title: "Receipt", prefix: "RCT", from: "Received by", to: "Received from", prices: true, tax: true, notes: "Paid in full. Thank you!", extra: [["Payment method", "UPI"]], sign: true },
  "quote-generator": { title: "Quotation", prefix: "QT", from: "From", to: "Prepared for", prices: true, tax: true, dueLabel: "Valid until", notes: "Prices valid for 30 days. 50% advance to start, balance on delivery.", sign: true },
  "purchase-order": { title: "Purchase Order", prefix: "PO", from: "Buyer", to: "Vendor", prices: true, tax: true, dueLabel: "Delivery by", notes: "Please quote the PO number on all invoices and delivery notes.", extra: [["Ship to", ""]], sign: true },
  "bill-generator": { title: "Bill", prefix: "BILL", from: "Shop", to: "Customer", prices: true, tax: true, notes: "Goods once sold will only be exchanged within 7 days with the bill." },
  "credit-note": { title: "Credit Note", prefix: "CN", from: "Issued by", to: "Issued to", prices: true, tax: true, notes: "This amount has been credited to your account.", extra: [["Against invoice", "INV-0042"], ["Reason", "Returned goods"]] },
  "packing-slip": { title: "Packing Slip", prefix: "PS", from: "Ship from", to: "Ship to", notes: "Please check the contents on arrival and tell us within 48 hours if anything is missing.", extra: [["Order number", "#10234"], ["Carrier", ""]] },
  "expense-report": { title: "Expense Report", prefix: "EXP", from: "Employee", to: "Approver", prices: true, expense: true, notes: "Receipts attached for every item over 500.", extra: [["Department", "Design"], ["Period", ""]], sign: true },
  "invoice-hours": { title: "Invoice", prefix: "INV", from: "From", to: "Bill to", prices: true, tax: true, hours: true, dueLabel: "Due date", notes: "Hours logged per the attached timesheet. Thank you!" },
}
type Item = { desc: string; qty: number; price: number; date?: string; cat?: string }
type Doc = { number: string; date: string; due: string; from: string; to: string; items: Item[]; tax: number; discount: number; shipping: number; cur: string; notes: string; extra: string[]; logo: string; accent: string }

const iso = (d = new Date()) => d.toISOString().slice(0, 10)
const sampleItems = (k: Kind): Item[] =>
  k.hours
    ? [{ desc: "Design review and feedback", qty: 6, price: 2500 }, { desc: "Frontend build (Next.js)", qty: 18.5, price: 2500 }, { desc: "Deployment and handover call", qty: 2, price: 2500 }]
    : k.expense
      ? [{ desc: "Train to client site", qty: 1, price: 1450, date: iso(), cat: "Travel" }, { desc: "Team lunch", qty: 1, price: 2380, date: iso(), cat: "Meals" }, { desc: "Figma seat (monthly)", qty: 1, price: 1250, date: iso(), cat: "Software" }]
      : [{ desc: "Website design (5 pages)", qty: 1, price: 45000 }, { desc: "Logo refresh", qty: 1, price: 12000 }, { desc: "Hosting setup, per month", qty: 12, price: 800 }]

function DocMaker({ slug }: { slug: string }) {
  const k = KINDS[slug]
  const key = `kit-doc-${slug}`
  const blank = (): Doc => ({
    number: `${k.prefix}-${new Date().getFullYear()}-001`,
    date: iso(),
    due: iso(new Date(Date.now() + 15 * 864e5)),
    from: "Your Studio Pvt Ltd\n12 MG Road, Bengaluru 560001\nGSTIN 29ABCDE1234F1Z5\nhello@yourstudio.in",
    to: "Client Company\n45 Park Street, Kolkata 700016\naccounts@client.com",
    items: sampleItems(k),
    tax: k.tax ? 18 : 0,
    discount: 0,
    shipping: 0,
    cur: "₹",
    notes: k.notes,
    extra: (k.extra ?? []).map((e) => e[1]),
    logo: "",
    accent: "#1f2937",
  })
  const [d, setD] = useState<Doc>(blank)
  const loaded = useRef(false)
  useEffect(() => {
    try {
      const s = localStorage.getItem(key)
      if (s) setD({ ...blank(), ...JSON.parse(s) })
    } catch {}
    loaded.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (loaded.current) localStorage.setItem(key, JSON.stringify(d))
  }, [d, key])
  const set = <K extends keyof Doc>(f: K, v: Doc[K]) => setD((p) => ({ ...p, [f]: v }))
  const setItem = (i: number, p: Partial<Item>) => set("items", d.items.map((it, j) => (j === i ? { ...it, ...p } : it)))

  const sub = d.items.reduce((a, it) => a + (it.qty || 0) * (it.price || 0), 0)
  const disc = (sub * (d.discount || 0)) / 100
  const tax = ((sub - disc) * (d.tax || 0)) / 100
  const total = sub - disc + tax + (d.shipping || 0)
  const m = (x: number) => money(slug === "credit-note" ? -Math.abs(x) : x, d.cur)

  const html = useMemo(() => docHtml(k, d, { sub, disc, tax, total }, m), [k, d, sub, disc, tax, total]) // eslint-disable-line react-hooks/exhaustive-deps

  function print() {
    const f = document.createElement("iframe")
    f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"
    document.body.appendChild(f)
    f.contentDocument!.open()
    f.contentDocument!.write(html)
    f.contentDocument!.close()
    setTimeout(() => {
      f.contentWindow!.focus()
      f.contentWindow!.print()
      setTimeout(() => f.remove(), 1000)
    }, 300)
  }
  async function pdf() {
    const b = await docPdf(k, d, { sub, disc, tax, total }, slug === "credit-note")
    save(b, `${d.number || k.title}.pdf`)
  }
  const cols = k.expense ? "grid-cols-[6.5rem_1fr_6rem_6rem_2rem]" : k.prices ? "grid-cols-[1fr_4.5rem_6rem_2rem]" : "grid-cols-[1fr_5rem_2rem]"

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Panel title="Details" action={<Btn variant="ghost" className="py-1 text-xs" onClick={() => confirm("Start a blank document? Your saved draft will be replaced.") && setD({ ...blank(), items: [{ desc: "", qty: 1, price: 0 }], from: "", to: "", extra: d.extra.map(() => "") })}>Clear</Btn>}>
          <div className="grid gap-3 sm:grid-cols-3">
            <L t={`${k.title} no.`}><input className={field} value={d.number} onChange={(e) => set("number", e.target.value)} /></L>
            <L t="Date"><input type="date" className={field} value={d.date} onChange={(e) => set("date", e.target.value)} /></L>
            {k.dueLabel && <L t={k.dueLabel}><input type="date" className={field} value={d.due} onChange={(e) => set("due", e.target.value)} /></L>}
            {(k.extra ?? []).map(([label], i) => (
              <L key={label} t={label}><input className={field} value={d.extra[i] ?? ""} onChange={(e) => set("extra", d.extra.map((x, j) => (j === i ? e.target.value : x)))} /></L>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <L t={k.from}><textarea rows={4} className={field} value={d.from} onChange={(e) => set("from", e.target.value)} /></L>
            <L t={k.to}><textarea rows={4} className={field} value={d.to} onChange={(e) => set("to", e.target.value)} /></L>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm hover:bg-muted">
              <ImagePlus className="size-4" /> {d.logo ? "Change logo" : "Add logo"}
              <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => {
                const f = e.target.files?.[0]
                if (!f) return
                const r = new FileReader()
                r.onload = () => set("logo", String(r.result))
                r.readAsDataURL(f)
              }} />
            </label>
            {d.logo && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => set("logo", "")}>Remove logo</button>}
            <L t="Accent"><input type="color" value={d.accent} onChange={(e) => set("accent", e.target.value)} className="h-9 w-14 cursor-pointer rounded-lg border bg-background p-1" /></L>
            {k.prices && (
              <L t="Currency">
                <select className={cn(field, "w-24")} value={d.cur} onChange={(e) => set("cur", e.target.value)}>
                  {["₹", "$", "€", "£", "¥", "A$", "C$", "AED ", ""].map((c) => <option key={c} value={c}>{c || "none"}</option>)}
                </select>
              </L>
            )}
          </div>
        </Panel>
        <Panel title={k.hours ? "Hours" : k.expense ? "Expenses" : "Items"}>
          <div className="space-y-2">
            <div className={cn("grid gap-2", cols, kicker)}>
              {k.expense && <span>Date</span>}
              <span>{k.expense ? "Description" : "Item"}</span>
              {!k.expense && <span>{k.hours ? "Hours" : "Qty"}</span>}
              {k.prices && <span>{k.expense ? "Category" : k.hours ? "Rate / hr" : "Price"}</span>}
              {k.expense && <span>Amount</span>}
              <span />
            </div>
            {d.items.map((it, i) => (
              <div key={i} className={cn("grid items-center gap-2", cols)}>
                {k.expense && <input type="date" className={cn(field, "px-2")} value={it.date ?? ""} onChange={(e) => setItem(i, { date: e.target.value })} />}
                <input className={field} value={it.desc} placeholder="Description" onChange={(e) => setItem(i, { desc: e.target.value })} />
                {!k.expense && <input type="number" step="any" className={field} value={it.qty} onChange={(e) => setItem(i, { qty: +e.target.value })} />}
                {k.expense && <input className={field} value={it.cat ?? ""} placeholder="Travel" onChange={(e) => setItem(i, { cat: e.target.value })} />}
                {k.prices && <input type="number" step="any" className={field} value={it.price} onChange={(e) => setItem(i, { price: +e.target.value, ...(k.expense ? { qty: 1 } : {}) })} />}
                <button type="button" aria-label="Remove row" className="text-muted-foreground hover:text-red-600" onClick={() => set("items", d.items.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            <Btn variant="ghost" onClick={() => set("items", [...d.items, { desc: "", qty: 1, price: 0, date: iso() }])}>
              <Plus className="size-4" /> Add row
            </Btn>
          </div>
          {k.prices && !k.expense && (
            <div className="mt-4 grid grid-cols-3 gap-3 border-t pt-4">
              <L t="Discount %"><input type="number" step="any" className={field} value={d.discount} onChange={(e) => set("discount", +e.target.value)} /></L>
              {k.tax && <L t="Tax / GST %"><input type="number" step="any" className={field} value={d.tax} onChange={(e) => set("tax", +e.target.value)} /></L>}
              <L t="Shipping"><input type="number" step="any" className={field} value={d.shipping} onChange={(e) => set("shipping", +e.target.value)} /></L>
            </div>
          )}
          <L t="Notes" className="mt-4"><textarea rows={3} className={field} value={d.notes} onChange={(e) => set("notes", e.target.value)} /></L>
        </Panel>
      </div>
      <Panel
        title="Preview"
        className="xl:sticky xl:top-6"
        action={
          <>
            <Btn variant="ghost" className="py-1 text-xs" onClick={print}><Printer className="size-3.5" /> Print</Btn>
            <Btn className="py-1 text-xs" onClick={pdf}>Download PDF</Btn>
          </>
        }
      >
        <iframe title="Document preview" srcDoc={html} className="aspect-[1/1.414] w-full rounded-xl border bg-white" />
        <p className="mt-2 text-xs text-muted-foreground">Your draft is saved in this browser only. Nothing is sent anywhere.</p>
      </Panel>
    </div>
  )
}
function L({ t, children, className }: { t: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className={kicker}>{t}</span>
      <div className="mt-1">{children}</div>
    </label>
  )
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)
type Tot = { sub: number; disc: number; tax: number; total: number }
function docHtml(k: Kind, d: Doc, t: Tot, m: (x: number) => string) {
  const fmtD = (s: string) => (s ? new Date(s + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "")
  const rows = d.items
    .filter((i) => i.desc || i.price)
    .map((i, n) =>
      k.expense
        ? `<tr><td>${fmtD(i.date ?? "")}</td><td>${esc(i.desc)}</td><td>${esc(i.cat ?? "")}</td><td class=r>${m(i.price)}</td></tr>`
        : `<tr><td class=mut>${n + 1}</td><td>${esc(i.desc)}</td><td class=r>${num(i.qty, 2)}</td>${k.prices ? `<td class=r>${m(i.price)}</td><td class=r>${m(i.qty * i.price)}</td>` : ""}</tr>`
    )
    .join("")
  const head = k.expense ? "<th>Date</th><th>Description</th><th>Category</th><th class=r>Amount</th>" : `<th>#</th><th>${k.hours ? "Work" : "Item"}</th><th class=r>${k.hours ? "Hours" : "Qty"}</th>${k.prices ? `<th class=r>${k.hours ? "Rate" : "Price"}</th><th class=r>Amount</th>` : ""}`
  const totals = !k.prices
    ? `<p class=mut>Total items: ${d.items.reduce((a, i) => a + (i.qty || 0), 0)}</p>`
    : `<table class=tot>
      ${k.expense ? "" : `<tr><td>Subtotal</td><td class=r>${m(t.sub)}</td></tr>`}
      ${t.disc ? `<tr><td>Discount (${d.discount}%)</td><td class=r>−${m(t.disc)}</td></tr>` : ""}
      ${k.tax && d.tax ? `<tr><td>Tax (${d.tax}%)</td><td class=r>${m(t.tax)}</td></tr>` : ""}
      ${d.shipping ? `<tr><td>Shipping</td><td class=r>${m(d.shipping)}</td></tr>` : ""}
      <tr class=grand><td>${k.title === "Credit Note" ? "Credit" : k.title === "Receipt" ? "Paid" : "Total"}</td><td class=r>${m(t.total)}</td></tr>
    </table>`
  const meta = [[`${k.title} no.`, d.number], ["Date", fmtD(d.date)], ...(k.dueLabel ? [[k.dueLabel, fmtD(d.due)]] : []), ...(k.extra ?? []).map(([l], i) => [l, d.extra[i] ?? ""])].filter(([, v]) => v)
  return `<!doctype html><html><head><meta charset=utf-8><title>${esc(d.number)}</title><style>
  @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:13px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c1917;margin:0;padding:28px}
  h1{font:600 30px/1 Georgia,serif;margin:0;color:${d.accent}}.top{display:flex;justify-content:space-between;gap:24px;align-items:flex-start}
  .logo{max-height:56px;max-width:180px;margin-bottom:12px}.meta{text-align:right}.meta div{color:#57534e}.meta b{color:#1c1917;font-weight:600}
  .parties{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:28px 0}.k{font:600 10px/1 ui-monospace,monospace;letter-spacing:.18em;text-transform:uppercase;color:#78716c;margin-bottom:6px}
  pre{font:inherit;white-space:pre-wrap;margin:0}table{width:100%;border-collapse:collapse}th{font:600 10px ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#78716c;text-align:left;padding:8px;border-bottom:2px solid ${d.accent}}
  td{padding:9px 8px;border-bottom:1px solid #e7e5e4;vertical-align:top}.r{text-align:right;white-space:nowrap}.mut{color:#a8a29e}
  .tot{width:auto;margin:18px 0 0 auto;min-width:260px}.tot td{border:0;padding:4px 8px}.grand td{border-top:2px solid ${d.accent};font-weight:700;font-size:16px;padding-top:10px}
  .words{text-align:right;color:#57534e;font-size:12px;margin-top:4px}.notes{margin-top:32px;padding-top:16px;border-top:1px solid #e7e5e4;color:#44403c}.sign{margin-top:56px;display:flex;justify-content:flex-end}.sign div{border-top:1px solid #a8a29e;padding-top:6px;width:200px;text-align:center;color:#78716c;font-size:12px}
  </style></head><body>
  <div class=top><div>${d.logo ? `<img class=logo src="${d.logo}">` : ""}<h1>${k.title}</h1></div><div class=meta>${meta.map(([l, v]) => `<div>${esc(l)}: <b>${esc(v)}</b></div>`).join("")}</div></div>
  <div class=parties><div><div class=k>${k.from}</div><pre>${esc(d.from)}</pre></div><div><div class=k>${k.to}</div><pre>${esc(d.to)}</pre></div></div>
  <table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>${totals}
  ${k.prices && d.cur === "₹" ? `<p class=words>Rupees ${numberToWords(Math.floor(t.total), "indian")}${Math.round((t.total % 1) * 100) ? ` and ${numberToWords(Math.round((t.total % 1) * 100))} paise` : ""} only</p>` : ""}
  ${d.notes ? `<div class=notes><div class=k>Notes</div><pre>${esc(d.notes)}</pre></div>` : ""}
  ${k.sign ? `<div class=sign><div>Authorised signature</div></div>` : ""}
  </body></html>`
}
async function docPdf(k: Kind, d: Doc, t: Tot, neg: boolean) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const serif = await pdf.embedFont(StandardFonts.TimesRoman)
  const clean = (s: string) => s.replace(/₹/g, "Rs. ").replace(/[−–—]/g, "-").replace(/[^\x20-\x7e\xa0-\xff€£¥•]/g, "")
  const cur = clean(d.cur)
  const mm = (x: number) => clean(money(neg ? -Math.abs(x) : x, cur))
  const hex = d.accent.replace("#", "")
  const accent = rgb(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255)
  const grey = rgb(0.45, 0.43, 0.41)
  let page = pdf.addPage([595.28, 841.89])
  const W = 595.28
  const M = 48
  let y = 841.89 - M
  const text = (s: string, x: number, yy: number, o: { size?: number; f?: typeof font; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const f = o.f ?? font
    const size = o.size ?? 10
    const c = clean(s)
    page.drawText(c, { x: o.right ? x - f.widthOfTextAtSize(c, size) : x, y: yy, size, font: f, color: o.color ?? rgb(0.11, 0.1, 0.09) })
  }
  const wrap = (s: string, width: number, size = 10, f = font) => {
    const out: string[] = []
    for (const para of clean(s).split("\n")) {
      let line = ""
      for (const w of para.split(" ")) {
        const t2 = line ? line + " " + w : w
        if (f.widthOfTextAtSize(t2, size) > width && line) {
          out.push(line)
          line = w
        } else line = t2
      }
      out.push(line)
    }
    return out
  }
  if (d.logo) {
    try {
      const bytes = Uint8Array.from(atob(d.logo.split(",")[1]), (c) => c.charCodeAt(0))
      const img = d.logo.startsWith("data:image/png") ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)
      const s = Math.min(40 / img.height, 140 / img.width)
      page.drawImage(img, { x: M, y: y - img.height * s, width: img.width * s, height: img.height * s })
      y -= img.height * s + 10
    } catch {}
  }
  text(k.title, M, y - 26, { size: 26, f: serif, color: accent })
  const meta = [[`${k.title} no.`, d.number], ["Date", d.date], ...(k.dueLabel ? [[k.dueLabel, d.due]] : []), ...(k.extra ?? []).map(([l], i) => [l, d.extra[i] ?? ""])].filter(([, v]) => v)
  let my = y - 4
  for (const [l, v] of meta) {
    text(`${l}: `, W - M - bold.widthOfTextAtSize(clean(v), 10), my - 10, { color: grey, right: true })
    text(v, W - M, my - 10, { f: bold, right: true })
    my -= 15
  }
  y = Math.min(y - 50, my - 10) - 20
  const colW = (W - 2 * M - 24) / 2
  text(k.from.toUpperCase(), M, y, { size: 8, f: bold, color: grey })
  text(k.to.toUpperCase(), M + colW + 24, y, { size: 8, f: bold, color: grey })
  const a = wrap(d.from, colW)
  const b = wrap(d.to, colW)
  a.forEach((l, i) => text(l, M, y - 16 - i * 14))
  b.forEach((l, i) => text(l, M + colW + 24, y - 16 - i * 14))
  y -= 16 + Math.max(a.length, b.length) * 14 + 24
  const cols: [string, number, boolean][] = k.expense
    ? [["DATE", M, false], ["DESCRIPTION", M + 75, false], ["CATEGORY", M + 330, false], ["AMOUNT", W - M, true]]
    : k.prices
      ? [["#", M, false], [k.hours ? "WORK" : "ITEM", M + 22, false], [k.hours ? "HOURS" : "QTY", M + 330, true], [k.hours ? "RATE" : "PRICE", M + 415, true], ["AMOUNT", W - M, true]]
      : [["#", M, false], ["ITEM", M + 22, false], ["QTY", W - M, true]]
  const header = () => {
    cols.forEach(([h, x, r]) => text(h, x, y, { size: 8, f: bold, color: grey, right: r }))
    page.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 1.5, color: accent })
    y -= 22
  }
  header()
  d.items.filter((i) => i.desc || i.price).forEach((it, n) => {
    const descW = k.expense ? 245 : k.prices ? 250 : 400
    const lines = wrap(it.desc, descW)
    if (y - lines.length * 13 < M + 120) {
      page = pdf.addPage([595.28, 841.89])
      y = 841.89 - M
      header()
    }
    const vals: string[] = k.expense ? [it.date ?? "", "", it.cat ?? "", mm(it.price)] : k.prices ? [String(n + 1), "", num(it.qty), mm(it.price), mm(it.qty * it.price)] : [String(n + 1), "", num(it.qty)]
    cols.forEach(([, x, r], ci) => ci !== 1 && text(vals[ci], x, y, { right: r, color: ci === 0 && !k.expense ? grey : undefined }))
    lines.forEach((l, li) => text(l, cols[1][1], y - li * 13))
    y -= lines.length * 13 + 6
    page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.5, color: rgb(0.9, 0.89, 0.88) })
    y -= 12
  })
  if (k.prices) {
    const tr: [string, string, boolean?][] = [
      ...(k.expense ? [] : [["Subtotal", mm(t.sub)] as [string, string]]),
      ...(t.disc ? [[`Discount (${d.discount}%)`, "-" + mm(t.disc)] as [string, string]] : []),
      ...(k.tax && d.tax ? [[`Tax (${d.tax}%)`, mm(t.tax)] as [string, string]] : []),
      ...(d.shipping ? [["Shipping", mm(d.shipping)] as [string, string]] : []),
      [k.title === "Credit Note" ? "Credit" : k.title === "Receipt" ? "Paid" : "Total", mm(t.total), true],
    ]
    y -= 4
    for (const [l, v, g] of tr) {
      if (g) {
        page.drawLine({ start: { x: W - M - 220, y: y + 12 }, end: { x: W - M, y: y + 12 }, thickness: 1.5, color: accent })
        y -= 4
      }
      text(l, W - M - 220, y, { f: g ? bold : font, size: g ? 13 : 10 })
      text(v, W - M, y, { f: g ? bold : font, size: g ? 13 : 10, right: true })
      y -= g ? 20 : 15
    }
  }
  if (d.notes) {
    y -= 14
    text("NOTES", M, y, { size: 8, f: bold, color: grey })
    wrap(d.notes, W - 2 * M).forEach((l, i) => text(l, M, y - 15 - i * 13, { color: rgb(0.27, 0.25, 0.24) }))
  }
  if (k.sign) {
    page.drawLine({ start: { x: W - M - 170, y: M + 30 }, end: { x: W - M, y: M + 30 }, thickness: 0.7, color: grey })
    text("Authorised signature", W - M - 85 + font.widthOfTextAtSize("Authorised signature", 9) / 2, M + 16, { size: 9, color: grey, right: true })
  }
  pdf.setTitle(`${k.title} ${d.number}`)
  pdf.setCreator("dhruvagrawat.com tools")
  return new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" })
}

/* ── money calculators ───────────────────────────────────────────────────── */
const specs: SpecMap = {
  ...Object.fromEntries(Object.keys(KINDS).map((s) => [s, { type: "custom", C: () => <DocMaker slug={s} /> }])),
  "mortgage-calculator": calc([N("price", "Home price", 8000000), N("down", "Down payment", 20, { suffix: "%" }), N("r", "Interest rate", 8.5, { suffix: "%" }), N("y", "Term (years)", 20), N("tax", "Property tax + insurance per year", 30000), CUR], (v) => {
    need(v.price, v.down, v.r, v.y)
    const p = v.price * (1 - v.down / 100)
    const n = v.y * 12
    const r = v.r / 1200
    const m = r ? (p * r * (1 + r) ** n) / ((1 + r) ** n - 1) : p / n
    const rows: (string | number)[][] = []
    let bal = p
    for (let yr = 1; yr <= v.y; yr++) {
      let pi = 0
      let ii = 0
      for (let k = 0; k < 12; k++) {
        const int = bal * r
        ii += int
        pi += m - int
        bal = Math.max(0, bal - (m - int))
      }
      rows.push([yr, money(pi, v.cur), money(ii, v.cur), money(bal, v.cur)])
    }
    return { stats: [{ label: "Monthly payment", value: money(m + (v.tax || 0) / 12, v.cur), big: true, hint: `${money(m, v.cur)} loan + ${money((v.tax || 0) / 12, v.cur)} tax & insurance` }, { label: "Loan amount", value: money(p, v.cur) }, { label: "Total interest", value: money(m * n - p, v.cur) }, { label: "Down payment", value: money(v.price - p, v.cur) }], table: { head: ["Year", "Principal paid", "Interest paid", "Balance"], rows } }
  }),
  "amount-in-words": calc([N("v", "Amount", 125450.75), { key: "cur", label: "Currency", type: "select", def: "INR", choices: [["INR", "Indian Rupees"], ["USD", "US Dollars"], ["EUR", "Euros"], ["GBP", "Pounds"]] }], (v) => {
    need(v.v)
    const names: Record<string, [string, string, "indian" | "intl"]> = { INR: ["rupees", "paise", "indian"], USD: ["dollars", "cents", "intl"], EUR: ["euros", "cents", "intl"], GBP: ["pounds", "pence", "intl"] }
    const [a, b, sys] = names[v.cur]
    const whole = Math.floor(Math.abs(v.v))
    const frac = Math.round((Math.abs(v.v) - whole) * 100)
    const s = `${numberToWords(whole, sys)} ${a}${frac ? ` and ${numberToWords(frac)} ${b}` : ""} only`
    const cap = s.replace(/^./, (c) => c.toUpperCase())
    return { stats: [{ label: "In words", value: v.cur === "INR" ? `Rupees ${s.replace(/ rupees/, "")}`.replace(/^./, (c) => c.toUpperCase()) : cap, big: true }, { label: "Title case", value: cap.replace(/\b[a-z]/g, (c) => c.toUpperCase()) }, { label: "Figures", value: v.v.toLocaleString(v.cur === "INR" ? "en-IN" : "en-US", { style: "currency", currency: v.cur }) }] }
  }),
  "vat-calculator": calc([N("a", "Amount", 1000), N("r", "VAT / GST rate", 18, { suffix: "%" }), { key: "mode", label: "The amount", type: "select", def: "add", choices: [["add", "excludes tax (add it)"], ["remove", "includes tax (take it out)"]] }, { key: "split", label: "Split into CGST + SGST", type: "bool", def: false }, CUR], (v) => {
    need(v.a, v.r)
    const net = v.mode === "add" ? v.a : v.a / (1 + v.r / 100)
    const tax = net * (v.r / 100)
    return { stats: [{ label: v.mode === "add" ? "Total with tax" : "Amount before tax", value: money(v.mode === "add" ? net + tax : net, v.cur), big: true }, { label: "Tax", value: money(tax, v.cur) }, ...(v.split ? [{ label: `CGST ${v.r / 2}%`, value: money(tax / 2, v.cur) }, { label: `SGST ${v.r / 2}%`, value: money(tax / 2, v.cur) }] : []), { label: "Net", value: money(net, v.cur) }, { label: "Gross", value: money(net + tax, v.cur) }] }
  }),
  "salary-calculator": calc([N("a", "Salary", 1200000), { key: "per", label: "Per", type: "select", def: "year", choices: ["hour", "day", "week", "month", "year"] }, N("h", "Hours per week", 40), N("d", "Days per week", 5), N("off", "Paid leave + holidays per year (days)", 0), CUR], (v) => {
    need(v.a, v.h, v.d)
    const weeks = 52
    const hoursYr = v.h * weeks - ((v.off || 0) * v.h) / v.d * 0
    const toYear: Record<string, number> = { hour: hoursYr, day: v.d * weeks, week: weeks, month: 12, year: 1 }
    const y = v.a * toYear[v.per]
    return { table: { head: ["Period", "Pay"], rows: [["Hourly", money(y / hoursYr, v.cur)], ["Daily", money(y / (v.d * weeks), v.cur)], ["Weekly", money(y / weeks, v.cur)], ["Fortnightly", money(y / 26, v.cur)], ["Monthly", money(y / 12, v.cur)], ["Quarterly", money(y / 4, v.cur)], ["Yearly", money(y, v.cur)]] }, stats: [{ label: "Yearly", value: money(y, v.cur), big: true }, { label: "Monthly", value: money(y / 12, v.cur) }, { label: "Hourly", value: money(y / hoursYr, v.cur) }], note: "Before tax. Hours are based on 52 working weeks." }
  }),
  "roi-calculator": calc([N("cost", "Amount invested", 100000), N("ret", "Amount returned", 135000), N("y", "Over how many years", 2), CUR], (v) => {
    need(v.cost, v.ret)
    const roi = ((v.ret - v.cost) / v.cost) * 100
    return { stats: [{ label: "ROI", value: `${num(roi)}%`, big: true }, { label: "Gain", value: money(v.ret - v.cost, v.cur) }, ...(v.y > 0 ? [{ label: "Annualised", value: `${num(((v.ret / v.cost) ** (1 / v.y) - 1) * 100)}%` }] : [])] }
  }),
  "freelance-rate-calculator": calc([N("income", "Take-home you want per year", 1800000), N("exp", "Business costs per year", 150000), N("tax", "Tax rate", 20, { suffix: "%" }), N("weeks", "Weeks off per year", 6), N("hrs", "Billable hours per week", 25), N("buffer", "Buffer for quiet months", 15, { suffix: "%" }), CUR], (v) => {
    need(v.income, v.exp, v.tax, v.weeks, v.hrs)
    const gross = (v.income / (1 - v.tax / 100) + v.exp) * (1 + (v.buffer || 0) / 100)
    const hours = (52 - v.weeks) * v.hrs
    const rate = gross / hours
    return { stats: [{ label: "Hourly rate", value: money(rate, v.cur), big: true }, { label: "Day rate (8h)", value: money(rate * 8, v.cur) }, { label: "Weekly", value: money(rate * v.hrs, v.cur) }, { label: "Revenue needed", value: money(gross, v.cur) }, { label: "Billable hours / year", value: hours.toLocaleString() }] }
  }),
  "profit-margin": calc([N("cost", "Cost", 600), N("price", "Selling price", 1000), CUR], (v) => {
    need(v.cost, v.price)
    const p = v.price - v.cost
    return { stats: [{ label: "Gross margin", value: `${num((p / v.price) * 100)}%`, big: true }, { label: "Profit", value: money(p, v.cur) }, { label: "Markup", value: `${num((p / v.cost) * 100)}%` }], table: { head: ["Target margin", "Price needed"], rows: [10, 20, 25, 30, 40, 50, 60].map((m) => [`${m}%`, money(v.cost / (1 - m / 100), v.cur)]) } }
  }),
  "markup-calculator": calc([N("cost", "Cost", 600), N("mk", "Markup", 50, { suffix: "%" }), CUR], (v) => {
    need(v.cost, v.mk)
    const price = v.cost * (1 + v.mk / 100)
    return { stats: [{ label: "Selling price", value: money(price, v.cur), big: true }, { label: "Profit", value: money(price - v.cost, v.cur) }, { label: "Margin", value: `${num(((price - v.cost) / price) * 100)}%` }] }
  }),
  "break-even-calculator": calc([N("fixed", "Fixed costs per month", 200000), N("price", "Price per unit", 1500), N("var", "Variable cost per unit", 700), CUR], (v) => {
    need(v.fixed, v.price, v.var)
    const cm = v.price - v.var
    if (cm <= 0) throw new Error("Price must be higher than the cost per unit, or you never break even")
    const u = v.fixed / cm
    return { stats: [{ label: "Break-even units", value: Math.ceil(u).toLocaleString(), big: true }, { label: "Break-even revenue", value: money(Math.ceil(u) * v.price, v.cur) }, { label: "Contribution per unit", value: money(cm, v.cur) }, { label: "Contribution margin", value: `${num((cm / v.price) * 100)}%` }] }
  }),
  "revenue-calculator": calc([N("units", "Units sold", 1200), N("price", "Price per unit", 499), N("ret", "Returns / refunds", 3, { suffix: "%" }), N("growth", "Monthly growth", 5, { suffix: "%" }), CUR], (v) => {
    need(v.units, v.price)
    const r = v.units * v.price * (1 - (v.ret || 0) / 100)
    const rows = Array.from({ length: 12 }, (_, i) => [`Month ${i + 1}`, money(r * (1 + (v.growth || 0) / 100) ** i, v.cur)])
    const yr = rows.reduce((a, _, i) => a + r * (1 + (v.growth || 0) / 100) ** i, 0)
    return { stats: [{ label: "Net revenue", value: money(r, v.cur), big: true }, { label: "Gross revenue", value: money(v.units * v.price, v.cur) }, { label: "12-month projection", value: money(yr, v.cur) }], table: { head: ["Month", "Revenue"], rows } }
  }),
  "commission-calculator": calc([N("sales", "Sales amount", 500000), N("rate", "Commission rate", 5, { suffix: "%" }), N("base", "Base pay", 30000), N("thr", "Commission only above", 0), CUR], (v) => {
    need(v.sales, v.rate)
    const c = (Math.max(0, v.sales - (v.thr || 0)) * v.rate) / 100
    return { stats: [{ label: "Commission", value: money(c, v.cur), big: true }, { label: "Total pay", value: money(c + (v.base || 0), v.cur) }, { label: "Effective rate", value: `${num((c / v.sales) * 100)}%` }] }
  }),
  "roas-calculator": calc([N("rev", "Revenue from ads", 250000), N("spend", "Ad spend", 50000), N("margin", "Profit margin", 40, { suffix: "%" }), CUR], (v) => {
    need(v.rev, v.spend)
    const roas = v.rev / v.spend
    return { stats: [{ label: "ROAS", value: `${num(roas)}x`, big: true, hint: `${money(roas, v.cur)} back for every ${money(1, v.cur)} spent` }, { label: "Break-even ROAS", value: v.margin ? `${num(100 / v.margin)}x` : "–" }, { label: "Profit after ads", value: money((v.rev * (v.margin || 0)) / 100 - v.spend, v.cur) }] }
  }),
  "conversion-rate": calc([N("conv", "Conversions", 87), N("visits", "Visitors", 4200), N("value", "Value per conversion", 1200), CUR], (v) => {
    need(v.conv, v.visits)
    return { stats: [{ label: "Conversion rate", value: `${num((v.conv / v.visits) * 100, 3)}%`, big: true }, { label: "Visitors per conversion", value: num(v.visits / v.conv, 1) }, { label: "Value per visitor", value: money((v.conv * (v.value || 0)) / v.visits, v.cur) }] }
  }),
  "ctr-calculator": calc([N("clicks", "Clicks", 320), N("imp", "Impressions", 25000)], (v) => {
    need(v.clicks, v.imp)
    return { stats: [{ label: "CTR", value: `${num((v.clicks / v.imp) * 100, 3)}%`, big: true }, { label: "Impressions per click", value: num(v.imp / v.clicks, 1) }] }
  }),
  "cpm-calculator": calc([N("cost", "Campaign cost", 15000), N("imp", "Impressions", 600000), CUR], (v) => {
    need(v.cost, v.imp)
    return { stats: [{ label: "CPM", value: money((v.cost / v.imp) * 1000, v.cur), big: true, hint: "Cost per 1,000 impressions" }, { label: "Cost per impression", value: money(v.cost / v.imp, v.cur) }] }
  }),
  "cpc-calculator": calc([N("cost", "Campaign cost", 15000), N("clicks", "Clicks", 1200), N("conv", "Conversions", 40), CUR], (v) => {
    need(v.cost, v.clicks)
    return { stats: [{ label: "CPC", value: money(v.cost / v.clicks, v.cur), big: true }, ...(v.conv ? [{ label: "Cost per conversion", value: money(v.cost / v.conv, v.cur) }, { label: "Click → conversion", value: `${num((v.conv / v.clicks) * 100)}%` }] : [])] }
  }),
}

export default specs
