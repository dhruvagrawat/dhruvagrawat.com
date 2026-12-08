"use client"

import { useEffect, useState } from "react"
import QRCode from "qrcode"
import { Btn, CopyBtn, DownloadBtn, Panel, Table, field, kicker } from "@/components/kit/ui"
import { cn } from "@/lib/utils"
import type { SpecMap } from "../types"
import { base32Decode, base32Encode, bytesToB64, b64ToBytes, b64url, toHex } from "./dev"
import { gpsOf, prettyExif, readExif } from "../exif"

const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const randInt = (n: number) => {
  // unbiased integer in [0, n)
  const lim = Math.floor(0x100000000 / n) * n
  for (;;) {
    const x = crypto.getRandomValues(new Uint32Array(1))[0]
    if (x < lim) return x % n
  }
}
const enc = new TextEncoder()
const dec = new TextDecoder()

/* ── AES-GCM text encryption (PBKDF2-SHA256, 250k iterations) ───────────── */
const ITER = 250000
async function deriveKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"])
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
}
export async function encryptBytes(data: Uint8Array, pass: string) {
  const salt = rand(16)
  const iv = rand(12)
  const key = await deriveKey(pass, salt)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, data as BufferSource))
  const out = new Uint8Array(4 + 16 + 12 + ct.length)
  out.set(enc.encode("DAK1"), 0)
  out.set(salt, 4)
  out.set(iv, 20)
  out.set(ct, 32)
  return out
}
export async function decryptBytes(data: Uint8Array, pass: string) {
  if (dec.decode(data.subarray(0, 4)) !== "DAK1") throw new Error("This wasn't encrypted with this tool (missing header)")
  const key = await deriveKey(pass, data.subarray(4, 20))
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.subarray(20, 32) as BufferSource }, key, data.subarray(32) as BufferSource))
  } catch {
    throw new Error("Wrong password, or the data was changed")
  }
}

/* ── keys ────────────────────────────────────────────────────────────────── */
const pem = (label: string, der: ArrayBuffer) => `-----BEGIN ${label}-----\n${bytesToB64(new Uint8Array(der)).replace(/.{64}/g, "$&\n").replace(/\n$/, "")}\n-----END ${label}-----\n`
const u32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
const cat = (...a: Uint8Array[]) => {
  const r = new Uint8Array(a.reduce((s, x) => s + x.length, 0))
  let o = 0
  for (const x of a) r.set(x, o), (o += x.length)
  return r
}
const sshStr = (b: Uint8Array | string) => {
  const x = typeof b === "string" ? enc.encode(b) : b
  return cat(u32(x.length), x)
}
const mpint = (b: Uint8Array) => {
  let i = 0
  while (i < b.length - 1 && b[i] === 0) i++
  let x = b.subarray(i)
  if (x[0] & 0x80) x = cat(new Uint8Array([0]), x)
  return sshStr(x)
}
async function sshEd25519(comment: string) {
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" } as any, true, ["sign", "verify"])) as CryptoKeyPair
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey))
  const pk8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey))
  const seed = pk8.subarray(pk8.length - 32)
  const pubBlob = cat(sshStr("ssh-ed25519"), sshStr(pub))
  const check = rand(4)
  let priv = cat(check, check, sshStr("ssh-ed25519"), sshStr(pub), sshStr(cat(seed, pub)), sshStr(comment))
  let p = 1
  while (priv.length % 8) priv = cat(priv, new Uint8Array([p++]))
  const body = cat(enc.encode("openssh-key-v1\0"), sshStr("none"), sshStr("none"), sshStr(""), u32(1), sshStr(pubBlob), sshStr(priv))
  const fp = bytesToB64(new Uint8Array(await crypto.subtle.digest("SHA-256", pubBlob))).replace(/=+$/, "")
  return {
    pub: `ssh-ed25519 ${bytesToB64(pubBlob)} ${comment}`.trim() + "\n",
    priv: `-----BEGIN OPENSSH PRIVATE KEY-----\n${bytesToB64(body).replace(/.{70}/g, "$&\n").replace(/\n$/, "")}\n-----END OPENSSH PRIVATE KEY-----\n`,
    fp: `SHA256:${fp}`,
  }
}
async function rsaPair(bits: number, usage: "sign" | "enc") {
  const alg = usage === "sign" ? { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } : { name: "RSA-OAEP", hash: "SHA-256" }
  const kp = await crypto.subtle.generateKey({ ...alg, modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]) }, true, usage === "sign" ? ["sign", "verify"] : ["encrypt", "decrypt"])
  return kp
}
async function sshRsa(bits: number, comment: string) {
  const kp = await rsaPair(bits, "sign")
  const jwk = await crypto.subtle.exportKey("jwk", kp.publicKey)
  const blob = cat(sshStr("ssh-rsa"), mpint(b64ToBytes(jwk.e!.replace(/-/g, "+").replace(/_/g, "/"))), mpint(b64ToBytes(jwk.n!.replace(/-/g, "+").replace(/_/g, "/"))))
  const fp = bytesToB64(new Uint8Array(await crypto.subtle.digest("SHA-256", blob))).replace(/=+$/, "")
  return { pub: `ssh-rsa ${bytesToB64(blob)} ${comment}`.trim() + "\n", priv: pem("PRIVATE KEY", await crypto.subtle.exportKey("pkcs8", kp.privateKey)), fp: `SHA256:${fp}` }
}

