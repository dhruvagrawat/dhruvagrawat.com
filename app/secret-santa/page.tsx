"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronRight, ClipboardPaste, Gift, Loader2, Plus, RotateCcw, Send, Sparkles, Trash2, X } from "lucide-react"

type Row = { id: number; name: string; email: string; wishlist: string }

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/
const MIN = 3
const MAX = 250

let nextId = 1
const blank = (): Row => ({ id: nextId++, name: "", email: "", wishlist: "" })

/** "Name, email" / "Name <email>" / "email" per line → rows */
function parsePasted(text: string): Row[] {
  return text
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      // any token with an @ is the email (even if incomplete, so the row gets flagged rather than mangled)
      const email = line.match(/[^\s<>(),;"]+@[^\s<>(),;"]*/)?.[0] ?? ""
      let name = line.replace(email, "").replace(/[<>(),;"\t]|\s-\s/g, " ").replace(/\s+/g, " ").trim()
      if (!name && email) name = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      return { ...blank(), name, email }
    })
    .filter((r) => r.name || r.email)
}

/* ── Falling snow, drawn in CSS so it costs nothing ───────────────────────── */
function Snow() {
  const reduce = useReducedMotion()
  const flakes = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: (i * 37) % 100,
        size: 3 + ((i * 7) % 6),
        duration: 9 + ((i * 13) % 12),
        delay: -((i * 5) % 18),
        drift: ((i % 5) - 2) * 14,
        opacity: 0.35 + ((i * 3) % 6) / 10,
      })),
    []
  )
  if (reduce) return null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="santa-flake absolute -top-4 rounded-full bg-white"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
      <style>{`
        @keyframes santa-fall { to { transform: translate3d(var(--drift), 760px, 0); } }
        .santa-flake { animation: santa-fall linear infinite; filter: blur(0.3px); }
      `}</style>
    </div>
  )
}

const inputCls =
  "w-full rounded-xl border border-red-200/70 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-red-400 focus:ring-4 focus:ring-red-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/35"

