import { randomInt } from "node:crypto"

/* =========================================================================
   Secret Santa: the draw and the emails. Server-only.
   Nothing is stored: names and emails live only for the length of a request.
   ========================================================================= */

export type Participant = { name: string; email: string; wishlist?: string }

export type DrawInput = {
  group: string
  participants: Participant[]
  budget?: string
  date?: string
  message?: string
  organiser?: string
}

export const LIMITS = {
  minPeople: 3,
  maxPeople: 250,
  group: 60,
  name: 50,
  email: 254,
  wishlist: 200,
  budget: 30,
  date: 40,
  message: 500,
  organiser: 50,
}

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : ""

/** Validates and normalises the request body. Returns an error message for the user, or the clean input. */
export function parseInput(body: unknown): { error: string } | { input: DrawInput } {
  const b = (body ?? {}) as Record<string, unknown>
  const group = clean(b.group, LIMITS.group)
  if (!group) return { error: "Give your group a name." }

  const raw = Array.isArray(b.participants) ? b.participants : []
  const participants: Participant[] = []
  const seen = new Set<string>()
  for (const [i, p] of raw.entries()) {
    const r = (p ?? {}) as Record<string, unknown>
    const name = clean(r.name, LIMITS.name)
    const email = clean(r.email, LIMITS.email).toLowerCase()
    if (!name && !email) continue
    if (!name) return { error: `Person ${i + 1} needs a name.` }
    if (!EMAIL_RE.test(email)) return { error: `${name}'s email address doesn't look right.` }
    if (seen.has(email)) return { error: `${email} is on the list twice. Everyone needs their own email.` }
    seen.add(email)
    participants.push({ name, email, wishlist: clean(r.wishlist, LIMITS.wishlist) || undefined })
  }
  if (participants.length < LIMITS.minPeople)
    return { error: `You need at least ${LIMITS.minPeople} people for a Secret Santa (otherwise everyone knows!).` }
  if (participants.length > LIMITS.maxPeople) return { error: `That's more than ${LIMITS.maxPeople} people. Split into smaller groups.` }

  return {
    input: {
      group,
      participants,
      budget: clean(b.budget, LIMITS.budget) || undefined,
      date: clean(b.date, LIMITS.date) || undefined,
      message: typeof b.message === "string" ? b.message.replace(/\r/g, "").trim().slice(0, LIMITS.message) || undefined : undefined,
      organiser: clean(b.organiser, LIMITS.organiser) || undefined,
    },
  }
}

/**
 * A uniformly random derangement: everyone gives one gift, receives one gift, and nobody
 * draws themselves. Fisher–Yates with crypto randomness, retried until no fixed points
 * (about e ≈ 2.7 tries on average), so every valid draw is equally likely.
 * Returns target[i] = index of the person that person i buys for.
 */
export function drawDerangement(n: number): number[] {
  if (n < 2) throw new Error("Need at least 2 people")
  for (;;) {
    const a = Array.from({ length: n }, (_, i) => i)
    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(i + 1)
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    if (a.every((v, i) => v !== i)) return a
  }
}

/* ── Email ─────────────────────────────────────────────────────────────────── */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;")

const SITE = "https://dhruvagrawat.com"