function KeyOut({ pub, priv, fp, pubName, privName }: { pub: string; priv: string; fp?: string; pubName: string; privName: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Public key" action={<><CopyBtn text={pub} /><DownloadBtn blob={new Blob([pub])} name={pubName} /></>}>
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-muted/50 p-3 font-mono text-xs">{pub}</pre>
        {fp && <p className="mt-2 font-mono text-xs text-muted-foreground">Fingerprint {fp}</p>}
      </Panel>
      <Panel title="Private key: keep this secret" action={<><CopyBtn text={priv} /><DownloadBtn blob={new Blob([priv])} name={privName} /></>}>
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-muted/50 p-3 font-mono text-xs">{priv}</pre>
      </Panel>
    </div>
  )
}
function SshKeys() {
  const [type, setType] = useState("ed25519")
  const [comment, setComment] = useState("me@laptop")
  const [busy, setBusy] = useState(false)
  const [k, setK] = useState<{ pub: string; priv: string; fp: string } | null>(null)
  const [err, setErr] = useState("")
  async function go() {
    setBusy(true)
    setErr("")
    try {
      setK(type === "ed25519" ? await sshEd25519(comment) : await sshRsa(+type, comment))
    } catch (e) {
      setErr(type === "ed25519" ? "Your browser doesn't support Ed25519 keys yet. Pick RSA instead." : String(e))
    }
    setBusy(false)
  }
  const file = type === "ed25519" ? "id_ed25519" : "id_rsa"
  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <label>
            <span className={kicker}>Key type</span>
            <select className={cn(field, "mt-1 w-56")} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="ed25519">Ed25519 (recommended)</option>
              <option value="2048">RSA 2048</option>
              <option value="3072">RSA 3072</option>
              <option value="4096">RSA 4096</option>
            </select>
          </label>
          <label className="flex-1">
            <span className={kicker}>Comment</span>
            <input className={cn(field, "mt-1")} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>
          <Btn onClick={go} disabled={busy}>{busy ? "Generating…" : "Generate key pair"}</Btn>
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <p className="mt-3 text-xs text-muted-foreground">Save the private key as ~/.ssh/{file}, then run chmod 600 ~/.ssh/{file}. Add the public key to GitHub or your server&apos;s authorized_keys.</p>
      </Panel>
      {k && <KeyOut {...k} pubName={`${file}.pub`} privName={file} />}
    </div>
  )
}
function PemKeys({ mode }: { mode: "rsa" | "any" }) {
  const [alg, setAlg] = useState(mode === "rsa" ? "RSA-2048" : "ECDSA-P256")
  const [use, setUse] = useState<"sign" | "enc">("sign")
  const [busy, setBusy] = useState(false)
  const [k, setK] = useState<{ pub: string; priv: string; jwk: string } | null>(null)
  const [err, setErr] = useState("")
  const algs = mode === "rsa" ? ["RSA-2048", "RSA-3072", "RSA-4096"] : ["ECDSA-P256", "ECDSA-P384", "ECDSA-P521", "Ed25519", "X25519", "RSA-2048", "RSA-4096"]
  async function go() {
    setBusy(true)
    setErr("")
    try {
      let kp: CryptoKeyPair
      if (alg.startsWith("RSA")) kp = await rsaPair(+alg.split("-")[1], use)
      else if (alg.startsWith("ECDSA")) kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: alg.replace("ECDSA-", "P-").replace("P-P", "P-") }, true, ["sign", "verify"])
      else kp = (await crypto.subtle.generateKey({ name: alg } as any, true, alg === "X25519" ? ["deriveBits"] : ["sign", "verify"])) as CryptoKeyPair
      setK({ pub: pem("PUBLIC KEY", await crypto.subtle.exportKey("spki", kp.publicKey)), priv: pem("PRIVATE KEY", await crypto.subtle.exportKey("pkcs8", kp.privateKey)), jwk: JSON.stringify({ public: await crypto.subtle.exportKey("jwk", kp.publicKey), private: await crypto.subtle.exportKey("jwk", kp.privateKey) }, null, 2) })
    } catch {
      setErr(`Your browser can't generate ${alg} keys. Try another algorithm.`)
    }
    setBusy(false)
  }
  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <label>
            <span className={kicker}>Algorithm</span>
            <select className={cn(field, "mt-1 w-48")} value={alg} onChange={(e) => setAlg(e.target.value)}>
              {algs.map((a) => <option key={a}>{a}</option>)}
            </select>
          </label>
          {alg.startsWith("RSA") && (
            <label>
              <span className={kicker}>Use</span>
              <select className={cn(field, "mt-1 w-48")} value={use} onChange={(e) => setUse(e.target.value as "sign")}>
                <option value="sign">Signing (RS256)</option>
                <option value="enc">Encryption (RSA-OAEP)</option>
              </select>
            </label>
          )}
          <Btn onClick={go} disabled={busy}>{busy ? "Generating…" : "Generate"}</Btn>
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      </Panel>
      {k && (
        <>
          <KeyOut pub={k.pub} priv={k.priv} pubName="public.pem" privName="private.pem" />
          <Panel title="As JWK" action={<CopyBtn text={k.jwk} />}>
            <pre className="max-h-60 overflow-auto rounded-xl bg-muted/50 p-3 font-mono text-xs">{k.jwk}</pre>
          </Panel>
        </>
      )}
    </div>
  )
}

