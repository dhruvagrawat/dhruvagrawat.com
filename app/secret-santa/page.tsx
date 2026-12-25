"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardPaste,
  Gift,
  Lock,
  Mail,
  Plus,
  RotateCcw,
  Send,
  Shuffle,
  Trash2,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react"

type Row = { id: number; name: string; email: string; wishlist: string }

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/
const MIN = 3
const MAX = 100

const GROUP_IDEAS = ["Family Christmas", "Office Party", "Flatmates", "Best Friends", "Cousins Gang"]
const BUDGET_IDEAS = ["₹500", "₹1,000", "₹2,000", "$20", "$50"]
const AVATAR = [
  "bg-red-500 text-white",
  "bg-emerald-600 text-white",
  "bg-amber-400 text-amber-950",
  "bg-rose-700 text-white",
  "bg-teal-500 text-white",
  "bg-orange-500 text-white",
]

let nextId = 1
const blank = (): Row => ({ id: nextId++, name: "", email: "", wishlist: "" })
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?"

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
function Snow({ count = 36 }: { count?: number }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: (i * 37) % 100,
        size: 3 + ((i * 7) % 6),
        duration: 9 + ((i * 13) % 12),
        delay: -((i * 5) % 18),
        drift: ((i % 5) - 2) * 14,
        opacity: 0.35 + ((i * 3) % 6) / 10,
      })),
    [count]
  )
  // reduced motion hides the flakes in CSS: returning null here would differ from the server HTML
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
    </div>
  )
}

/** A string of fairy lights along the top of the hero. */
function Lights() {
  const colors = ["#fde047", "#f87171", "#4ade80", "#60a5fa", "#fb923c"]
  return (
    <svg aria-hidden className="absolute inset-x-0 top-0 h-12 w-full" viewBox="0 0 1000 48" preserveAspectRatio="none">
      <path d="M0 6 Q 50 30 100 8 T 200 8 T 300 8 T 400 8 T 500 8 T 600 8 T 700 8 T 800 8 T 900 8 T 1000 8" fill="none" stroke="rgba(0,0,0,.35)" strokeWidth="1.5" />
      {Array.from({ length: 20 }, (_, i) => {
        const x = 25 + i * 50
        const y = 20 + (i % 2 ? -2 : 2)
        return (
          <ellipse
            key={i}
            cx={x}
            cy={y}
            rx="5"
            ry="8"
            fill={colors[i % colors.length]}
            className="santa-bulb"
            style={{ animationDelay: `${(i % 5) * 0.4}s`, filter: `drop-shadow(0 0 6px ${colors[i % colors.length]})` }}
          />
        )
      })}
    </svg>
  )
}