export function santaEmail(input: DrawInput, giver: Participant, receiver: Participant) {
  const g = esc(input.group)
  const details = [
    input.budget ? ["Budget", input.budget] : null,
    input.date ? ["Gift exchange", input.date] : null,
  ].filter(Boolean) as [string, string][]

  const detailRows = details
    .map(
      ([k, v]) => `
              <td align="center" width="${details.length > 1 ? "48%" : "100%"}" style="padding:14px 10px;background:#fff7ed;border-radius:14px;">
                <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9a3412;font-weight:700;">${esc(k)}</div>
                <div style="font-size:17px;color:#431407;font-weight:700;margin-top:4px;">${esc(v)}</div>
              </td>`
    )
    .join('<td width="12" style="font-size:0;">&nbsp;</td>')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>Your Secret Santa match for ${g}</title>
</head>
<body style="margin:0;padding:0;background:#14532d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">🤫 Open in private: here's who you're buying a gift for in ${g}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#14532d;background-image:radial-gradient(circle at 20% 0%,#166534 0%,#14532d 45%,#052e16 100%);">
  <tr><td align="center" style="padding:32px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td align="center" style="padding-bottom:18px;font-size:22px;letter-spacing:10px;color:#bbf7d0;">❄ ✦ ❄ ✦ ❄</td></tr>
      <tr><td style="background:#ffffff;border-radius:28px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35);">

        <!-- header -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td align="center" style="background:#b91c1c;background-image:linear-gradient(135deg,#dc2626 0%,#b91c1c 55%,#7f1d1d 100%);padding:38px 28px 34px;">
            <div style="font-size:52px;line-height:1;">🎅</div>
            <div style="margin-top:14px;font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#fecaca;font-weight:700;">Secret Santa · ${g}</div>
            <div style="margin-top:10px;font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:1.2;color:#ffffff;">Ho ho ho, ${esc(giver.name)}!</div>
          </td></tr>
          <tr><td style="height:10px;background:repeating-linear-gradient(90deg,#16a34a 0 18px,#ffffff 18px 36px,#dc2626 36px 54px,#ffffff 54px 72px);font-size:0;">&nbsp;</td></tr>
        </table>

        <!-- body -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="padding:34px 30px 8px;color:#334155;font-size:16px;line-height:1.6;text-align:center;">
            The names have been drawn. This year, you are the Secret Santa for…
          </td></tr>
          <tr><td align="center" style="padding:14px 30px 6px;">
            <table role="presentation" cellpadding="0" cellspacing="0" style="border:2px dashed #fca5a5;border-radius:22px;background:#fef2f2;">
              <tr><td align="center" style="padding:24px 34px;">
                <div style="font-size:34px;line-height:1;">🎁</div>
                <div style="margin-top:10px;font-family:Georgia,'Times New Roman',serif;font-size:36px;line-height:1.15;color:#991b1b;font-weight:700;">${esc(receiver.name)}</div>
              </td></tr>
            </table>
          </td></tr>
          ${
            receiver.wishlist
              ? `<tr><td style="padding:22px 30px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0fdf4;border-radius:16px;">
              <tr><td style="padding:16px 20px;">
                <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#166534;font-weight:700;">🎄 ${esc(receiver.name)}'s gift ideas</div>
                <div style="margin-top:6px;font-size:15px;color:#14532d;line-height:1.5;">${esc(receiver.wishlist)}</div>
              </td></tr>
            </table>
          </td></tr>`
              : ""
          }
          ${
            details.length
              ? `<tr><td style="padding:22px 30px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${detailRows}</tr></table>
          </td></tr>`
              : ""
          }
          ${
            input.message
              ? `<tr><td style="padding:24px 30px 0;">
            <div style="border-left:4px solid #dc2626;padding:4px 0 4px 16px;color:#475569;font-size:15px;line-height:1.6;font-style:italic;">
              ${esc(input.message).replace(/\n/g, "<br>")}
              ${input.organiser ? `<div style="margin-top:8px;font-style:normal;font-weight:700;color:#0f172a;">— ${esc(input.organiser)}</div>` : ""}
            </div>
          </td></tr>`
              : ""
          }
          <tr><td align="center" style="padding:30px 30px 34px;">
            <div style="display:inline-block;background:#0f172a;color:#ffffff;border-radius:999px;padding:10px 20px;font-size:13px;font-weight:700;letter-spacing:.5px;">🤫 Shh… keep it a secret!</div>
            <div style="margin-top:14px;font-size:13px;color:#94a3b8;line-height:1.5;">Only you got this email. Not even the organiser knows who you drew.</div>
          </td></tr>
        </table>

      </td></tr>
      <tr><td align="center" style="padding:22px 10px 0;font-size:12px;line-height:1.6;color:#86efac;">
        ${input.organiser ? `${esc(input.organiser)} added you to ${g}. ` : `You were added to ${g}. `}Made with the free
        <a href="${SITE}/secret-santa" style="color:#ffffff;text-decoration:underline;">Secret Santa generator</a> on dhruvagrawat.com
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`

  const text = [
    `Ho ho ho, ${giver.name}!`,
    ``,
    `Secret Santa · ${input.group}`,
    ``,
    `This year, you are the Secret Santa for: ${receiver.name}`,
    receiver.wishlist ? `\n${receiver.name}'s gift ideas: ${receiver.wishlist}` : "",
    input.budget ? `Budget: ${input.budget}` : "",
    input.date ? `Gift exchange: ${input.date}` : "",
    input.message ? `\n"${input.message}"${input.organiser ? `\n— ${input.organiser}` : ""}` : "",
    ``,
    `Shh... keep it a secret! Only you got this email. Not even the organiser knows who you drew.`,
    ``,
    `Made with the free Secret Santa generator: ${SITE}/secret-santa`,
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n")

  return { subject: `🎁 Your Secret Santa match for ${input.group}`, html, text }
}