/* ── TOTP ────────────────────────────────────────────────────────────────── */
async function totp(secret: Uint8Array, step = 30, digits = 6, algo = "SHA-1", t = Date.now()) {
  const ctr = Math.floor(t / 1000 / step)
  const msg = new Uint8Array(8)
  new DataView(msg.buffer).setUint32(4, ctr)
  new DataView(msg.buffer).setUint32(0, Math.floor(ctr / 0x100000000))
  const key = await crypto.subtle.importKey("raw", secret as BufferSource, { name: "HMAC", hash: algo }, false, ["sign"])
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg))
  const o = h[h.length - 1] & 15
  const code = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 10 ** digits
  return String(code).padStart(digits, "0")
}
function Totp() {
  const [secret, setSecret] = useState("")
  const [issuer, setIssuer] = useState("My App")
  const [account, setAccount] = useState("you@example.com")
  const [digits, setDigits] = useState(6)
  const [period, setPeriod] = useState(30)
  const [codes, setCodes] = useState<string[]>([])
  const [qr, setQr] = useState("")
  const [now, setNow] = useState(Date.now())
  useEffect(() => setSecret(base32Encode(rand(20))), [])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  let bytes: Uint8Array | null = null
  try {
    bytes = secret ? base32Decode(secret.replace(/\s+/g, "").toUpperCase()) : null
  } catch {}
  const slot = Math.floor(now / 1000 / period)
  useEffect(() => {
    if (!bytes?.length) return setCodes([])
    Promise.all([-1, 0, 1].map((d) => totp(bytes!, period, digits, "SHA-1", (slot + d) * period * 1000))).then(setCodes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secret, slot, period, digits])
  const uri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret.replace(/\s+/g, "").toUpperCase()}&issuer=${encodeURIComponent(issuer)}&digits=${digits}&period=${period}`
  useEffect(() => {
    QRCode.toString(uri, { type: "svg", margin: 1 }).then(setQr).catch(() => setQr(""))
  }, [uri])
  const left = period - (Math.floor(now / 1000) % period)
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Secret" action={<Btn variant="ghost" className="py-1 text-xs" onClick={() => setSecret(base32Encode(rand(20)))}>New secret</Btn>}>
        <div className="space-y-3">
          <label className="block">
            <span className={kicker}>Base32 secret (paste one to test it)</span>
            <input className={cn(field, "mt-1 font-mono")} value={secret} onChange={(e) => setSecret(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label><span className={kicker}>Issuer</span><input className={cn(field, "mt-1")} value={issuer} onChange={(e) => setIssuer(e.target.value)} /></label>
            <label><span className={kicker}>Account</span><input className={cn(field, "mt-1")} value={account} onChange={(e) => setAccount(e.target.value)} /></label>
            <label><span className={kicker}>Digits</span><select className={cn(field, "mt-1")} value={digits} onChange={(e) => setDigits(+e.target.value)}><option>6</option><option>8</option></select></label>
            <label><span className={kicker}>Period</span><select className={cn(field, "mt-1")} value={period} onChange={(e) => setPeriod(+e.target.value)}><option value={30}>30 s</option><option value={60}>60 s</option></select></label>
          </div>
          {!bytes?.length && secret && <p className="text-sm text-red-600">That isn&apos;t valid Base32 (letters A–Z and digits 2–7).</p>}
        </div>
        <div className="mx-auto mt-4 max-w-[14rem] rounded-xl border bg-white p-3" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="mt-2 text-center text-xs text-muted-foreground">Scan with Google Authenticator, 1Password, Authy…</p>
      </Panel>
      <Panel title="Current code" action={<CopyBtn text={codes[1] ?? ""} />}>
        <p className="py-6 text-center font-mono text-6xl tracking-[0.2em] tabular-nums">{codes[1] ? codes[1].replace(/(\d{3})(?=\d)/g, "$1 ") : "––– –––"}</p>
        <div className="mx-auto h-1.5 max-w-xs overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${(left / period) * 100}%` }} />
        </div>
        <p className="mt-2 text-center text-sm text-muted-foreground">Refreshes in {left}s</p>
        {codes.length === 3 && <p className="mt-6 text-center font-mono text-xs text-muted-foreground">previous {codes[0]} · next {codes[2]}</p>}
        <div className="mt-6 border-t pt-4">
          <span className={kicker}>otpauth URI</span>
          <p className="mt-1 break-all font-mono text-xs">{uri}</p>
        </div>
      </Panel>
    </div>
  )
}