export default function SecretSantaPage() {
  const [group, setGroup] = useState("")
  const [rows, setRows] = useState<Row[]>(() => [blank(), blank(), blank()])
  const [budget, setBudget] = useState("")
  const [date, setDate] = useState("")
  const [message, setMessage] = useState("")
  const [organiser, setOrganiser] = useState("")
  const [honeypot, setHoneypot] = useState("")
  const [showWishlists, setShowWishlists] = useState(false)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [paste, setPaste] = useState("")
  const [touched, setTouched] = useState(false)
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle")
  const [error, setError] = useState("")
  const [sent, setSent] = useState(0)
  const lastRef = useRef<HTMLInputElement>(null)
  const [focusLast, setFocusLast] = useState(false)

  useEffect(() => {
    if (focusLast) {
      lastRef.current?.focus()
      setFocusLast(false)
    }
  }, [focusLast])

  const filled = rows.filter((r) => r.name.trim() || r.email.trim())
  const emails = filled.map((r) => r.email.trim().toLowerCase())
  const dupes = new Set(emails.filter((e, i) => e && emails.indexOf(e) !== i))
  const rowProblem = (r: Row) => {
    if (!r.name.trim() && !r.email.trim()) return ""
    if (!r.name.trim()) return "Add a name"
    if (!EMAIL_RE.test(r.email.trim())) return "Check the email"
    if (dupes.has(r.email.trim().toLowerCase())) return "Duplicate email"
    return ""
  }
  const problems = filled.map(rowProblem).filter(Boolean)
  const ready = group.trim() && filled.length >= MIN && filled.length <= MAX && problems.length === 0

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const remove = (id: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : [blank()]))
  const add = () => {
    setRows((rs) => [...rs, blank()])
    setFocusLast(true)
  }

  function importPasted() {
    const parsed = parsePasted(paste)
    if (!parsed.length) return
    setRows((rs) => [...rs.filter((r) => r.name.trim() || r.email.trim()), ...parsed])
    setPaste("")
    setPasteOpen(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTouched(true)
    setError("")
    if (!group.trim()) return setError("Give your group a name, it goes in everyone's email.")
    if (filled.length < MIN) return setError(`Add at least ${MIN} people.`)
    if (filled.length > MAX) return setError(`Up to ${MAX} people per draw.`)
    if (problems.length) return setError("A few rows need fixing (they're marked in red).")

    setStatus("sending")
    try {
      const res = await fetch("/api/secret-santa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group,
          participants: filled.map(({ name, email, wishlist }) => ({ name, email, wishlist: showWishlists ? wishlist : "" })),
          budget,
          date,
          message,
          organiser,
          website: honeypot,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't send the emails. Please try again.")
      setSent(json.sent ?? filled.length)
      setStatus("done")
      setTimeout(() => document.getElementById("santa-result")?.scrollIntoView({ behavior: "smooth", block: "center" }), 350)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.")
      setStatus("idle")
    }
  }

  function startOver() {
    setStatus("idle")
    setRows([blank(), blank(), blank()])
    setGroup("")
    setBudget("")
    setDate("")
    setMessage("")
    setTouched(false)
  }

  return (
    <div className="mx-auto max-w-4xl px-3 pt-6 sm:px-4">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <ChevronRight className="size-3" aria-hidden />
        <Link href="/tools" className="hover:text-foreground">Tools</Link>
        <ChevronRight className="size-3" aria-hidden />
        <span className="text-foreground">Secret Santa</span>
      </nav>

      {/* ── Hero ── */}
      <header className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-red-600 via-red-700 to-rose-900 px-6 pb-10 pt-12 text-white shadow-[0_40px_100px_-40px_rgba(185,28,28,0.8)] sm:px-12 sm:pt-16">
        <div aria-hidden className="absolute -left-24 -top-24 size-72 rounded-full bg-amber-300/25 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -right-16 size-96 rounded-full bg-emerald-500/30 blur-3xl" />
        <Snow />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-3 bg-[repeating-linear-gradient(90deg,#16a34a_0_18px,#fff_18px_36px,#dc2626_36px_54px,#fff_54px_72px)] opacity-90" />

        <div className="relative">
          <motion.div
            initial={{ rotate: -12, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 12 }}
            className="mb-6 inline-flex size-16 items-center justify-center rounded-2xl bg-white/15 text-4xl ring-1 ring-white/30 backdrop-blur"
          >
            🎅
          </motion.div>
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-red-100">Free · No sign-up · Nothing stored</p>
          <h1 className="mt-3 font-display text-5xl leading-[0.95] sm:text-7xl">
            Secret Santa,
            <br />
            <span className="bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-300 bg-clip-text text-transparent">sorted in a minute.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-red-50/90">
            Add everyone&apos;s name and email, press draw, and each person gets a festive email telling them who they&apos;re buying for.
            Nobody draws themselves, and not even you can peek.
          </p>

          <ol className="mt-8 grid gap-3 text-sm sm:grid-cols-3">
            {[
              ["📝", "Add your people", "Names and emails, as many as you like"],
              ["🎲", "We draw names", "Random, fair, nobody gets themselves"],
              ["📬", "Everyone gets an email", "Only they see who they got"],
            ].map(([icon, title, text], i) => (
              <li key={title} className="flex gap-3 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm">
                <span className="text-2xl" aria-hidden>{icon}</span>
                <span>
                  <span className="block font-semibold">
                    <span className="mr-1 text-amber-200">{i + 1}.</span>
                    {title}
                  </span>
                  <span className="text-red-100/80">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {status === "done" ? (
          <motion.section
            key="done"
            id="santa-result"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="relative mt-8 overflow-hidden rounded-[2rem] border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-red-50 p-8 text-center sm:p-12 dark:border-emerald-900/50 dark:from-emerald-950/40 dark:via-background dark:to-red-950/30"
            aria-live="polite"
          >
            <Confetti />
            <motion.div
              initial={{ scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.1 }}
              className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-gradient-to-br from-red-500 to-red-700 text-4xl shadow-lg"
            >
              🎁
            </motion.div>
            <h2 className="mt-6 font-display text-4xl sm:text-5xl">The elves are on their way!</h2>
            <p className="mx-auto mt-4 max-w-md text-lg text-muted-foreground">
              We sent <strong className="text-foreground">{sent} emails</strong> for <strong className="text-foreground">{group}</strong>. Each person
              only sees their own match, so the secret is safe, even from you.
            </p>
            <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
              Tell everyone to check their spam or promotions folder if it isn&apos;t in their inbox within a few minutes.
            </p>
            <button
              type="button"
              onClick={startOver}
              className="mt-8 inline-flex items-center gap-2 rounded-full border bg-background px-5 py-2.5 text-sm font-medium hover:bg-muted"
            >
              <RotateCcw className="size-4" /> Run another draw
            </button>
          </motion.section>
        ) : (
          <motion.form key="form" onSubmit={submit} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-8 space-y-6">
            {/* honeypot */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="absolute -left-[9999px] size-px opacity-0"
              aria-hidden
            />

            {/* ── Group ── */}
            <Card step="1" title="Name your group" hint="It shows up in everyone's email.">
              <input
                className={`${inputCls} text-lg font-medium ${touched && !group.trim() ? "border-red-500" : ""}`}
                placeholder="e.g. The Sharma Family, Team Phoenix, Flat 4B"
                value={group}
                maxLength={60}
                onChange={(e) => setGroup(e.target.value)}
                aria-label="Group name"
              />
            </Card>

            {/* ── People ── */}
            <Card
              step="2"
              title="Who's playing?"
              hint={`${filled.length} ${filled.length === 1 ? "person" : "people"} added${filled.length < MIN ? ` · at least ${MIN} needed` : ""}`}
              action={
                <button
                  type="button"
                  onClick={() => setPasteOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {pasteOpen ? <X className="size-3.5" /> : <ClipboardPaste className="size-3.5" />}
                  {pasteOpen ? "Close" : "Paste a list"}
                </button>
              }
            >
              <AnimatePresence initial={false}>
                {pasteOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="mb-5 rounded-2xl border border-dashed border-red-300 bg-red-50/60 p-4 dark:border-red-900 dark:bg-red-950/20">
                      <p className="mb-2 text-sm text-muted-foreground">
                        One person per line, like <code className="rounded bg-background px-1">Priya, priya@gmail.com</code> or just the email.
                      </p>
                      <textarea
                        className={`${inputCls} min-h-32 font-mono text-sm`}
                        placeholder={"Priya Sharma, priya@gmail.com\nRahul <rahul@outlook.com>\nanna@company.com"}
                        value={paste}
                        onChange={(e) => setPaste(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={importPasted}
                        disabled={!paste.trim()}
                        className="mt-3 inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40"
                      >
                        <Plus className="size-4" /> Add {parsePasted(paste).length || ""} people
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <ul className="space-y-2.5">
                <AnimatePresence initial={false}>
                  {rows.map((r, i) => {
                    const problem = touched || (r.name && r.email) ? rowProblem(r) : ""
                    return (
                      <motion.li
                        key={r.id}
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 30, transition: { duration: 0.15 } }}
                        className="group"
                      >
                        <div className="flex items-start gap-2 sm:gap-3">
                          <span
                            aria-hidden
                            className={`mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              i % 2 ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                            }`}
                          >
                            {i + 1}
                          </span>
                          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_1.4fr]">
                            <input
                              ref={i === rows.length - 1 ? lastRef : undefined}
                              className={`${inputCls} ${problem === "Add a name" ? "border-red-500" : ""}`}
                              placeholder="Name"
                              value={r.name}
                              maxLength={50}
                              onChange={(e) => update(r.id, { name: e.target.value })}
                              aria-label={`Person ${i + 1} name`}
                            />
                            <input
                              type="email"
                              inputMode="email"
                              autoComplete="off"
                              className={`${inputCls} ${problem && problem !== "Add a name" ? "border-red-500" : ""}`}
                              placeholder="email@example.com"
                              value={r.email}
                              maxLength={254}
                              onChange={(e) => update(r.id, { email: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && i === rows.length - 1) {
                                  e.preventDefault()
                                  add()
                                }
                              }}
                              aria-label={`Person ${i + 1} email`}
                            />
                            {showWishlists && (
                              <input
                                className={`${inputCls} text-sm sm:col-span-2`}
                                placeholder="Gift ideas for them (optional) — their Santa will see this"
                                value={r.wishlist}
                                maxLength={200}
                                onChange={(e) => update(r.id, { wishlist: e.target.value })}
                                aria-label={`Person ${i + 1} gift ideas`}
                              />
                            )}
                            {problem && <p className="text-xs font-medium text-red-600 sm:col-span-2">{problem}</p>}
                          </div>
                          <button
                            type="button"
                            onClick={() => remove(r.id)}
                            className="mt-1.5 flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                            aria-label={`Remove person ${i + 1}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={add}
                  disabled={rows.length >= MAX}
                  className="inline-flex items-center gap-2 rounded-full border-2 border-dashed border-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-700 transition hover:border-solid hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                >
                  <Plus className="size-4" /> Add person
                </button>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                  <input type="checkbox" checked={showWishlists} onChange={(e) => setShowWishlists(e.target.checked)} className="size-4 accent-red-600" />
                  Add gift ideas for each person
                </label>
              </div>
            </Card>

            {/* ── Details ── */}
            <Card step="3" title="The details" hint="All optional. They're added to every email.">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Budget">
                  <input className={inputCls} placeholder="e.g. ₹1,000 or $25" value={budget} maxLength={30} onChange={(e) => setBudget(e.target.value)} />
                </Field>
                <Field label="Gift exchange on">
                  <input className={inputCls} placeholder="e.g. Christmas Eve, 24 Dec" value={date} maxLength={40} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Field label="A note for everyone" className="sm:col-span-2">
                  <textarea
                    className={`${inputCls} min-h-24`}
                    placeholder="e.g. Bring your gift wrapped to the party! Something handmade gets bonus points 🎄"
                    value={message}
                    maxLength={500}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </Field>
                <Field label="Your name (signs the note)">
                  <input className={inputCls} placeholder="e.g. Dhruv" value={organiser} maxLength={50} onChange={(e) => setOrganiser(e.target.value)} />
                </Field>
              </div>
            </Card>

            {/* ── Submit ── */}
            <div className="sticky bottom-24 z-20 sm:bottom-24">
              <div className="rounded-[1.75rem] border bg-card/90 p-3 shadow-xl backdrop-blur-xl sm:flex sm:items-center sm:gap-4 sm:p-3 sm:pl-6">
                <p className="mb-3 px-2 text-sm text-muted-foreground sm:mb-0 sm:flex-1 sm:px-0">
                  {error ? (
                    <span role="alert" className="font-medium text-red-600">{error}</span>
                  ) : ready ? (
                    <>
                      <Sparkles className="mr-1 inline size-4 text-amber-500" />
                      Ready! <strong className="text-foreground">{filled.length} emails</strong> will go out for <strong className="text-foreground">{group}</strong>.
                    </>
                  ) : (
                    <>Fill in a group name and at least {MIN} people to draw.</>
                  )}
                </p>
                <button
                  type="submit"
                  disabled={status === "sending"}
                  className="relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-red-600 via-red-500 to-red-600 px-7 py-3.5 text-base font-semibold text-white shadow-[0_10px_30px_-10px_rgba(220,38,38,0.8)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-12px_rgba(220,38,38,0.9)] disabled:translate-y-0 disabled:opacity-80 sm:w-auto"
                >
                  {status === "sending" ? (
                    <>
                      <Loader2 className="size-5 animate-spin" /> Drawing names…
                    </>
                  ) : (
                    <>
                      <Gift className="size-5" /> Draw names &amp; send emails <Send className="size-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <EmailPreview group={group} budget={budget} date={date} />
    </div>
  )
}

function Card({ step, title, hint, action, children }: { step: string; title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[1.75rem] border bg-card p-5 shadow-sm sm:p-7">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-red-700 font-display text-lg text-white shadow">
            {step}
          </span>
          <div>
            <h2 className="font-display text-2xl leading-tight">{title}</h2>
            {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Field({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

/** A small, friendly look at what lands in everyone's inbox. */
function EmailPreview({ group, budget, date }: { group: string; budget: string; date: string }) {
  return (
    <section className="mt-16" aria-labelledby="preview">
      <h2 id="preview" className="mb-1 font-display text-3xl">What everyone receives</h2>
      <p className="mb-6 text-muted-foreground">A private email, just for them. Here&apos;s a peek with made-up names.</p>
      <div className="rounded-[2rem] bg-gradient-to-br from-emerald-800 via-emerald-900 to-emerald-950 p-4 sm:p-8">
        <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white text-slate-700 shadow-2xl">
          <div className="bg-gradient-to-br from-red-600 via-red-700 to-red-900 px-6 py-8 text-center text-white">
            <div className="text-5xl">🎅</div>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.3em] text-red-100">Secret Santa · {group.trim() || "Your group"}</p>
            <p className="mt-2 font-serif text-2xl">Ho ho ho, Aisha!</p>
          </div>
          <div aria-hidden className="h-2.5 bg-[repeating-linear-gradient(90deg,#16a34a_0_18px,#fff_18px_36px,#dc2626_36px_54px,#fff_54px_72px)]" />
          <div className="px-6 py-7 text-center">
            <p className="text-sm">The names have been drawn. This year, you are the Secret Santa for…</p>
            <div className="mx-auto mt-4 w-fit rounded-2xl border-2 border-dashed border-red-300 bg-red-50 px-8 py-4">
              <div className="text-2xl">🎁</div>
              <div className="mt-1 font-serif text-3xl font-bold text-red-800">Kabir</div>
            </div>
            {(budget.trim() || date.trim()) && (
              <div className="mt-5 flex gap-2">
                {budget.trim() && (
                  <div className="flex-1 rounded-xl bg-orange-50 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-orange-800">Budget</div>
                    <div className="font-bold text-orange-950">{budget}</div>
                  </div>
                )}
                {date.trim() && (
                  <div className="flex-1 rounded-xl bg-orange-50 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-orange-800">Gift exchange</div>
                    <div className="font-bold text-orange-950">{date}</div>
                  </div>
                )}
              </div>
            )}
            <div className="mt-6 inline-block rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white">🤫 Shh… keep it a secret!</div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Confetti() {
  const reduce = useReducedMotion()
  const bits = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        x: ((i * 53) % 100) - 50,
        delay: (i % 10) * 0.04,
        color: ["#dc2626", "#16a34a", "#f59e0b", "#ffffff", "#ef4444"][i % 5],
        rotate: (i * 47) % 360,
      })),
    []
  )
  if (reduce) return null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-full">
      {bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute left-1/2 top-24 h-3 w-1.5 rounded-sm"
          style={{ backgroundColor: b.color, boxShadow: b.color === "#ffffff" ? "0 0 0 1px #e5e7eb" : undefined }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: `${b.x * 8}px`, y: [0, -140 - (i % 7) * 15, 320], opacity: [1, 1, 0], rotate: b.rotate + 360 }}
          transition={{ duration: 2.2, delay: b.delay, ease: "easeOut" }}
        />
      ))}
    </div>
  )
}