const inputCls =
  "w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 shadow-[0_1px_0_rgba(0,0,0,0.03)] outline-none transition placeholder:text-slate-400 focus:border-red-400 focus:ring-4 focus:ring-red-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/35"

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
  const [sentTo, setSentTo] = useState<string[]>([])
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
  const valid = filled.filter((r) => !rowProblem(r))
  const problems = filled.length - valid.length
  const checks = [
    { ok: Boolean(group.trim()), label: "Group has a name" },
    { ok: filled.length >= MIN, label: `At least ${MIN} people` },
    { ok: filled.length > 0 && problems === 0, label: "Every email looks right" },
  ]
  const ready = checks.every((c) => c.ok) && filled.length <= MAX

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

  async function submit(e?: React.FormEvent) {
    e?.preventDefault()
    setTouched(true)
    setError("")
    if (!group.trim()) return setError("Give your group a name, it goes in everyone's email.")
    if (filled.length < MIN) return setError(`Add at least ${MIN} people.`)
    if (filled.length > MAX) return setError(`Up to ${MAX} people per draw.`)
    if (problems) return setError("A few rows need fixing (they're marked in red).")

    setStatus("sending")
    const started = Date.now()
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
      // let the shuffle play for a moment, it's half the fun
      await new Promise((r) => setTimeout(r, Math.max(0, 1800 - (Date.now() - started))))
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't send the emails. Please try again.")
      setSentTo(filled.map((r) => r.name.trim()))
      setStatus("done")
      setTimeout(() => document.getElementById("santa-top")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100)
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
    setSentTo([])
  }

  return (
    <div id="santa-top" className="mx-auto max-w-6xl scroll-mt-6 px-3 pt-6 sm:px-6">
      <style>{`
        @keyframes santa-fall { to { transform: translate3d(var(--drift), 900px, 0); } }
        .santa-flake { animation: santa-fall linear infinite; filter: blur(0.3px); }
        @keyframes santa-twinkle { 0%,100% { opacity: 1 } 50% { opacity: .35 } }
        .santa-bulb { animation: santa-twinkle 2s ease-in-out infinite; }
        @keyframes santa-wiggle { 0%,100% { transform: rotate(0) } 25% { transform: rotate(-8deg) } 75% { transform: rotate(8deg) } }
        .santa-wiggle:hover { animation: santa-wiggle .5s ease-in-out; }
        @media (prefers-reduced-motion: reduce) { .santa-bulb { animation: none } .santa-flake { display: none } }
      `}</style>

      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <ChevronRight className="size-3" aria-hidden />
        <Link href="/tools" className="hover:text-foreground">Tools</Link>
        <ChevronRight className="size-3" aria-hidden />
        <span className="text-foreground">Secret Santa</span>
      </nav>

      {/* ── Hero ── */}
      <header className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(120%_120%_at_0%_0%,#ef4444_0%,#b91c1c_40%,#7f1d1d_100%)] px-6 pb-12 pt-16 text-white shadow-[0_40px_100px_-40px_rgba(185,28,28,0.8)] sm:px-12 sm:pt-20">
        <Lights />
        <div aria-hidden className="absolute -bottom-40 -right-24 size-[28rem] rounded-full bg-emerald-500/25 blur-3xl" />
        <div aria-hidden className="absolute -left-20 top-10 size-72 rounded-full bg-amber-300/20 blur-3xl" />
        <Snow />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-3 bg-[repeating-linear-gradient(90deg,#16a34a_0_18px,#fff_18px_36px,#dc2626_36px_54px,#fff_54px_72px)]" />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.25em] text-red-50 ring-1 ring-white/20 backdrop-blur sm:text-[11px]">
              <Lock className="size-3" /> Free · No sign-up · Nothing stored
            </p>
            <h1 className="mt-5 font-display text-[3.2rem] leading-[0.92] sm:text-7xl">
              Secret Santa,
              <br />
              <span className="bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-300 bg-clip-text italic text-transparent">sorted in a minute.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-red-50/90">
              Add your people, press draw, and everyone gets a private email with who they&apos;re buying for. Nobody draws themselves, and not even you can peek.
            </p>
          </div>

          {/* stacked gift tags */}
          <div aria-hidden className="relative mx-auto hidden h-80 w-full max-w-xs sm:block">
            {[
              { name: "Aisha", rot: -8, x: "-6%", y: 0, bg: "bg-emerald-700" },
              { name: "Kabir", rot: 6, x: "46%", y: 36, bg: "bg-amber-300 text-amber-950" },
              { name: "You?", rot: -3, x: "14%", y: 150, bg: "bg-white text-red-700" },
            ].map((t, i) => (
              <motion.div
                key={t.name}
                initial={{ y: 30, opacity: 0, rotate: 0 }}
                animate={{ y: t.y, opacity: 1, rotate: t.rot }}
                transition={{ delay: 0.15 + i * 0.12, type: "spring", stiffness: 120, damping: 14 }}
                className={`absolute w-44 rounded-2xl p-4 shadow-2xl ring-1 ring-black/5 ${t.bg}`}
                style={{ left: t.x }}
              >
                <div className="flex items-center justify-between">
                  <span className="size-3 rounded-full bg-black/20 ring-2 ring-white/40" />
                  <Gift className="size-5 opacity-70" />
                </div>
                <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.25em] opacity-70">You&apos;re buying for</p>
                <p className="font-display text-3xl">{t.name}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {status === "done" ? (
          <Success key="done" group={group} names={sentTo} onAgain={startOver} />
        ) : (
          <motion.form
            key="form"
            onSubmit={submit}
            noValidate
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
          >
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

            <div className="min-w-0 space-y-6">
              {/* ── Group ── */}
              <Card step="1" title="Name your group" hint="It shows up in everyone's email.">
                <input
                  className={`${inputCls} py-3.5 font-display text-2xl ${touched && !group.trim() ? "border-red-500" : ""}`}
                  placeholder="e.g. The Sharma Family"
                  value={group}
                  maxLength={60}
                  onChange={(e) => setGroup(e.target.value)}
                  aria-label="Group name"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {GROUP_IDEAS.map((g) => (
                    <Chip key={g} active={group === g} onClick={() => setGroup(g)}>
                      {g}
                    </Chip>
                  ))}
                </div>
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
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {pasteOpen ? <X className="size-3.5" /> : <ClipboardPaste className="size-3.5" />}
                    {pasteOpen ? "Close" : "Paste a list"}
                  </button>
                }
              >
                <AnimatePresence initial={false}>
                  {pasteOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="mb-5 rounded-2xl border border-dashed border-red-300 bg-red-50/70 p-4 dark:border-red-900 dark:bg-red-950/20">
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

                <ul className="space-y-2">
                  <AnimatePresence initial={false}>
                    {rows.map((r, i) => {
                      const problem = touched || (r.name && r.email) ? rowProblem(r) : ""
                      const good = r.name.trim() && r.email.trim() && !rowProblem(r)
                      return (
                        <motion.li
                          key={r.id}
                          layout
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 30, transition: { duration: 0.15 } }}
                          className={`rounded-2xl border p-2 transition-colors sm:p-2.5 ${
                            problem ? "border-red-300 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20" : good ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/10" : "border-transparent bg-muted/40"
                          }`}
                        >
                          <div className="flex items-start gap-2 sm:gap-3">
                            <span
                              aria-hidden
                              className={`relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold shadow-sm ${
                                r.name.trim() ? AVATAR[i % AVATAR.length] : "border-2 border-dashed border-stone-300 text-stone-400 dark:border-white/20"
                              }`}
                            >
                              {r.name.trim() ? initials(r.name) : i + 1}
                              {good && (
                                <span className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-card">
                                  <Check className="size-2.5 text-white" strokeWidth={4} />
                                </span>
                              )}
                            </span>
                            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_1.35fr]">
                              <IconInput icon={<User className="size-4" />}>
                                <input
                                  ref={i === rows.length - 1 ? lastRef : undefined}
                                  className={`${inputCls} pl-9 ${problem === "Add a name" ? "border-red-400" : ""}`}
                                  placeholder="Name"
                                  value={r.name}
                                  maxLength={50}
                                  onChange={(e) => update(r.id, { name: e.target.value })}
                                  aria-label={`Person ${i + 1} name`}
                                />
                              </IconInput>
                              <IconInput icon={<Mail className="size-4" />}>
                                <input
                                  type="email"
                                  inputMode="email"
                                  autoComplete="off"
                                  className={`${inputCls} pl-9 ${problem && problem !== "Add a name" ? "border-red-400" : ""}`}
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
                              </IconInput>
                              {showWishlists && (
                                <IconInput icon={<Gift className="size-4" />} className="sm:col-span-2">
                                  <input
                                    className={`${inputCls} pl-9 text-sm`}
                                    placeholder="Gift ideas for them (optional), only their Santa sees this"
                                    value={r.wishlist}
                                    maxLength={200}
                                    onChange={(e) => update(r.id, { wishlist: e.target.value })}
                                    aria-label={`Person ${i + 1} gift ideas`}
                                  />
                                </IconInput>
                              )}
                              {problem && <p className="px-1 text-xs font-medium text-red-600 sm:col-span-2">{problem}</p>}
                            </div>
                            <button
                              type="button"
                              onClick={() => remove(r.id)}
                              className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/40"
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

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={add}
                    disabled={rows.length >= MAX}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-10px_rgba(5,150,105,0.9)] transition hover:-translate-y-0.5 hover:bg-emerald-700"
                  >
                    <Plus className="size-4" /> Add person
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                    <Toggle on={showWishlists} />
                    <input type="checkbox" checked={showWishlists} onChange={(e) => setShowWishlists(e.target.checked)} className="sr-only" />
                    Gift ideas for each person
                  </label>
                </div>
              </Card>

              {/* ── Details ── */}
              <Card step="3" title="The details" hint="All optional. They're added to every email.">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Budget">
                    <IconInput icon={<Wallet className="size-4" />}>
                      <input className={`${inputCls} pl-9`} placeholder="e.g. ₹1,000 or $25" value={budget} maxLength={30} onChange={(e) => setBudget(e.target.value)} />
                    </IconInput>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {BUDGET_IDEAS.map((b) => (
                        <Chip key={b} small active={budget === b} onClick={() => setBudget(b)}>
                          {b}
                        </Chip>
                      ))}
                    </div>
                  </Field>
                  <Field label="Gift exchange on">
                    <IconInput icon={<CalendarDays className="size-4" />}>
                      <input className={`${inputCls} pl-9`} placeholder="e.g. 24 Dec, at Mum's" value={date} maxLength={40} onChange={(e) => setDate(e.target.value)} />
                    </IconInput>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {["Christmas Eve", "25 Dec", "New Year's Eve"].map((d) => (
                        <Chip key={d} small active={date === d} onClick={() => setDate(d)}>
                          {d}
                        </Chip>
                      ))}
                    </div>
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
                    <IconInput icon={<User className="size-4" />}>
                      <input className={`${inputCls} pl-9`} placeholder="e.g. Dhruv" value={organiser} maxLength={50} onChange={(e) => setOrganiser(e.target.value)} />
                    </IconInput>
                  </Field>
                </div>
              </Card>
            </div>

            {/* phones: a floating draw button above the dock once everything is filled in */}
            <AnimatePresence>
              {ready && status === "idle" && (
                <motion.button
                  type="submit"
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 40, opacity: 0 }}
                  className="fixed bottom-[7.5rem] left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-r from-red-500 to-red-600 px-6 py-3.5 text-sm font-bold text-white shadow-[0_14px_34px_-10px_rgba(220,38,38,0.9)] lg:hidden"
                >
                  <Gift className="size-4" /> Draw &amp; email {filled.length} people
                </motion.button>
              )}
            </AnimatePresence>

            {/* ── Live summary + draw button ── */}
            <aside className="lg:sticky lg:top-6">
              <Summary
                group={group}
                people={valid.map((r) => r.name.trim())}
                count={filled.length}
                budget={budget}
                date={date}
                checks={checks}
                ready={ready}
                error={error}
                sending={status === "sending"}
              />
            </aside>
          </motion.form>
        )}
      </AnimatePresence>

      <AnimatePresence>{status === "sending" && <Shuffling names={filled.map((r) => r.name.trim())} />}</AnimatePresence>

      <EmailPreview group={group} budget={budget} date={date} />
    </div>
  )
}

/* ── Pieces ───────────────────────────────────────────────────────────────── */

function Card({ step, title, hint, action, children }: { step: string; title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[1.75rem] border bg-card p-4 shadow-[0_20px_50px_-35px_rgba(0,0,0,0.35)] sm:p-7">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="santa-wiggle flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-red-700 font-display text-xl text-white shadow-[0_8px_18px_-8px_rgba(220,38,38,0.9)]">
            {step}
          </span>
          <div>
            <h2 className="font-display text-2xl leading-tight sm:text-[1.7rem]">{title}</h2>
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
    <div className={className}>
      <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

function IconInput({ icon, className = "", children }: { icon: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div className={`relative ${className}`}>
      <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
        {icon}
      </span>
      {children}
    </div>
  )
}

function Chip({ active, small, onClick, children }: { active?: boolean; small?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border font-medium transition ${small ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm"} ${
        active
          ? "border-red-600 bg-red-600 text-white"
          : "bg-background text-muted-foreground hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/30"
      }`}
    >
      {children}
    </button>
  )
}

function Toggle({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${on ? "bg-red-600" : "bg-stone-300 dark:bg-white/20"}`}>
      <span className={`absolute size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-[22px]" : "translate-x-0.5"}`} />
    </span>
  )
}

/** The gift tag on the right: a live summary of the draw and the big button. */
function Summary({
  group,
  people,
  count,
  budget,
  date,
  checks,
  ready,
  error,
  sending,
}: {
  group: string
  people: string[]
  count: number
  budget: string
  date: string
  checks: { ok: boolean; label: string }[]
  ready: boolean
  error: string
  sending: boolean
}) {
  const shown = people.slice(0, 14)
  return (
    <div className="relative overflow-hidden rounded-[1.75rem] bg-[radial-gradient(120%_100%_at_100%_0%,#15803d_0%,#14532d_45%,#052e16_100%)] p-6 text-white shadow-[0_30px_70px_-35px_rgba(5,46,22,0.9)]">
      <Snow count={14} />
      <div className="relative">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-emerald-200">Your draw</span>
          <span className="size-3.5 rounded-full bg-emerald-950 ring-2 ring-emerald-300/50" aria-hidden />
        </div>
        <p className={`mt-3 font-display text-3xl leading-tight ${group.trim() ? "" : "text-white/40"}`}>{group.trim() || "Your group"}</p>

        <div className="mt-5 flex items-center gap-2 text-sm text-emerald-100">
          <Users className="size-4" />
          <span>
            <strong className="text-white">{count}</strong> {count === 1 ? "person" : "people"}
          </span>
        </div>
        <div className="mt-3 flex min-h-10 flex-wrap gap-1.5">
          <AnimatePresence initial={false}>
            {shown.map((n, i) => (
              <motion.span
                key={`${n}-${i}`}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                title={n}
                className={`flex size-9 items-center justify-center rounded-full text-xs font-bold ring-2 ring-emerald-950 ${AVATAR[i % AVATAR.length]}`}
              >
                {initials(n)}
              </motion.span>
            ))}
          </AnimatePresence>
          {people.length > shown.length && (
            <span className="flex h-9 items-center rounded-full bg-white/15 px-3 text-xs font-semibold">+{people.length - shown.length}</span>
          )}
          {!people.length && <span className="text-sm text-emerald-200/60">Add people and they&apos;ll appear here</span>}
        </div>

        {(budget.trim() || date.trim()) && (
          <div className="mt-5 grid grid-cols-2 gap-2">
            {budget.trim() && (
              <div className="rounded-xl bg-white/10 p-3 ring-1 ring-white/10">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-emerald-200">Budget</p>
                <p className="mt-0.5 truncate font-semibold">{budget}</p>
              </div>
            )}
            {date.trim() && (
              <div className="rounded-xl bg-white/10 p-3 ring-1 ring-white/10">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-emerald-200">Exchange</p>
                <p className="mt-0.5 truncate font-semibold">{date}</p>
              </div>
            )}
          </div>
        )}

        <ul className="mt-6 space-y-2 border-t border-white/10 pt-5 text-sm">
          {checks.map((c) => (
            <li key={c.label} className={`flex items-center gap-2.5 ${c.ok ? "text-white" : "text-emerald-100/60"}`}>
              <span className={`flex size-5 items-center justify-center rounded-full ${c.ok ? "bg-amber-300 text-emerald-950" : "border border-white/30"}`}>
                {c.ok && <Check className="size-3" strokeWidth={4} />}
              </span>
              {c.label}
            </li>
          ))}
        </ul>

        {error && (
          <p role="alert" className="mt-5 rounded-xl bg-red-500/90 px-3.5 py-2.5 text-sm font-medium text-white">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={sending}
          className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-base font-bold transition ${
            ready
              ? "bg-gradient-to-r from-red-500 via-red-600 to-red-500 text-white shadow-[0_14px_34px_-12px_rgba(239,68,68,0.9)] hover:-translate-y-0.5"
              : "bg-white/15 text-white/80 hover:bg-white/20"
          }`}
        >
          <Gift className="size-5" /> Draw names &amp; email everyone <Send className="size-4" />
        </button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-emerald-100/70">
          <Lock className="size-3" /> The pairings are never shown or saved
        </p>
      </div>
    </div>
  )
}

/** Full-screen moment while the draw runs: names shuffle like cards in a hat. */
function Shuffling({ names }: { names: string[] }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => n + 1), 110)
    return () => clearInterval(t)
  }, [])
  const pick = (k: number) => names[(i + k * 3) % names.length] || "…"
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-emerald-950/80 p-6 backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <div className="text-center text-white">
        <div className="relative mx-auto h-40 w-64">
          {[-1, 0, 1].map((k) => (
            <motion.div
              key={k}
              animate={{ rotate: [k * 10, k * -10, k * 10], y: [0, -10, 0] }}
              transition={{ duration: 0.6, repeat: Infinity, delay: (k + 1) * 0.1 }}
              className={`absolute left-1/2 top-4 w-40 -translate-x-1/2 rounded-2xl p-4 shadow-2xl ${
                k === 0 ? "z-10 bg-white text-red-700" : k < 0 ? "bg-red-600" : "bg-emerald-600"
              }`}
              style={{ marginLeft: k * 56 }}
            >
              <Gift className="mx-auto size-5 opacity-60" />
              <p className="mt-2 truncate font-display text-2xl">{pick(k + 1)}</p>
            </motion.div>
          ))}
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 font-display text-3xl">
          <Shuffle className="size-6" /> Drawing names…
        </p>
        <p className="mt-2 text-emerald-100/80">Wrapping {names.length} secret emails</p>
      </div>
    </motion.div>
  )
}

function Success({ group, names, onAgain }: { group: string; names: string[]; onAgain: () => void }) {
  return (
    <motion.section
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
        <strong className="text-foreground">{names.length} secret emails</strong> went out for <strong className="text-foreground">{group}</strong>. Each person
        only sees their own match, so the secret is safe, even from you.
      </p>

      <ul className="mx-auto mt-8 flex max-w-2xl flex-wrap justify-center gap-2">
        {names.map((n, i) => (
          <motion.li
            key={`${n}-${i}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + Math.min(i, 20) * 0.05 }}
            className="flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-sm shadow-sm"
          >
            <span className={`flex size-7 items-center justify-center rounded-full text-[11px] font-bold ${AVATAR[i % AVATAR.length]}`}>{initials(n)}</span>
            {n}
            <Check className="size-3.5 text-emerald-600" strokeWidth={3} />
          </motion.li>
        ))}
      </ul>

      <p className="mx-auto mt-8 max-w-md text-sm text-muted-foreground">
        Not in the inbox after a few minutes? Ask them to check the <strong>Promotions</strong> or spam folder.
      </p>
      <button type="button" onClick={onAgain} className="mt-6 inline-flex items-center gap-2 rounded-full border bg-background px-5 py-2.5 text-sm font-medium hover:bg-muted">
        <RotateCcw className="size-4" /> Run another draw
      </button>
    </motion.section>
  )
}

function EmailPreview({ group, budget, date }: { group: string; budget: string; date: string }) {
  return (
    <section className="mt-20" aria-labelledby="preview">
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