/* ── encrypt / decrypt text ──────────────────────────────────────────────── */
function Crypt({ mode }: { mode: "enc" | "dec" }) {
  const [input, setInput] = useState(mode === "enc" ? "Meet me at the usual place at 7." : "")
  const [pass, setPass] = useState("")
  const [out, setOut] = useState("")
  const [err, setErr] = useState("")
  const [busy, setBusy] = useState(false)
  async function go() {
    setErr("")
    setOut("")
    if (!pass) return setErr("Enter a password")
    setBusy(true)
    try {
      if (mode === "enc") setOut(bytesToB64(await encryptBytes(enc.encode(input), pass)))
      else setOut(dec.decode(await decryptBytes(b64ToBytes(input.trim()), pass)))
    } catch (e) {
      setErr((e as Error).message.includes("atob") || (e as Error).name === "InvalidCharacterError" ? "That isn't valid encrypted text" : (e as Error).message)
    }
    setBusy(false)
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={mode === "enc" ? "Message" : "Encrypted text"}>
        <textarea rows={8} className={cn(field, mode === "dec" && "font-mono text-xs")} value={input} onChange={(e) => setInput(e.target.value)} placeholder={mode === "dec" ? "Paste the text you got from Encrypt Text" : ""} />
        <div className="mt-3 flex gap-2">
          <input type="password" className={field} placeholder="Password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
          <Btn onClick={go} disabled={busy}>{busy ? "Working…" : mode === "enc" ? "Encrypt" : "Decrypt"}</Btn>
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <p className="mt-3 text-xs text-muted-foreground">AES-256-GCM with a key stretched from your password (PBKDF2-SHA256, {ITER.toLocaleString()} rounds). Lose the password and the text can&apos;t be recovered.</p>
      </Panel>
      <Panel title={mode === "enc" ? "Encrypted" : "Decrypted"} action={<CopyBtn text={out} />}>
        <pre className={cn("min-h-40 whitespace-pre-wrap break-all rounded-xl bg-muted/40 p-3 text-sm", mode === "enc" && "font-mono text-xs")}>{out}</pre>
      </Panel>
    </div>
  )
}