/* ── Sending through Resend ────────────────────────────────────────────────── */

const RESEND = "https://api.resend.com"

export const resendKey = () => process.env.RESEND_API_KEY || process.env.RESEND_KEY || ""

let senderCache: string | null = null

/**
 * Works out the "from" address without any new settings: uses RESEND_FROM if it happens
 * to be set, otherwise asks Resend which sending domain is verified on this account
 * (preferring dhruvagrawat.com) and sends as santa@<that domain>.
 */
async function senderAddress(key: string) {
  if (process.env.RESEND_FROM) return process.env.RESEND_FROM
  if (senderCache) return senderCache
  let domain = "dhruvagrawat.com"
  try {
    const res = await fetch(`${RESEND}/domains`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8_000) })
    if (res.ok) {
      const json = (await res.json()) as { data?: { name: string; status: string }[] }
      const verified = (json.data ?? []).filter((d) => d.status === "verified").map((d) => d.name)
      domain =
        verified.find((d) => d === "dhruvagrawat.com") ?? verified.find((d) => d.endsWith("dhruvagrawat.com")) ?? verified[0] ?? domain
    }
  } catch {
    /* key may be send-only: fall back to the main domain */
  }
  senderCache = `santa@${domain}`
  return senderCache
}

/** "From" display name. Kept to plain ASCII so no mail server mangles or rejects it. */
const displayName = (group: string) => {
  const g = group.replace(/[^\x20-\x7e]/g, "").replace(/["<>\\,;:@()[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 40)
  return g.length >= 2 ? `${g} - Secret Santa` : "Secret Santa"
}

/** Sends one email per participant using Resend's batch API (100 per call). */
export async function sendSantaEmails(input: DrawInput, target: number[]) {
  const key = resendKey()
  if (!key) throw new SendError("Email sending isn't set up on this site right now.", 503)

  const from = `${displayName(input.group)} <${await senderAddress(key)}>`
  const emails = input.participants.map((giver, i) => {
    const { subject, html, text } = santaEmail(input, giver, input.participants[target[i]])
    return { from, to: [giver.email], subject, html, text, headers: { "X-Entity-Ref-ID": crypto.randomUUID() } }
  })

  let sent = 0
  for (let i = 0; i < emails.length; i += 100) {
    const chunk = emails.slice(i, i + 100)
    const res = await fetch(`${RESEND}/emails/batch`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(chunk),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => "")
      console.error("[secret-santa] resend error", res.status, detail.slice(0, 500))
      const msg =
        res.status === 429
          ? "The email service is busy or out of today's quota. Please try again later."
          : res.status === 403 || res.status === 422
            ? "The email service refused the message (sender not verified). The site owner needs to check the Resend settings."
            : "Couldn't send the emails. Please try again in a minute."
      throw new SendError(sent ? `${msg} (${sent} of ${emails.length} were already sent.)` : msg, 502)
    }
    sent += chunk.length
  }
  return sent
}

export class SendError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}