/* ── EXIF viewer ─────────────────────────────────────────────────────────── */
function ExifViewer() {
  const [rows, setRows] = useState<[string, string][] | null>(null)
  const [gps, setGps] = useState<[number, number] | null>(null)
  const [url, setUrl] = useState("")
  const [name, setName] = useState("")
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <Panel title="Photo">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm text-muted-foreground hover:bg-muted/40">
          {url ? <img src={url} alt="" className="max-h-56 rounded-lg" /> : "Choose a JPEG or TIFF photo"}
          <input type="file" accept="image/jpeg,image/tiff,image/*" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            setName(f.name)
            setUrl(URL.createObjectURL(f))
            const ex = readExif(await f.arrayBuffer())
            setRows(ex ? prettyExif(ex) : [])
            setGps(ex ? gpsOf(ex) : null)
          }} />
        </label>
        {name && <p className="mt-2 truncate text-xs text-muted-foreground">{name}</p>}
      </Panel>
      <Panel title="What this photo reveals">
        {rows === null ? (
          <p className="text-sm text-muted-foreground">Photos often carry your camera, the time, and sometimes the exact GPS spot they were taken. Pick one to see.</p>
        ) : rows.length ? (
          <>
            {gps && (
              <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                <b>This photo contains its location:</b> {gps[0].toFixed(5)}, {gps[1].toFixed(5)}{" "}
                <a className="underline" href={`https://www.openstreetmap.org/?mlat=${gps[0]}&mlon=${gps[1]}#map=16/${gps[0]}/${gps[1]}`} target="_blank" rel="noopener noreferrer">View on map ↗</a>
                <p className="mt-1 text-xs">Remove it with the EXIF Remover before sharing.</p>
              </div>
            )}
            <Table head={["Field", "Value"]} rows={rows} />
          </>
        ) : (
          <p className="text-sm">No EXIF metadata found. 👍</p>
        )}
      </Panel>
    </div>
  )
}

/* ── generators ──────────────────────────────────────────────────────────── */
const WORDS = "able acid aged also area army away baby back ball band bank base bath bear beat been beer bell belt best bike bird blow blue boat body bold bone book boot born boss both bowl bulk burn bush busy cake call calm came camp card care cart case cash cast cave chef chip city clay club coal coat code cold come cook cool cope copy core corn cost crew crop cube cute dark data date dawn deal dear deep deer desk dial dice diet dirt dish dock door dose down draw drop drum duck dusk dust duty each earn ease east easy echo edge else epic even ever exit face fact fair fall farm fast fear feed feel fern file film find fine fire firm fish five flag flat flow folk food foot fork form fort free frog from fuel full fund gain game gate gear gift girl give glad glow goal goat gold golf good gray grid grip grow gulf hair half hall hand hang hard harp have hawk head heat herb hero high hill hint hold home hood hook hope horn host hour huge hunt idea inch iron item jade jazz join joke jump june jury keen keep kind king kite knee knot lady lake lamp land lane last late lawn lead leaf lean left lens life lift like lily lime line link lion list live load loan lock loft long look loop lord love luck lung made mail main make mall many mark mask mass mate maze meal meet melt menu mild milk mill mind mine mint mist mode moon more moss most move much mule must name navy near neat neck nest news next nice nine node none noon norm nose note oak oath odd okay once only open oval oven over pace pack page paid pain pair palm park part pass past path peak pear pine pink pipe plan play plot plum poem poet pole pond pool port pose post pour pull pure push quiz race rail rain ramp rare rate read real reef rest rice rich ride ring rise risk road rock role roof room root rope rose ruby rule rush safe sage sail salt same sand save seal seat seed seek self send ship shoe shop shot show sign silk sing site size skip slow snow soap sock soft soil solo song soon sort soul soup spin spot star stay step stir suit sure swan tail take tale talk tall tank tape task team tent term test text than then tide tile time tiny tone tool town tree trim trip true tube tune turn twin type unit upon used vast verb very vibe view vote wage wait wake walk wall want warm wash wave wear week well west what when whip wide wife wild will wind wine wing wire wise wish wolf wood wool word work yard yarn year yoga zero zinc zone".split(" ")

const specs: SpecMap = {
  "encrypt-text": { type: "custom", C: () => <Crypt mode="enc" /> },
  "decrypt-text": { type: "custom", C: () => <Crypt mode="dec" /> },
  "totp-generator": { type: "custom", C: Totp },
  "ssh-key-generator": { type: "custom", C: SshKeys },
  "rsa-key-generator": { type: "custom", C: () => <PemKeys mode="rsa" /> },
  "key-pair-generator": { type: "custom", C: () => <PemKeys mode="any" /> },
  "exif-viewer": { type: "custom", C: ExifViewer },
  "passphrase-generator": {
    type: "gen",
    mono: true,
    opts: [{ key: "n", label: "Words", type: "range", def: 5, min: 3, max: 12 }, { key: "sep", label: "Separator", type: "select", def: "-", choices: [["-", "hyphen"], [" ", "space"], [".", "dot"], ["_", "underscore"], ["", "none"]] }, { key: "cap", label: "Capitalise words", type: "bool", def: true }, { key: "num", label: "Add a number", type: "bool", def: true }, { key: "count", label: "How many", type: "number", def: 5, min: 1, max: 50 }],
    run: (o) =>
      Array.from({ length: Math.min(50, Math.max(1, o.count)) }, () => {
        const w = Array.from({ length: o.n }, () => WORDS[randInt(WORDS.length)]).map((x) => (o.cap ? x[0].toUpperCase() + x.slice(1) : x))
        if (o.num) w[randInt(w.length)] += randInt(100)
        return w.join(o.sep)
      }).join("\n") + `\n\n≈ ${Math.round(o.n * Math.log2(WORDS.length) + (o.num ? Math.log2(100 * o.n) : 0))} bits of entropy each`,
  },
  "pin-generator": {
    type: "gen",
    opts: [{ key: "len", label: "Digits", type: "range", def: 6, min: 4, max: 12 }, { key: "count", label: "How many", type: "number", def: 10, min: 1, max: 200 }, { key: "weak", label: "Avoid weak PINs (1234, 1111, 1212…)", type: "bool", def: true }],
    run: (o) => {
      const weak = (p: string) => /^(\d)\1+$/.test(p) || "0123456789012".includes(p) || "9876543210987".includes(p) || /^(\d\d)\1+$/.test(p) || /^(19|20)\d\d$/.test(p)
      return Array.from({ length: Math.min(200, o.count) }, () => {
        for (;;) {
          const p = Array.from({ length: o.len }, () => randInt(10)).join("")
          if (!o.weak || !weak(p)) return p
        }
      }).join("\n")
    },
  },
  "random-hex": { type: "gen", opts: [{ key: "bytes", label: "Bytes", type: "select", def: "32", choices: ["8", "16", "24", "32", "48", "64", "128"] }, { key: "count", label: "How many", type: "number", def: 5, min: 1, max: 100 }, { key: "up", label: "Uppercase", type: "bool", def: false }, { key: "px", label: "0x prefix", type: "bool", def: false }], run: (o) => Array.from({ length: Math.min(100, o.count) }, () => { const h = toHex(rand(+o.bytes)); return (o.px ? "0x" : "") + (o.up ? h.toUpperCase() : h) }).join("\n") },
  "random-base64": { type: "gen", opts: [{ key: "bytes", label: "Bytes", type: "select", def: "32", choices: ["16", "24", "32", "48", "64", "128"] }, { key: "url", label: "URL-safe (no + / =)", type: "bool", def: false }, { key: "count", label: "How many", type: "number", def: 5, min: 1, max: 100 }], run: (o) => Array.from({ length: Math.min(100, o.count) }, () => (o.url ? b64url(rand(+o.bytes)) : bytesToB64(rand(+o.bytes)))).join("\n") },
  "random-string": {
    type: "gen",
    opts: [{ key: "len", label: "Length", type: "range", def: 24, min: 4, max: 256 }, { key: "set", label: "Characters", type: "select", def: "alnum", choices: [["alnum", "Letters + digits"], ["alpha", "Letters"], ["lower", "Lowercase + digits"], ["num", "Digits"], ["hex", "Hex"], ["all", "Letters, digits, symbols"], ["nolook", "No look-alikes (no 0O1lI)"], ["custom", "Custom…"]] }, { key: "custom", label: "Custom characters", type: "text", def: "ABCDEF123456" }, { key: "count", label: "How many", type: "number", def: 5, min: 1, max: 200 }],
    run: (o) => {
      const sets: Record<string, string> = { alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", alpha: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", lower: "abcdefghijklmnopqrstuvwxyz0123456789", num: "0123456789", hex: "0123456789abcdef", all: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+[]{};:,.<>?", nolook: "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789", custom: o.custom || "x" }
      const cs = [...new Set(sets[o.set])]
      return Array.from({ length: Math.min(200, o.count) }, () => Array.from({ length: o.len }, () => cs[randInt(cs.length)]).join("")).join("\n")
    },
  },
  "secret-generator": {
    type: "gen",
    opts: [{ key: "kind", label: "For", type: "select", def: "jwt", choices: [["jwt", "JWT / HMAC secret (64 bytes)"], ["session", "Session / cookie secret (32 bytes)"], ["api", "API key (sk_live_…)"], ["nextauth", "NEXTAUTH_SECRET / AUTH_SECRET"], ["django", "Django SECRET_KEY"], ["laravel", "Laravel APP_KEY"], ["aes", "AES-256 key (hex)"], ["webhook", "Webhook signing secret (whsec_…)"]] }],
    run: (o) => {
      switch (o.kind) {
        case "jwt": return `JWT_SECRET=${b64url(rand(64))}`
        case "session": return `SESSION_SECRET=${toHex(rand(32))}`
        case "api": return `sk_live_${b64url(rand(24))}`
        case "nextauth": return `AUTH_SECRET=${bytesToB64(rand(32))}`
        case "django": { const c = "abcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*(-_=+)"; return `SECRET_KEY='${Array.from({ length: 50 }, () => c[randInt(c.length)]).join("")}'` }
        case "laravel": return `APP_KEY=base64:${bytesToB64(rand(32))}`
        case "aes": return toHex(rand(32))
        default: return `whsec_${bytesToB64(rand(24))}`
      }
    },
  },
}

export default specs
