"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import * as yaml from "js-yaml"
import { format as sqlFormat } from "sql-formatter"
import { Btn, CopyBtn, Panel, Stats, Table, field, kicker } from "@/components/kit/ui"
import { cn } from "@/lib/utils"
import type { Opt, Result, SpecMap, Vals } from "../types"
import { big6, compress6, expand6, fromBig6, intToIp4, ip4ToInt, ipClass, maskOf, parseCidr, rangeToCidrs } from "../net"
import { mockRows, FIELDS } from "../mock"
import { lines, slugify } from "./text"

/* ── byte helpers ────────────────────────────────────────────────────────── */
const enc = new TextEncoder()
const dec = new TextDecoder()
export const bytesToB64 = (b: Uint8Array) => {
  let s = ""
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
export const b64ToBytes = (s: string) => {
  const t = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/")
  const bin = atob(t + "===".slice((t.length + 3) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
export const b64url = (b: Uint8Array) => bytesToB64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
export const toHex = (b: Uint8Array, sep = "") => [...b].map((x) => x.toString(16).padStart(2, "0")).join(sep)

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
export function base32Encode(b: Uint8Array) {
  let bits = 0
  let v = 0
  let out = ""
  for (const x of b) {
    v = (v << 8) | x
    bits += 8
    while (bits >= 5) {
      out += B32[(v >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += B32[(v << (5 - bits)) & 31]
  while (out.length % 8) out += "="
  return out
}
export function base32Decode(s: string) {
  const t = s.toUpperCase().replace(/[=\s]/g, "")
  let bits = 0
  let v = 0
  const out: number[] = []
  for (const c of t) {
    const i = B32.indexOf(c)
    if (i < 0) throw new Error(`"${c}" isn't a Base32 character`)
    v = (v << 5) | i
    bits += 5
    if (bits >= 8) {
      out.push((v >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

const MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", _: "..--.-", '"': ".-..-.", $: "...-..-", "@": ".--.-.",
}
const UNMORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]))

const dir = (a: string, b: string): Opt => ({ key: "dir", label: "Direction", type: "select", def: "enc", choices: [["enc", a], ["dec", b]] })

/* ── formatting helpers ──────────────────────────────────────────────────── */
export function prettyXml(xml: string, indent = "  ") {
  const doc = new DOMParser().parseFromString(xml, "application/xml")
  const err = doc.querySelector("parsererror")
  if (err) throw new Error(err.textContent?.split("\n")[0] || "Invalid XML")
  const out: string[] = []
  const walk = (n: Node, d: number) => {
    const pad = indent.repeat(d)
    if (n.nodeType === 1) {
      const el = n as Element
      const attrs = [...el.attributes].map((a) => ` ${a.name}="${a.value.replace(/"/g, "&quot;")}"`).join("")
      const kids = [...el.childNodes].filter((c) => !(c.nodeType === 3 && !c.textContent!.trim()))
      if (!kids.length) out.push(`${pad}<${el.tagName}${attrs}/>`)
      else if (kids.length === 1 && kids[0].nodeType === 3) out.push(`${pad}<${el.tagName}${attrs}>${esc(kids[0].textContent!.trim())}</${el.tagName}>`)
      else {
        out.push(`${pad}<${el.tagName}${attrs}>`)
        kids.forEach((k) => walk(k, d + 1))
        out.push(`${pad}</${el.tagName}>`)
      }
    } else if (n.nodeType === 3) out.push(pad + esc(n.textContent!.trim()))
    else if (n.nodeType === 4) out.push(`${pad}<![CDATA[${n.textContent}]]>`)
    else if (n.nodeType === 8) out.push(`${pad}<!--${n.textContent}-->`)
    else if (n.nodeType === 7) out.push(`${pad}<?${(n as ProcessingInstruction).target} ${n.textContent}?>`)
  }
  doc.childNodes.forEach((c) => walk(c, 0))
  const decl = xml.trim().match(/^<\?xml[^>]*\?>/)?.[0]
  return (decl ? decl + "\n" : "") + out.join("\n")
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "))
export function prettyHtml(html: string, indent = "  ") {
  const tokens = html.replace(/>\s+</g, "><").match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []
  let d = 0
  const out: string[] = []
  let raw: string | null = null
  for (const t of tokens) {
    if (raw) {
      out.push(indent.repeat(d) + t.trim())
      if (t.toLowerCase().startsWith(`</${raw}`)) raw = null
      continue
    }
    if (/^<\//.test(t)) {
      d = Math.max(0, d - 1)
      out.push(indent.repeat(d) + t)
    } else if (/^<[a-z]/i.test(t)) {
      const tag = t.match(/^<([a-z0-9-]+)/i)![1].toLowerCase()
      out.push(indent.repeat(d) + t)
      if (!VOID.has(tag) && !t.endsWith("/>")) d++
      if (tag === "script" || tag === "style" || tag === "pre") raw = null
    } else if (t.trim()) out.push(indent.repeat(d) + t.trim())
  }
  // collapse <tag>text</tag> onto one line
  return out.join("\n").replace(/(<([a-z0-9-]+)[^>]*>)\n\s*([^<\n]{0,80})\n\s*(<\/\2>)/gi, "$1$3$4")
}
export const minifyHtml = (s: string) =>
  s
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, "")
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><")
    .trim()
export const minifyCss = (s: string) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>~+])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim()
export function prettyCss(s: string, indent = "  ") {
  const m = minifyCss(s)
  let d = 0
  let out = ""
  for (const ch of m) {
    if (ch === "{") {
      out += " {\n" + indent.repeat(++d)
    } else if (ch === "}") {
      out = out.replace(/\s*$/, "") + ";\n" + indent.repeat(--d < 0 ? (d = 0) : d) + "}\n\n" + indent.repeat(d)
    } else if (ch === ";") out += ";\n" + indent.repeat(d)
    else out += ch
  }
  return out
    .replace(/;;/g, ";")
    .replace(/{\n\s*;/g, "{")
    .replace(/:(?!\s)/g, ": ")
    .replace(/: (hover|focus|active|before|after|root|not|nth|first|last|is|where|has)/g, ":$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
export const minifySql = (s: string) =>
  s
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([,;()=<>])\s*/g, "$1")
    .trim()

/* ── HTTP request builders ───────────────────────────────────────────────── */
const reqOpts: Opt[] = [
  { key: "method", label: "Method", type: "select", def: "POST", choices: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] },
  { key: "url", label: "URL", type: "text", def: "https://api.example.com/v1/users" },
  { key: "headers", label: "Headers (one per line)", type: "textarea", def: "Content-Type: application/json\nAuthorization: Bearer YOUR_TOKEN" },
  { key: "body", label: "Body", type: "textarea", def: '{"name": "Ada", "role": "admin"}' },
]
const hdrs = (s: string) =>
  lines(s)
    .map((l) => l.match(/^\s*([^:]+):\s*(.*)$/))
    .filter(Boolean)
    .map((m) => [m![1].trim(), m![2].trim()] as [string, string])
const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
const hasBody = (o: Vals) => o.body && !["GET", "HEAD"].includes(o.method)

function toCurl(o: Vals) {
  const parts = [`curl${o.method === "GET" ? "" : ` -X ${o.method}`} ${sq(o.url)}`]
  hdrs(o.headers).forEach(([k, v]) => parts.push(`-H ${sq(`${k}: ${v}`)}`))
  if (hasBody(o)) parts.push(`--data ${sq(o.body)}`)
  return parts.join(" \\\n  ")
}
function toFetch(o: Vals) {
  const h = hdrs(o.headers)
  const init: string[] = [`  method: "${o.method}"`]
  if (h.length) init.push(`  headers: {\n${h.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n  }`)
  if (hasBody(o)) init.push(`  body: ${isJson(o.body) ? `JSON.stringify(${o.body.trim()})` : JSON.stringify(o.body)}`)
  return `const res = await fetch(${JSON.stringify(o.url)}, {\n${init.join(",\n")},\n})\n\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`)\nconst data = await res.json()\nconsole.log(data)`
}
function toAxios(o: Vals) {
  const h = hdrs(o.headers)
  const cfg = [`  method: "${o.method.toLowerCase()}"`, `  url: ${JSON.stringify(o.url)}`]
  if (h.length) cfg.push(`  headers: {\n${h.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n  }`)
  if (hasBody(o)) cfg.push(`  data: ${isJson(o.body) ? o.body.trim() : JSON.stringify(o.body)}`)
  return `import axios from "axios"\n\nconst { data } = await axios({\n${cfg.join(",\n")},\n})\nconsole.log(data)`
}
function toHttpie(o: Vals) {
  const parts = [`http ${o.method} ${sq(o.url)}`]
  hdrs(o.headers).forEach(([k, v]) => parts.push(sq(`${k}:${v}`)))
  const cmd = parts.join(" \\\n  ")
  return hasBody(o) ? `echo ${sq(o.body)} | ${cmd}` : cmd
}
function toPython(o: Vals) {
  const h = hdrs(o.headers)
  return `import requests\n\nres = requests.request(\n    ${JSON.stringify(o.method)},\n    ${JSON.stringify(o.url)},\n${h.length ? `    headers={\n${h.map(([k, v]) => `        ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n    },\n` : ""}${hasBody(o) ? `    data=${JSON.stringify(o.body)},\n` : ""})\nres.raise_for_status()\nprint(res.text)`
}
const isJson = (s: string) => {
  try {
    JSON.parse(s)
    return true
  } catch {
    return false
  }
}

/** Parse a curl command into {method,url,headers,body} */
function parseCurl(cmd: string): Vals {
  const s = cmd.replace(/\\\r?\n/g, " ").trim()
  const toks: string[] = []
  const re = /'((?:[^']|'\\'')*)'|"((?:[^"\\]|\\.)*)"|(\S+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) toks.push(m[1] !== undefined ? m[1].replace(/'\\''/g, "'") : m[2] !== undefined ? m[2].replace(/\\(.)/g, "$1") : m[3])
  if (toks[0] !== "curl") throw new Error("Paste a command that starts with curl")
  const o: Vals = { method: "", url: "", headers: "", body: "" }
  const h: string[] = []
  for (let i = 1; i < toks.length; i++) {
    const t = toks[i]
    if (t === "-X" || t === "--request") o.method = toks[++i].toUpperCase()
    else if (t === "-H" || t === "--header") h.push(toks[++i])
    else if (["-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--json"].includes(t)) {
      o.body = toks[++i]
      if (t === "--json") h.push("Content-Type: application/json")
    } else if (t === "-u" || t === "--user") h.push(`Authorization: Basic ${btoa(toks[++i])}`)
    else if (t === "-A" || t === "--user-agent") h.push(`User-Agent: ${toks[++i]}`)
    else if (t === "-b" || t === "--cookie") h.push(`Cookie: ${toks[++i]}`)
    else if (t === "--url") o.url = toks[++i]
    else if (!t.startsWith("-") && !o.url) o.url = t
  }
  o.method ||= o.body ? "POST" : "GET"
  o.headers = h.join("\n")
  return o
}

/* ── references ─────────────────────────────────────────────────────────── */
const STATUS: [number, string, string][] = [
  [100, "Continue", "Keep sending the request body."], [101, "Switching Protocols", "Upgrading, e.g. to WebSocket."], [103, "Early Hints", "Preload hints before the final response."],
  [200, "OK", "The request worked."], [201, "Created", "A new resource was created."], [202, "Accepted", "Queued for processing, not done yet."], [204, "No Content", "Worked, nothing to send back."], [206, "Partial Content", "A byte range of the resource."],
  [301, "Moved Permanently", "The resource has a new permanent URL."], [302, "Found", "Temporarily at another URL."], [303, "See Other", "Fetch the result with GET at another URL."], [304, "Not Modified", "Your cached copy is still fresh."], [307, "Temporary Redirect", "Retry at another URL with the same method."], [308, "Permanent Redirect", "Moved for good; keep the method."],
  [400, "Bad Request", "The request is malformed."], [401, "Unauthorized", "Missing or invalid credentials."], [402, "Payment Required", "Reserved; used for paywalls."], [403, "Forbidden", "Authenticated but not allowed."], [404, "Not Found", "Nothing at this URL."], [405, "Method Not Allowed", "This URL doesn't accept that method."], [406, "Not Acceptable", "Can't produce the format you asked for."], [408, "Request Timeout", "The client took too long."], [409, "Conflict", "Clashes with the current state."], [410, "Gone", "Removed permanently."], [411, "Length Required", "Send a Content-Length header."], [412, "Precondition Failed", "An If-* header check failed."], [413, "Content Too Large", "The body is bigger than allowed."], [414, "URI Too Long", "The URL is too long."], [415, "Unsupported Media Type", "Wrong Content-Type."], [416, "Range Not Satisfiable", "The byte range is invalid."], [418, "I'm a teapot", "An April Fools' joke that stuck."], [422, "Unprocessable Content", "Well-formed but invalid data."], [425, "Too Early", "Replay risk; try later."], [426, "Upgrade Required", "Switch protocols first."], [428, "Precondition Required", "Must be conditional."], [429, "Too Many Requests", "Rate limited; slow down."], [431, "Request Header Fields Too Large", "Headers are too big."], [451, "Unavailable For Legal Reasons", "Blocked for legal reasons."],
  [500, "Internal Server Error", "The server hit an unexpected error."], [501, "Not Implemented", "The server can't do that yet."], [502, "Bad Gateway", "An upstream server sent a bad reply."], [503, "Service Unavailable", "Down or overloaded; try later."], [504, "Gateway Timeout", "An upstream server didn't reply in time."], [505, "HTTP Version Not Supported", "Unsupported HTTP version."], [507, "Insufficient Storage", "The server is out of space."], [511, "Network Authentication Required", "Log in to the network (captive portal)."],
]
export const MIME: [string, string][] = [
  ["html", "text/html"], ["htm", "text/html"], ["css", "text/css"], ["js", "text/javascript"], ["mjs", "text/javascript"], ["json", "application/json"], ["xml", "application/xml"], ["txt", "text/plain"], ["csv", "text/csv"], ["md", "text/markdown"], ["yaml", "application/yaml"], ["yml", "application/yaml"],
  ["png", "image/png"], ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["gif", "image/gif"], ["webp", "image/webp"], ["avif", "image/avif"], ["svg", "image/svg+xml"], ["ico", "image/vnd.microsoft.icon"], ["bmp", "image/bmp"], ["tif", "image/tiff"], ["tiff", "image/tiff"], ["heic", "image/heic"],
  ["mp3", "audio/mpeg"], ["wav", "audio/wav"], ["ogg", "audio/ogg"], ["m4a", "audio/mp4"], ["flac", "audio/flac"], ["aac", "audio/aac"], ["opus", "audio/opus"], ["mp4", "video/mp4"], ["webm", "video/webm"], ["mov", "video/quicktime"], ["mkv", "video/x-matroska"], ["avi", "video/x-msvideo"],
  ["pdf", "application/pdf"], ["zip", "application/zip"], ["gz", "application/gzip"], ["tar", "application/x-tar"], ["7z", "application/x-7z-compressed"], ["rar", "application/vnd.rar"], ["doc", "application/msword"], ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], ["xls", "application/vnd.ms-excel"], ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], ["ppt", "application/vnd.ms-powerpoint"], ["pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"], ["odt", "application/vnd.oasis.opendocument.text"], ["rtf", "application/rtf"], ["epub", "application/epub+zip"],
  ["woff", "font/woff"], ["woff2", "font/woff2"], ["ttf", "font/ttf"], ["otf", "font/otf"], ["wasm", "application/wasm"], ["exe", "application/vnd.microsoft.portable-executable"], ["apk", "application/vnd.android.package-archive"], ["dmg", "application/x-apple-diskimage"], ["ics", "text/calendar"], ["vcf", "text/vcard"], ["sql", "application/sql"], ["sh", "application/x-sh"], ["py", "text/x-python"], ["ts", "video/mp2t"],
]
const HEADERS: [string, string, string][] = [
  ["Accept", "Request", "Formats the client can handle"], ["Accept-Encoding", "Request", "Compression the client supports (gzip, br)"], ["Accept-Language", "Request", "Preferred languages"], ["Authorization", "Request", "Credentials, e.g. Bearer token"], ["Cache-Control", "Both", "Caching rules (max-age, no-store…)"], ["Connection", "Both", "Keep the connection open or close it"], ["Content-Disposition", "Response", "Show inline or download as a file"], ["Content-Encoding", "Both", "Compression applied to the body"], ["Content-Length", "Both", "Body size in bytes"], ["Content-Security-Policy", "Response", "Which sources the page may load"], ["Content-Type", "Both", "Media type of the body"], ["Cookie", "Request", "Cookies sent to the server"], ["CORS: Access-Control-Allow-Origin", "Response", "Which origins may read the response"], ["Access-Control-Allow-Methods", "Response", "Methods allowed for cross-origin calls"], ["Access-Control-Allow-Headers", "Response", "Headers allowed for cross-origin calls"], ["ETag", "Response", "Version tag for caching"], ["Expires", "Response", "When the response goes stale"], ["Host", "Request", "Domain being requested"], ["If-Modified-Since", "Request", "Only send if changed since this date"], ["If-None-Match", "Request", "Only send if the ETag differs"], ["Last-Modified", "Response", "When the resource last changed"], ["Location", "Response", "Where to go for redirects / created items"], ["Origin", "Request", "The origin making the request"], ["Range", "Request", "Ask for part of a file"], ["Referer", "Request", "The page that linked here"], ["Referrer-Policy", "Response", "How much referrer info to send"], ["Retry-After", "Response", "When to try again (429/503)"], ["Server", "Response", "Server software"], ["Set-Cookie", "Response", "Store a cookie in the browser"], ["Strict-Transport-Security", "Response", "Force HTTPS for this domain"], ["Transfer-Encoding", "Both", "chunked, etc."], ["Upgrade", "Request", "Switch protocol, e.g. websocket"], ["User-Agent", "Request", "Client software"], ["Vary", "Response", "Request headers that change the response"], ["WWW-Authenticate", "Response", "How to authenticate (with 401)"], ["X-Content-Type-Options", "Response", "nosniff: don't guess types"], ["X-Frame-Options", "Response", "Allow framing or not"], ["X-Forwarded-For", "Request", "Original client IP behind proxies"], ["X-Request-ID", "Both", "Trace a request across services"],
]
const GIT: [string, string, string][] = [
  ["Setup", "git config --global user.name \"Name\"", "Set your name for commits"], ["Setup", "git init", "Start a repository here"], ["Setup", "git clone <url>", "Copy a remote repository"],
  ["Daily", "git status", "What's changed"], ["Daily", "git add -p", "Stage changes hunk by hunk"], ["Daily", "git commit -m \"msg\"", "Commit staged changes"], ["Daily", "git commit --amend", "Fix the last commit"], ["Daily", "git diff --staged", "See what will be committed"], ["Daily", "git log --oneline --graph --all", "Compact history graph"],
  ["Branches", "git switch -c feature/x", "Create and switch to a branch"], ["Branches", "git branch -d name", "Delete a merged branch"], ["Branches", "git merge feature/x", "Merge a branch into the current one"], ["Branches", "git rebase main", "Replay your commits on top of main"], ["Branches", "git cherry-pick <sha>", "Copy one commit here"],
  ["Remote", "git fetch --prune", "Update remote branches, drop deleted ones"], ["Remote", "git pull --rebase", "Pull without merge commits"], ["Remote", "git push -u origin HEAD", "Push and track the current branch"], ["Remote", "git push --force-with-lease", "Force push safely"],
  ["Undo", "git restore file", "Discard unstaged changes to a file"], ["Undo", "git restore --staged file", "Unstage a file"], ["Undo", "git reset --soft HEAD~1", "Undo the last commit, keep changes staged"], ["Undo", "git revert <sha>", "New commit that undoes another"], ["Undo", "git reflog", "Find 'lost' commits"],
  ["Stash", "git stash push -m \"wip\"", "Shelve changes"], ["Stash", "git stash pop", "Bring them back"],
  ["Inspect", "git blame file", "Who changed each line"], ["Inspect", "git show <sha>", "Show a commit"], ["Inspect", "git bisect start", "Binary-search for a bad commit"], ["Tags", "git tag -a v1.0 -m \"v1.0\"", "Create an annotated tag"], ["Tags", "git push --tags", "Push tags"],
]
const REGEXES: [string, string, string][] = [
  ["Email", "^[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+$", "hello@example.com"], ["URL", "^https?:\\/\\/[^\\s/$.?#].[^\\s]*$", "https://example.com/path"], ["IPv4", "^((25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(25[0-5]|2[0-4]\\d|1?\\d?\\d)$", "192.168.1.1"], ["IPv6 (simple)", "^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$", "2001:0db8:0000:0000:0000:ff00:0042:8329"],
  ["Hex colour", "^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$", "#ff8800"], ["UUID", "^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", "123e4567-e89b-42d3-a456-426614174000"], ["Slug", "^[a-z0-9]+(?:-[a-z0-9]+)*$", "my-blog-post"], ["Username", "^[a-zA-Z0-9_]{3,16}$", "ada_lovelace"],
  ["Strong password", "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{8,}$", "Str0ng!Pass"], ["Date (YYYY-MM-DD)", "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$", "2026-12-08"], ["Time (24h)", "^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$", "23:59"], ["Phone (E.164)", "^\\+[1-9]\\d{6,14}$", "+14155550100"],
  ["Indian PIN code", "^[1-9]\\d{5}$", "110001"], ["US ZIP", "^\\d{5}(-\\d{4})?$", "94105"], ["UK postcode", "^[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}$", "SW1A 1AA"], ["Credit card (Visa)", "^4\\d{12}(\\d{3})?$", "4111111111111111"],
  ["Semantic version", "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-[\\da-z-]+(?:\\.[\\da-z-]+)*)?(?:\\+[\\da-z-]+(?:\\.[\\da-z-]+)*)?$", "1.4.0-beta.2"], ["Integer", "^-?\\d+$", "-42"], ["Decimal", "^-?\\d*\\.\\d+$", "3.14"], ["HTML tag", "<\\/?[a-z][\\s\\S]*?>", "<div class=\"a\">"],
  ["Whitespace at ends", "^\\s+|\\s+$", "  padded  "], ["Duplicate words", "\\b(\\w+)\\s+\\1\\b", "the the"], ["Hashtag", "#[\\p{L}\\d_]+", "#webdev"], ["GSTIN (India)", "^\\d{2}[A-Z]{5}\\d{4}[A-Z][1-9A-Z]Z[\\dA-Z]$", "27AAPFU0939F1ZV"],
]

/* ── cron ─────────────────────────────────────────────────────────────────── */
const CRON_ALIAS: Record<string, string> = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" }
const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
function cronField(f: string, min: number, max: number, names?: string[]) {
  const set = new Set<number>()
  for (const part of f.split(",")) {
    let p = part.toUpperCase()
    names?.forEach((n, i) => n && (p = p.replace(n.toUpperCase(), String(i))))
    const [range, stepS] = p.split("/")
    const step = stepS ? Number(stepS) : 1
    const [a, end] = range === "*" ? [min, max] : range.split("-").map(Number)
    let b = end
    if (b === undefined) b = stepS ? max : a
    if ([a, b, step].some((x) => Number.isNaN(x)) || a < min || b > max + (max === 6 ? 1 : 0) || step < 1) throw new Error(`Bad cron field "${part}"`)
    for (let i = a; i <= b; i += step) set.add(max === 6 && i === 7 ? 0 : i)
  }
  return set
}
export function parseCron(expr: string) {
  const e = CRON_ALIAS[expr.trim()] ?? expr.trim()
  const f = e.split(/\s+/)
  if (f.length !== 5) throw new Error("A cron expression has 5 fields: minute hour day-of-month month day-of-week")
  return {
    f,
    min: cronField(f[0], 0, 59),
    hour: cronField(f[1], 0, 23),
    dom: cronField(f[2], 1, 31),
    mon: cronField(f[3], 1, 12, MONTHS),
    dow: cronField(f[4], 0, 6, DAYS),
  }
}
function cronNext(c: ReturnType<typeof parseCron>, from: Date, n: number) {
  const out: Date[] = []
  const d = new Date(from)
  d.setSeconds(0, 0)
  d.setMinutes(d.getMinutes() + 1)
  const domStar = c.f[2] === "*"
  const dowStar = c.f[4] === "*"
  for (let guard = 0; out.length < n && guard < 600_000; guard++) {
    const dayOk = domStar && dowStar ? true : domStar ? c.dow.has(d.getDay()) : dowStar ? c.dom.has(d.getDate()) : c.dom.has(d.getDate()) || c.dow.has(d.getDay())
    if (!c.mon.has(d.getMonth() + 1) || !dayOk) {
      d.setDate(d.getDate() + 1)
      d.setHours(0, 0)
      continue
    }
    if (!c.hour.has(d.getHours())) {
      d.setHours(d.getHours() + 1, 0)
      continue
    }
    if (c.min.has(d.getMinutes())) out.push(new Date(d))
    d.setMinutes(d.getMinutes() + 1)
  }
  return out
}
function describeCron(c: ReturnType<typeof parseCron>) {
  const [mi, h, dom, mon, dow] = c.f
  const list = (s: Set<number>, f: (n: number) => string) => [...s].sort((a, b) => a - b).map(f).join(", ")
  const t =
    mi === "*" && h === "*"
      ? "every minute"
      : mi.startsWith("*/") && h === "*"
        ? `every ${mi.slice(2)} minutes`
        : h === "*"
          ? `at minute ${list(c.min, String)} of every hour`
          : h.startsWith("*/")
            ? `at minute ${list(c.min, String)} every ${h.slice(2)} hours`
            : `at ${[...c.hour].sort((a, b) => a - b).flatMap((hh) => [...c.min].sort((a, b) => a - b).map((mm) => `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`)).slice(0, 12).join(", ")}`
  const parts = [t]
  if (dom !== "*") parts.push(`on day ${list(c.dom, String)} of the month`)
  if (dow !== "*") parts.push(`${dom !== "*" ? "or " : ""}on ${list(c.dow, (d) => DAYS[d])}`)
  if (mon !== "*") parts.push(`in ${list(c.mon, (m) => MONTHS[m])}`)
  return parts.join(" ").replace(/^./, (x) => x.toUpperCase())
}

/* ── semver ──────────────────────────────────────────────────────────────── */
const SEMVER = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\da-z-]+(?:\.[\da-z-]+)*))?(?:\+([\da-z-]+(?:\.[\da-z-]+)*))?$/i
function semver(v: string) {
  const m = v.trim().match(SEMVER)
  if (!m) throw new Error(`"${v}" isn't a valid semantic version (like 1.4.2 or 2.0.0-beta.1)`)
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? "", build: m[5] ?? "" }
}
function cmpSemver(a: string, b: string) {
  const x = semver(a)
  const y = semver(b)
  for (const k of ["major", "minor", "patch"] as const) if (x[k] !== y[k]) return x[k] - y[k]
  if (x.pre === y.pre) return 0
  if (!x.pre) return 1
  if (!y.pre) return -1
  const xp = x.pre.split(".")
  const yp = y.pre.split(".")
  for (let i = 0; i < Math.max(xp.length, yp.length); i++) {
    if (xp[i] === undefined) return -1
    if (yp[i] === undefined) return 1
    const na = /^\d+$/.test(xp[i])
    const nb = /^\d+$/.test(yp[i])
    if (na && nb && +xp[i] !== +yp[i]) return +xp[i] - +yp[i]
    if (na !== nb) return na ? -1 : 1
    if (xp[i] !== yp[i]) return xp[i] < yp[i] ? -1 : 1
  }
  return 0
}

/* ── JWT (HS256/384/512) ─────────────────────────────────────────────────── */
async function hmac(alg: string, secret: string, data: string) {
  const hash = { HS256: "SHA-256", HS384: "SHA-384", HS512: "SHA-512" }[alg]
  if (!hash) throw new Error("Only HS256, HS384 and HS512 can be signed in the browser with a shared secret")
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash }, false, ["sign"])
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)))
}
const b64urlJson = (o: unknown) => b64url(enc.encode(JSON.stringify(o)))
function decodeJwt(t: string) {
  const p = t.trim().split(".")
  if (p.length < 2) throw new Error("A JWT has three parts separated by dots")
  const part = (s: string) => JSON.parse(dec.decode(b64ToBytes(s)))
  return { header: part(p[0]), payload: part(p[1]), sig: p[2] ?? "", parts: p }
}

/* ── GitHub URLs ─────────────────────────────────────────────────────────── */
function parseGithub(u: string): Result {
  const s = u.trim().replace(/^git@github\.com:/, "https://github.com/").replace(/\.git$/, "")
  const url = new URL(s.startsWith("http") ? s : `https://${s}`)
  const host = url.hostname
  const p = url.pathname.split("/").filter(Boolean)
  let owner = p[0]
  let repo = p[1]
  let kind = "Repository"
  let ref = ""
  let path = ""
  if (host === "raw.githubusercontent.com") {
    ;[owner, repo, ref] = p
    path = p.slice(3).join("/")
    kind = "Raw file"
  } else if (p[2] === "blob" || p[2] === "tree") {
    kind = p[2] === "blob" ? "File" : "Folder"
    ref = p[3]
    path = p.slice(4).join("/")
  } else if (p[2] === "pull") kind = `Pull request #${p[3]}`
  else if (p[2] === "issues") kind = p[3] ? `Issue #${p[3]}` : "Issues"
  else if (p[2] === "commit") {
    kind = "Commit"
    ref = p[3]
  } else if (p[2] === "releases") kind = "Releases"
  if (!owner) throw new Error("No owner in that URL")
  const stats = [
    { label: "Type", value: kind, big: true },
    { label: "Owner", value: owner },
    { label: "Repository", value: repo ?? "–" },
    { label: "Branch / ref", value: ref || "–" },
    { label: "Path", value: path || "–" },
  ]
  const rows: string[][] = []
  if (repo) {
    rows.push(["Web", `https://github.com/${owner}/${repo}`], ["Clone (HTTPS)", `https://github.com/${owner}/${repo}.git`], ["Clone (SSH)", `git@github.com:${owner}/${repo}.git`], ["GitHub CLI", `gh repo clone ${owner}/${repo}`], ["ZIP download", `https://github.com/${owner}/${repo}/archive/refs/heads/${ref || "main"}.zip`])
    if (path && ref) rows.push(["Raw file", `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`], ["jsDelivr CDN", `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${ref}/${path}`])
  }
  return { stats, table: { head: ["Link", "URL"], rows } }
}

/* ── user agent ──────────────────────────────────────────────────────────── */
function parseUA(ua: string): Result {
  const find = (pairs: [RegExp, string][]) => {
    for (const [re, name] of pairs) {
      const m = ua.match(re)
      if (m) return `${name}${m[1] ? " " + m[1].replace(/_/g, ".") : ""}`
    }
    return "Unknown"
  }
  const browser = find([[/Edg(?:e|A|iOS)?\/([\d.]+)/, "Edge"], [/OPR\/([\d.]+)/, "Opera"], [/SamsungBrowser\/([\d.]+)/, "Samsung Internet"], [/Firefox\/([\d.]+)/, "Firefox"], [/FxiOS\/([\d.]+)/, "Firefox (iOS)"], [/CriOS\/([\d.]+)/, "Chrome (iOS)"], [/Chrome\/([\d.]+)/, "Chrome"], [/Version\/([\d.]+).*Safari/, "Safari"], [/MSIE ([\d.]+)|Trident.*rv:([\d.]+)/, "Internet Explorer"]])
  const os = find([[/Windows NT 10\.0/, "Windows 10/11"], [/Windows NT ([\d.]+)/, "Windows NT"], [/iPhone OS ([\d_]+)/, "iOS"], [/iPad.*OS ([\d_]+)/, "iPadOS"], [/Mac OS X ([\d_]+)/, "macOS"], [/Android ([\d.]+)/, "Android"], [/CrOS/, "ChromeOS"], [/Linux/, "Linux"]])
  const engine = /Gecko\/\d/.test(ua) && /Firefox/.test(ua) ? "Gecko" : /AppleWebKit/.test(ua) ? (/Chrome|Chromium|Edg|OPR/.test(ua) ? "Blink" : "WebKit") : /Trident/.test(ua) ? "Trident" : "Unknown"
  const device = /iPad|Tablet/.test(ua) ? "Tablet" : /Mobi|iPhone|Android/.test(ua) ? "Mobile" : /bot|crawl|spider|slurp/i.test(ua) ? "Bot" : "Desktop"
  return {
    stats: [
      { label: "Browser", value: browser, big: true },
      { label: "Operating system", value: os },
      { label: "Engine", value: engine },
      { label: "Device", value: device },
      { label: "Bot?", value: /bot|crawl|spider|slurp|bingpreview|facebookexternalhit/i.test(ua) ? "Yes" : "No" },
    ],
  }
}

/* ── custom tools ────────────────────────────────────────────────────────── */
function HttpClient() {
  const [method, setMethod] = useState("GET")
  const [url, setUrl] = useState("https://jsonplaceholder.typicode.com/todos/1")
  const [headers, setHeaders] = useState("Accept: application/json")
  const [body, setBody] = useState("")
  const [res, setRes] = useState<{ status: number; statusText: string; ms: number; headers: [string, string][]; body: string; size: number } | null>(null)
  const [err, setErr] = useState("")
  const [busy, setBusy] = useState(false)
  async function send() {
    setBusy(true)
    setErr("")
    setRes(null)
    const t0 = performance.now()
    try {
      const r = await fetch(url, { method, headers: Object.fromEntries(hdrs(headers)), body: ["GET", "HEAD"].includes(method) || !body ? undefined : body })
      const text = await r.text()
      let pretty = text
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2)
      } catch {}
      setRes({ status: r.status, statusText: r.statusText, ms: Math.round(performance.now() - t0), headers: [...r.headers], body: pretty, size: enc.encode(text).length })
    } catch (e) {
      setErr(`${e instanceof Error ? e.message : e}. The API may not allow requests from browsers (CORS), or the URL is unreachable.`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-4">
      <Panel title="Request">
        <div className="flex flex-col gap-2 sm:flex-row">
          <select className={cn(field, "sm:w-32")} value={method} onChange={(e) => setMethod(e.target.value)}>
            {["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <input className={cn(field, "font-mono")} value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          <Btn onClick={send} disabled={busy || !url} className="shrink-0 px-6">
            {busy ? "Sending…" : "Send"}
          </Btn>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label>
            <span className={kicker}>Headers</span>
            <textarea className={cn(field, "mt-1 min-h-28 font-mono text-xs")} value={headers} onChange={(e) => setHeaders(e.target.value)} />
          </label>
          <label>
            <span className={kicker}>Body</span>
            <textarea className={cn(field, "mt-1 min-h-28 font-mono text-xs")} value={body} placeholder='{"key": "value"}' onChange={(e) => setBody(e.target.value)} />
          </label>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Requests go straight from your browser to the API, so the API must allow cross-origin requests (CORS).</p>
      </Panel>
      {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{err}</p>}
      {res && (
        <Panel title="Response" action={<CopyBtn text={res.body} />}>
          <Stats
            stats={[
              { label: "Status", value: `${res.status} ${res.statusText}`, big: true },
              { label: "Time", value: `${res.ms} ms` },
              { label: "Size", value: `${res.size.toLocaleString()} B` },
            ]}
          />
          <pre className="mt-3 max-h-96 overflow-auto rounded-xl border bg-muted/40 p-3 font-mono text-xs">{res.body}</pre>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-muted-foreground">Response headers ({res.headers.length})</summary>
            <div className="mt-2">
              <Table head={["Header", "Value"]} rows={res.headers} />
            </div>
          </details>
        </Panel>
      )}
    </div>
  )
}

function Playground({ kind }: { kind: "html" | "js" | "css" }) {
  const [html, setHtml] = useState(kind === "css" ? '<div class="card">\n  <h1>Hello</h1>\n  <p>Edit the CSS on the left.</p>\n  <button>Click me</button>\n</div>' : '<h1>Hello, world</h1>\n<p id="out">Edit me!</p>\n<button onclick="document.getElementById(\'out\').textContent = new Date()">Show time</button>')
  const [css, setCss] = useState(kind === "css" ? "body { font-family: system-ui; display: grid; place-items: center; min-height: 90vh; background: #f4efe6; }\n.card { background: white; padding: 2rem; border-radius: 1.5rem; box-shadow: 0 20px 40px -20px #0004; }\nbutton { background: #c2410c; color: white; border: 0; padding: .6rem 1.2rem; border-radius: 999px; }" : "body { font-family: system-ui; padding: 1rem; }\nh1 { color: #c2410c; }")
  const [js, setJs] = useState(kind === "js" ? "const nums = [1, 2, 3, 4, 5]\nconsole.log('sum:', nums.reduce((a, b) => a + b, 0))\nconsole.log({ doubled: nums.map((n) => n * 2) })\ndocument.body.innerHTML += '<p>Hello from JavaScript</p>'" : "")
  const [logs, setLogs] = useState<string[]>([])
  const [doc, setDoc] = useState("")
  useEffect(() => {
    const t = setTimeout(() => {
      setLogs([])
      const hook = `<script>(()=>{const s=(t,a)=>parent.postMessage({__pg:1,t,m:a.map(x=>{try{return typeof x==='string'?x:JSON.stringify(x,null,1)}catch{return String(x)}}).join(' ')},'*');['log','info','warn','error'].forEach(k=>{const o=console[k];console[k]=(...a)=>{s(k,a);o(...a)}});addEventListener('error',e=>s('error',[e.message]))})()<\/script>`
      setDoc(`<!doctype html><html><head><meta charset="utf-8">${hook}<style>${css}</style></head><body>${html}<script>${js.replace(/<\/script>/gi, "<\\/script>")}<\/script></body></html>`)
    }, 350)
    return () => clearTimeout(t)
  }, [html, css, js])
  useEffect(() => {
    const on = (e: MessageEvent) => e.data?.__pg && setLogs((l) => [...l.slice(-200), `${e.data.t === "log" ? "›" : e.data.t}: ${e.data.m}`])
    addEventListener("message", on)
    return () => removeEventListener("message", on)
  }, [])
  const editors: [string, string, (s: string) => void][] = kind === "css" ? [["HTML", html, setHtml], ["CSS", css, setCss]] : kind === "js" ? [["JavaScript", js, setJs], ["HTML", html, setHtml]] : [["HTML", html, setHtml], ["CSS", css, setCss], ["JavaScript", js, setJs]]
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        {editors.map(([l, v, set]) => (
          <Panel key={l} title={l}>
            <textarea className={cn(field, "min-h-40 font-mono text-[13px]")} value={v} spellCheck={false} onChange={(e) => set(e.target.value)} />
          </Panel>
        ))}
      </div>
      <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
        <Panel title="Result">
          <iframe title="Preview" sandbox="allow-scripts allow-modals" srcDoc={doc} className="h-[26rem] w-full rounded-xl border bg-white" />
        </Panel>
        {(kind !== "css" || logs.length > 0) && (
          <Panel title="Console">
            <pre className="max-h-48 min-h-16 overflow-auto rounded-xl bg-zinc-950 p-3 font-mono text-xs text-zinc-100">{logs.join("\n") || "Console output appears here."}</pre>
          </Panel>
        )}
      </div>
    </div>
  )
}

function KeyboardTester() {
  const [last, setLast] = useState<KeyboardEvent | null>(null)
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const [down, setDown] = useState<Set<string>>(new Set())
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (!["F5", "F12"].includes(e.key) && !(e.metaKey || e.ctrlKey)) e.preventDefault()
      setLast(e)
      setSeen((s) => new Set(s).add(e.code))
      setDown((s) => new Set(s).add(e.code))
    }
    const ku = (e: KeyboardEvent) => setDown((s) => {
      const n = new Set(s)
      n.delete(e.code)
      return n
    })
    addEventListener("keydown", kd)
    addEventListener("keyup", ku)
    return () => {
      removeEventListener("keydown", kd)
      removeEventListener("keyup", ku)
    }
  }, [])
  const rows = [
    ["Escape", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"],
    ["Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal", "Backspace"],
    ["Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash"],
    ["CapsLock", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "Enter"],
    ["ShiftLeft", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "ShiftRight"],
    ["ControlLeft", "MetaLeft", "AltLeft", "Space", "AltRight", "MetaRight", "ControlRight", "ArrowLeft", "ArrowUp", "ArrowDown", "ArrowRight"],
  ]
  const label = (c: string) => c.replace(/^Key|^Digit/, "").replace("Left", "").replace("Right", "").replace("Backquote", "`").replace("Minus", "-").replace("Equal", "=").replace("BracketL", "[").replace("BracketR", "]").replace("Backslash", "\\").replace("Semicolon", ";").replace("Quote", "'").replace("Comma", ",").replace("Period", ".").replace("Slash", "/").replace("Arrow", "").replace("Control", "Ctrl").replace("Meta", "⌘")
  return (
    <div className="space-y-4">
      <Panel title="Press any key">
        <Stats
          stats={[
            { label: "key", value: last ? JSON.stringify(last.key) : "–", big: true },
            { label: "code", value: last?.code ?? "–" },
            { label: "keyCode (legacy)", value: last?.keyCode ?? "–" },
            { label: "Location", value: last ? ["Standard", "Left", "Right", "Numpad"][last.location] : "–" },
            { label: "Modifiers", value: last ? [last.ctrlKey && "Ctrl", last.altKey && "Alt", last.shiftKey && "Shift", last.metaKey && "Meta"].filter(Boolean).join(" + ") || "None" : "–" },
            { label: "Keys tested", value: seen.size },
          ]}
        />
      </Panel>
      <Panel title="Keyboard map" action={<Btn variant="ghost" className="py-1 text-xs" onClick={() => setSeen(new Set())}>Reset</Btn>}>
        <div className="space-y-1.5 overflow-x-auto">
          {rows.map((r, i) => (
            <div key={i} className="flex gap-1.5">
              {r.map((c) => (
                <span
                  key={c}
                  className={cn(
                    "flex h-10 min-w-10 items-center justify-center rounded-lg border px-2 font-mono text-xs transition",
                    c === "Space" && "min-w-64",
                    down.has(c) ? "scale-95 border-primary bg-primary text-primary-foreground" : seen.has(c) ? "border-emerald-400 bg-emerald-500/15" : "bg-background"
                  )}
                >
                  {label(c)}
                </span>
              ))}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}

function BrowserInfo() {
  const [rows, setRows] = useState<[string, string][]>([])
  useEffect(() => {
    const n = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; downlink?: number } }
    const gl = document.createElement("canvas").getContext("webgl")
    const dbg = gl?.getExtension("WEBGL_debug_renderer_info")
    setRows([
      ["User agent", n.userAgent],
      ["Language", `${n.language} (${n.languages?.join(", ")})`],
      ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
      ["Screen", `${screen.width}×${screen.height} @ ${devicePixelRatio}x, ${screen.colorDepth}-bit`],
      ["Window", `${innerWidth}×${innerHeight}`],
      ["CPU cores", String(n.hardwareConcurrency ?? "unknown")],
      ["Device memory", n.deviceMemory ? `${n.deviceMemory} GB (approx.)` : "unknown"],
      ["Connection", n.connection ? `${n.connection.effectiveType ?? "?"}, ~${n.connection.downlink ?? "?"} Mbps` : "unknown"],
      ["Online", String(n.onLine)],
      ["Cookies enabled", String(n.cookieEnabled)],
      ["Do Not Track", String(n.doNotTrack ?? "unset")],
      ["Touch points", String(n.maxTouchPoints)],
      ["Colour scheme", matchMedia("(prefers-color-scheme: dark)").matches ? "Dark" : "Light"],
      ["Reduced motion", String(matchMedia("(prefers-reduced-motion: reduce)").matches)],
      ["GPU", dbg && gl ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "hidden"],
      ["WebGL", gl ? "Yes" : "No"],
      ["WebAssembly", typeof WebAssembly === "object" ? "Yes" : "No"],
      ["Service workers", "serviceWorker" in n ? "Yes" : "No"],
      ["Clipboard API", "clipboard" in n ? "Yes" : "No"],
      ["Web Share", "share" in n ? "Yes" : "No"],
      ["Bluetooth", "bluetooth" in n ? "Yes" : "No"],
      ["Local storage", (() => { try { localStorage.setItem("_t", "1"); localStorage.removeItem("_t"); return "Yes" } catch { return "No" } })()],
    ])
  }, [])
  return (
    <Panel title="Your browser" action={<CopyBtn text={rows.map(([k, v]) => `${k}: ${v}`).join("\n")} label="Copy all" />}>
      <Table head={["Property", "Value"]} rows={rows} />
    </Panel>
  )
}

function RegexLibrary() {
  const [q, setQ] = useState("")
  const [test, setTest] = useState("")
  const rows = REGEXES.filter(([n, p]) => (n + p).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <input className={field} placeholder="Search patterns…" value={q} onChange={(e) => setQ(e.target.value)} />
        <input className={cn(field, "font-mono")} placeholder="Type something to test against every pattern…" value={test} onChange={(e) => setTest(e.target.value)} />
      </div>
      <ul className="space-y-2">
        {rows.map(([n, p, ex]) => {
          const re = new RegExp(p, "u")
          const sample = test || ex
          const ok = re.test(sample)
          return (
            <li key={n} className="rounded-2xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{n}</span>
                <span className="flex items-center gap-2">
                  <span className={cn("rounded-full px-2 py-0.5 text-xs", ok ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-red-500/15 text-red-700 dark:text-red-300")}>
                    {ok ? "matches" : "no match"} “{sample.slice(0, 30)}”
                  </span>
                  <CopyBtn text={p} />
                </span>
              </div>
              <code className="mt-2 block break-all rounded-lg bg-muted/50 px-2 py-1.5 font-mono text-xs">/{p}/</code>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function JwtInspect() {
  const [token, setToken] = useState("")
  const [secret, setSecret] = useState("your-256-bit-secret")
  const [verdict, setVerdict] = useState("")
  useEffect(() => {
    ;(async () => {
      if (!token) {
        const t = await signJwt({ alg: "HS256", typ: "JWT" }, { sub: "1234567890", name: "Ada Lovelace", iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 }, "your-256-bit-secret")
        setToken(t)
      }
    })()
  }, [token])
  const info = useMemo(() => {
    try {
      return { d: decodeJwt(token) }
    } catch (e) {
      return { err: e instanceof Error ? e.message : String(e) }
    }
  }, [token])
  useEffect(() => {
    let live = true
    ;(async () => {
      if (!info.d) return setVerdict("")
      try {
        const sig = b64url(await hmac(info.d.header.alg, secret, `${info.d.parts[0]}.${info.d.parts[1]}`))
        if (live) setVerdict(sig === info.d.sig ? "valid" : "invalid")
      } catch (e) {
        if (live) setVerdict(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => {
      live = false
    }
  }, [info, secret])
  const now = Date.now() / 1000
  const p = info.d?.payload ?? {}
  const ts = (n?: number) => (n ? `${new Date(n * 1000).toLocaleString()} (${n > now ? "in " : ""}${rel(n - now)}${n > now ? "" : " ago"})` : "–")
  return (
    <div className="space-y-4">
      <Panel title="Token">
        <textarea className={cn(field, "min-h-28 break-all font-mono text-xs")} value={token} onChange={(e) => setToken(e.target.value)} />
        <label className="mt-3 block">
          <span className={kicker}>Secret (to verify HS256/384/512 signatures)</span>
          <input className={cn(field, "mt-1 font-mono")} value={secret} onChange={(e) => setSecret(e.target.value)} />
        </label>
      </Panel>
      {info.err ? (
        <p className="text-sm text-red-600">{info.err}</p>
      ) : (
        <>
          <Stats
            stats={[
              { label: "Signature", value: verdict === "valid" ? "✓ Verified" : verdict === "invalid" ? "✗ Doesn't match secret" : verdict || "…", big: true },
              { label: "Algorithm", value: info.d?.header.alg ?? "–" },
              { label: "Status", value: p.exp ? (p.exp < now ? "Expired" : "Not expired") : "No expiry" },
              { label: "Issued", value: ts(p.iat) },
              { label: "Expires", value: ts(p.exp) },
              { label: "Not before", value: ts(p.nbf) },
            ]}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Header" action={<CopyBtn text={JSON.stringify(info.d?.header, null, 2)} />}>
              <pre className="overflow-auto rounded-xl bg-muted/40 p-3 font-mono text-xs">{JSON.stringify(info.d?.header, null, 2)}</pre>
            </Panel>
            <Panel title="Payload" action={<CopyBtn text={JSON.stringify(p, null, 2)} />}>
              <pre className="overflow-auto rounded-xl bg-muted/40 p-3 font-mono text-xs">{JSON.stringify(p, null, 2)}</pre>
            </Panel>
          </div>
        </>
      )}
    </div>
  )
}
const rel = (s: number) => {
  const a = Math.abs(s)
  return a < 60 ? `${Math.round(a)}s` : a < 3600 ? `${Math.round(a / 60)} min` : a < 86400 ? `${Math.round(a / 3600)} h` : `${Math.round(a / 86400)} days`
}
async function signJwt(header: Vals, payload: Vals, secret: string) {
  const data = `${b64urlJson(header)}.${b64urlJson(payload)}`
  return `${data}.${b64url(await hmac(header.alg, secret, data))}`
}

const GITIGNORE: Record<string, string> = {
  node: "node_modules/\nnpm-debug.log*\nyarn-debug.log*\nyarn-error.log*\npnpm-debug.log*\n.pnpm-store/\n.npm/\n.eslintcache",
  next: ".next/\nout/\nnext-env.d.ts\n.vercel/",
  python: "__pycache__/\n*.py[cod]\n*.egg-info/\n.venv/\nvenv/\n.pytest_cache/\n.mypy_cache/\n.ruff_cache/\ndist/\nbuild/",
  java: "*.class\ntarget/\n*.jar\n.gradle/\nbuild/",
  go: "bin/\n*.exe\n*.test\n*.out\nvendor/",
  rust: "target/\nCargo.lock.bak",
  env: ".env\n.env.*\n!.env.example",
  macos: ".DS_Store\n.AppleDouble\n.LSOverride\n._*",
  windows: "Thumbs.db\nDesktop.ini\n$RECYCLE.BIN/",
  ide: ".vscode/*\n!.vscode/extensions.json\n.idea/\n*.swp\n*.swo",
  logs: "logs/\n*.log",
  coverage: "coverage/\n.nyc_output/",
  terraform: ".terraform/\n*.tfstate\n*.tfstate.*\n*.tfvars",
  android: "*.apk\n*.aab\n.gradle/\nlocal.properties\n/build",
  ios: "xcuserdata/\n*.xcuserstate\nPods/\nDerivedData/",
}

const commonReq = { type: "gen" as const, opts: reqOpts, mono: true }

const specs: SpecMap = {
  "http-client": { type: "custom", C: HttpClient },
  "html-playground": { type: "custom", C: () => <Playground kind="html" /> },
  "javascript-playground": { type: "custom", C: () => <Playground kind="js" /> },
  "css-playground": { type: "custom", C: () => <Playground kind="css" /> },
  "keyboard-tester": { type: "custom", C: KeyboardTester },
  "browser-info": { type: "custom", C: BrowserInfo },
  "regex-library": { type: "custom", C: RegexLibrary },
  "jwt-inspect": { type: "custom", C: JwtInspect },

  "sql-formatter": {
    type: "text",
    sample: "select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = 1 group by u.id, u.name having count(o.id) > 2 order by orders desc limit 10;",
    opts: [
      { key: "lang", label: "Dialect", type: "select", def: "sql", choices: [["sql", "Standard SQL"], ["postgresql", "PostgreSQL"], ["mysql", "MySQL"], ["sqlite", "SQLite"], ["tsql", "SQL Server"], ["bigquery", "BigQuery"], ["snowflake", "Snowflake"]] },
      { key: "kw", label: "Keywords", type: "select", def: "upper", choices: [["upper", "UPPERCASE"], ["lower", "lowercase"], ["preserve", "As typed"]] },
      { key: "indent", label: "Indent", type: "select", def: "2", choices: ["2", "4"] },
    ],
    run: (s, o) => sqlFormat(s, { language: o.lang, keywordCase: o.kw, tabWidth: Number(o.indent) }),
    outName: "query.sql",
  },
  "sql-minifier": { type: "text", sample: "SELECT id,\n       name\n  FROM users -- active only\n WHERE active = 1;", run: minifySql, outName: "query.min.sql" },
  "curl-generator": { ...commonReq, run: toCurl },
  "fetch-generator": { ...commonReq, run: toFetch },
  "axios-generator": { ...commonReq, run: toAxios },
  "httpie-generator": { ...commonReq, run: toHttpie },
  "curl-converter": {
    type: "text",
    sample: `curl -X POST 'https://api.example.com/v1/users' \\\n  -H 'Content-Type: application/json' \\\n  -H 'Authorization: Bearer TOKEN' \\\n  --data '{"name":"Ada"}'`,
    opts: [{ key: "to", label: "Convert to", type: "select", def: "fetch", choices: [["fetch", "JavaScript fetch"], ["axios", "Axios"], ["python", "Python requests"], ["httpie", "HTTPie"]] }],
    run: (s, o) => {
      const r = parseCurl(s)
      return o.to === "axios" ? toAxios(r) : o.to === "python" ? toPython(r) : o.to === "httpie" ? toHttpie(r) : toFetch(r)
    },
  },
  "subnet-calculator": {
    type: "calc",
    fields: [{ key: "cidr", label: "IP address / prefix", type: "text", def: "192.168.10.37/24" }],
    run: (v) => {
      const c = parseCidr(v.cidr)
      const hosts = c.prefix >= 31 ? c.size : c.size - 2
      return {
        stats: [
          { label: "Network", value: `${intToIp4(c.network)}/${c.prefix}`, big: true },
          { label: "Subnet mask", value: intToIp4(c.mask) },
          { label: "Wildcard", value: intToIp4(~c.mask >>> 0) },
          { label: "Broadcast", value: intToIp4(c.broadcast) },
          { label: "First host", value: intToIp4(c.prefix >= 31 ? c.network : c.network + 1) },
          { label: "Last host", value: intToIp4(c.prefix >= 31 ? c.broadcast : c.broadcast - 1) },
          { label: "Usable hosts", value: hosts.toLocaleString() },
          { label: "Total addresses", value: c.size.toLocaleString() },
          { label: "Type", value: ipClass(c.ip) },
        ],
        table: { head: ["", "Binary"], rows: [["Address", toBin(c.ip)], ["Mask", toBin(c.mask)], ["Network", toBin(c.network)]] },
      }
    },
  },
  "cidr-splitter": {
    type: "calc",
    fields: [
      { key: "cidr", label: "Network", type: "text", def: "10.0.0.0/22" },
      { key: "to", label: "Split into /", type: "number", def: 24, min: 1, max: 32 },
    ],
    run: (v) => {
      const c = parseCidr(v.cidr)
      const to = Number(v.to)
      if (!(to >= c.prefix && to <= 32)) throw new Error(`New prefix must be between /${c.prefix} and /32`)
      const count = 2 ** (to - c.prefix)
      if (count > 4096) throw new Error("That makes more than 4,096 subnets; pick a smaller split")
      const size = 2 ** (32 - to)
      const rows = Array.from({ length: count }, (_, i) => {
        const n = c.network + i * size
        return [`${intToIp4(n)}/${to}`, intToIp4(n + (to >= 31 ? 0 : 1)), intToIp4(n + size - (to >= 31 ? 1 : 2)), intToIp4(n + size - 1)]
      })
      return { stats: [{ label: "Subnets", value: count, big: true }, { label: "Addresses each", value: size.toLocaleString() }], table: { head: ["Subnet", "First host", "Last host", "Broadcast"], rows } }
    },
  },
  "ip-range-to-cidr": {
    type: "calc",
    fields: [
      { key: "a", label: "Start address", type: "text", def: "192.168.0.10" },
      { key: "b", label: "End address", type: "text", def: "192.168.0.100" },
    ],
    run: (v) => {
      const list = rangeToCidrs(ip4ToInt(v.a), ip4ToInt(v.b))
      return { stats: [{ label: "CIDR blocks", value: list.length, big: true }], text: list.join("\n") }
    },
  },
  "ipv6-calculator": {
    type: "calc",
    fields: [{ key: "ip", label: "IPv6 address / prefix", type: "text", def: "2001:db8:85a3::8a2e:370:7334/64" }],
    run: (v) => {
      const [a, p = "128"] = v.ip.trim().split("/")
      const prefix = Number(p)
      if (!(prefix >= 0 && prefix <= 128)) throw new Error("Prefix must be 0–128")
      const full = expand6(a)
      const n = big6(full)
      const mask = prefix === 0 ? BigInt(0) : ((BigInt(1) << BigInt(128)) - BigInt(1)) ^ ((BigInt(1) << BigInt(128 - prefix)) - BigInt(1))
      const net = n & mask
      const last = net | (((BigInt(1) << BigInt(128)) - BigInt(1)) ^ mask)
      return {
        stats: [
          { label: "Compressed", value: compress6(full), big: true },
          { label: "Expanded", value: full },
          { label: "Network", value: `${compress6(fromBig6(net))}/${prefix}` },
          { label: "First address", value: compress6(fromBig6(net)) },
          { label: "Last address", value: compress6(fromBig6(last)) },
          { label: "Addresses", value: prefix >= 64 ? pow2(128 - prefix).toLocaleString() : `2^${128 - prefix}` },
          { label: "Type", value: full.startsWith("fe80") ? "Link-local" : /^f[cd]/.test(full) ? "Unique local (private)" : full === "0000:0000:0000:0000:0000:0000:0000:0001" ? "Loopback" : full.startsWith("ff") ? "Multicast" : full.startsWith("2001:0db8") ? "Documentation" : "Global unicast" },
          { label: "Reverse DNS", value: [...full.replace(/:/g, "")].reverse().join(".") + ".ip6.arpa" },
        ],
      }
    },
  },
  "ip-converter": {
    type: "calc",
    fields: [{ key: "ip", label: "IPv4 address, integer or hex", type: "text", def: "192.168.1.1" }],
    run: (v) => {
      const s = v.ip.trim()
      const n = /^\d+$/.test(s) ? Number(s) >>> 0 : /^0x[0-9a-f]+$/i.test(s) ? Number(s) >>> 0 : ip4ToInt(s)
      return {
        stats: [
          { label: "Dotted decimal", value: intToIp4(n), big: true },
          { label: "Integer", value: n },
          { label: "Hex", value: "0x" + n.toString(16).toUpperCase().padStart(8, "0") },
          { label: "Octal", value: "0" + n.toString(8) },
          { label: "Binary", value: toBin(n) },
          { label: "IPv4-mapped IPv6", value: `::ffff:${intToIp4(n)}` },
          { label: "Type", value: ipClass(n) },
        ],
      }
    },
  },
  "chmod-calculator": {
    type: "calc",
    fields: [
      { key: "num", label: "Numeric (overrides boxes when filled)", type: "text", def: "" },
      ...(["Owner", "Group", "Others"] as const).flatMap((w, i) =>
        (["read", "write", "execute"] as const).map((p, j) => ({ key: `${i}${j}`, label: `${w} ${p}`, type: "bool" as const, def: i === 0 ? true : j !== 1 }))
      ),
    ],
    run: (v) => {
      let bits: number[]
      if (/^[0-7]{3,4}$/.test(String(v.num).trim())) bits = String(v.num).trim().slice(-3).split("").map(Number)
      else bits = [0, 1, 2].map((i) => (v[`${i}0`] ? 4 : 0) + (v[`${i}1`] ? 2 : 0) + (v[`${i}2`] ? 1 : 0))
      const sym = bits.map((b) => (b & 4 ? "r" : "-") + (b & 2 ? "w" : "-") + (b & 1 ? "x" : "-")).join("")
      return {
        stats: [
          { label: "Numeric", value: bits.join(""), big: true },
          { label: "Symbolic", value: sym },
          { label: "Command", value: `chmod ${bits.join("")} file` },
          { label: "ls -l shows", value: `-${sym}` },
        ],
        table: { head: ["Who", "Read", "Write", "Execute"], rows: ["Owner", "Group", "Others"].map((w, i) => [w, bits[i] & 4 ? "✓" : "–", bits[i] & 2 ? "✓" : "–", bits[i] & 1 ? "✓" : "–"]) },
      }
    },
  },
  "cron-helper": {
    type: "calc",
    fields: [
      { key: "expr", label: "Cron expression", type: "text", def: "*/15 9-17 * * 1-5", hint: "minute hour day month weekday, or @daily, @hourly…" },
      { key: "n", label: "Show next runs", type: "number", def: 8, min: 1, max: 50 },
    ],
    run: (v) => {
      const c = parseCron(v.expr)
      const next = cronNext(c, new Date(), Math.min(50, Math.max(1, v.n || 8)))
      return {
        stats: [{ label: "Runs", value: describeCron(c), big: true }],
        table: { head: ["#", "Next run (your time)"], rows: next.map((d, i) => [i + 1, d.toLocaleString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })]) },
      }
    },
  },
  "regex-match-extractor": {
    type: "text",
    sample: "Order #1234 shipped to ada@example.com. Order #5678 to bob@test.io.",
    opts: [
      { key: "re", label: "Pattern", type: "text", def: "#(\\d+)" },
      { key: "flags", label: "Flags", type: "text", def: "g" },
      { key: "group", label: "Capture group (0 = whole match)", type: "number", def: 1, min: 0 },
    ],
    run: (s, o) => {
      const flags = o.flags.includes("g") ? o.flags : o.flags + "g"
      return [...s.matchAll(new RegExp(o.re, flags))].map((m) => m[o.group || 0] ?? "").join("\n")
    },
  },
  "regex-escape": { type: "text", sample: "price: $10.00 (approx.) [USD]", run: (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") },
  "regex-splitter": {
    type: "text",
    sample: "apples, bananas;cherries | dates",
    opts: [
      { key: "re", label: "Split on (regex)", type: "text", def: "\\s*[,;|]\\s*" },
      { key: "trim", label: "Drop empty parts", type: "bool", def: true },
    ],
    run: (s, o) => s.split(new RegExp(o.re)).filter((x) => !o.trim || x.trim()).join("\n"),
  },
  "base64-decode": { type: "text", sample: "SGVsbG8sIHdvcmxkISDwn5GL", run: (s) => dec.decode(b64ToBytes(s)) },
  "url-decoder": { type: "text", sample: "https%3A%2F%2Fexample.com%2Fsearch%3Fq%3Dhello%20world%26lang%3Den", opts: [{ key: "plus", label: "Treat + as space", type: "bool", def: true }], run: (s, o) => decodeURIComponent(o.plus ? s.replace(/\+/g, " ") : s) },
  "html-entities": {
    type: "text",
    sample: `<a href="/x?a=1&b=2">Café © 2026 — “quotes”</a>`,
    opts: [{ key: "all", label: "Encode all non-ASCII too", type: "bool", def: false }],
    run: (s, o) => {
      const t = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;")
      return o.all ? t.replace(/[^\x00-\x7f]/gu, (c) => `&#${c.codePointAt(0)};`) : t
    },
  },
  "html-decode": {
    type: "text",
    sample: "&lt;p&gt;Caf&eacute; &amp; &#8220;friends&#8221; &copy; 2026&lt;/p&gt;",
    run: (s) => {
      const d = document.createElement("textarea")
      d.innerHTML = s
      return d.value
    },
  },
  "hex-encoder": { type: "text", sample: "Hello 👋", opts: [{ key: "sep", label: "Separator", type: "select", def: " ", choices: [[" ", "Space"], ["", "None"], [":", "Colon"], ["\\x", "\\x prefix"]] }, { key: "up", label: "Uppercase", type: "bool", def: false }], run: (s, o) => { const h = o.sep === "\\x" ? [...enc.encode(s)].map((b) => "\\x" + b.toString(16).padStart(2, "0")).join("") : toHex(enc.encode(s), o.sep); return o.up ? h.toUpperCase() : h } },
  "hex-decoder": { type: "text", sample: "48 65 6c 6c 6f 20 f0 9f 91 8b", run: (s) => { const h = s.replace(/0x|\\x|[\s:,-]/gi, ""); if (!/^[0-9a-f]*$/i.test(h) || h.length % 2) throw new Error("That isn't valid hex (needs pairs of 0-9 / a-f)"); return dec.decode(Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))) } },
  "binary-converter": { type: "text", sample: "Hi!", opts: [dir("Text → binary", "Binary → text")], run: (s, o) => (o.dir === "enc" ? [...enc.encode(s)].map((b) => b.toString(2).padStart(8, "0")).join(" ") : dec.decode(Uint8Array.from((s.replace(/[^01]/g, "").match(/.{8}/g) ?? []).map((b) => parseInt(b, 2))))) },
  "octal-converter": { type: "text", sample: "Hi!", opts: [dir("Text → octal", "Octal → text")], run: (s, o) => (o.dir === "enc" ? [...enc.encode(s)].map((b) => b.toString(8).padStart(3, "0")).join(" ") : dec.decode(Uint8Array.from(s.trim().split(/[\s,]+/).filter(Boolean).map((x) => parseInt(x, 8))))) },
  "ascii-converter": { type: "text", sample: "Hello", opts: [dir("Text → character codes", "Codes → text")], run: (s, o) => (o.dir === "enc" ? [...s].map((c) => c.codePointAt(0)).join(" ") : String.fromCodePoint(...s.trim().split(/[\s,]+/).filter(Boolean).map(Number))) },
  "unicode-converter": { type: "text", sample: "Héllo 👋", opts: [dir("Text → \\u escapes", "Escapes → text"), { key: "fmt", label: "Escape style", type: "select", def: "js", choices: [["js", "\\uXXXX (JS/JSON)"], ["es6", "\\u{X} (ES6)"], ["py", "\\UXXXXXXXX (Python)"], ["html", "&#xX; (HTML)"]] }], run: (s, o) => o.dir === "enc" ? (o.fmt === "js" ? [...s].map((c) => c.charCodeAt(0) < 128 && c.length === 1 ? c : c.split("").map((u) => "\\u" + u.charCodeAt(0).toString(16).padStart(4, "0")).join("")).join("") : [...s].map((c) => { const cp = c.codePointAt(0)!; if (cp < 128) return c; return o.fmt === "es6" ? `\\u{${cp.toString(16)}}` : o.fmt === "py" ? (cp > 0xffff ? `\\U${cp.toString(16).padStart(8, "0")}` : `\\u${cp.toString(16).padStart(4, "0")}`) : `&#x${cp.toString(16)};` }).join("")) : s.replace(/\\u\{([0-9a-f]+)\}|\\U([0-9a-f]{8})|\\u([0-9a-f]{4})|&#x([0-9a-f]+);|&#(\d+);/gi, (_, a, b, c, d, e) => String.fromCodePoint(e ? Number(e) : parseInt(a || b || c || d, 16))).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, (x) => x) },
  "code-point-converter": { type: "text", sample: "A é 👋", opts: [dir("Text → U+ code points", "Code points → text")], run: (s, o) => (o.dir === "enc" ? [...s].map((c) => "U+" + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")).join(" ") : String.fromCodePoint(...(s.match(/(?:U\+|0x)?[0-9a-f]+/gi) ?? []).map((x) => parseInt(x.replace(/^(U\+|0x)/i, ""), 16)))) },
  "base32-encoder": { type: "text", sample: "Hello, world!", opts: [dir("Encode", "Decode")], run: (s, o) => (o.dir === "enc" ? base32Encode(enc.encode(s)) : dec.decode(base32Decode(s))) },
  rot13: { type: "text", sample: "Why did the chicken cross the road?", opts: [{ key: "n", label: "Shift (ROT-n)", type: "number", def: 13, min: 1, max: 25 }], run: (s, o) => { const n = ((o.n % 26) + 26) % 26; return s.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + n) % 26) + b) }) } },
  "morse-code": { type: "text", sample: "SOS Hello world", run: (s) => /^[.\-\s/|]+$/.test(s.trim()) ? s.trim().split(/\s*[/|]\s*|\s{3,}/).map((w) => w.split(/\s+/).map((c) => UNMORSE[c] ?? "?").join("")).join(" ") : s.toUpperCase().split(/\s+/).map((w) => [...w].map((c) => MORSE[c] ?? "").filter(Boolean).join(" ")).join(" / "), note: "Type text to get Morse code, or paste dots and dashes (words split by /) to decode." },
  "url-parser": {
    type: "stats",
    mono: true,
    sample: "https://user:pass@shop.example.com:8080/products/shoes?color=red&size=42&utm_source=news#reviews",
    run: (s) => {
      const u = new URL(s.trim())
      return {
        stats: [
          { label: "Protocol", value: u.protocol },
          { label: "Host", value: u.hostname },
          { label: "Port", value: u.port || "(default)" },
          { label: "Path", value: u.pathname },
          { label: "Hash", value: u.hash || "–" },
          { label: "Origin", value: u.origin },
          { label: "Username", value: u.username || "–" },
          { label: "Password", value: u.password ? "••••" : "–" },
          { label: "Query params", value: [...u.searchParams].length },
        ],
        table: { head: ["Parameter", "Value"], rows: [...u.searchParams] },
      }
    },
  },
  "url-cleaner": {
    type: "text",
    sample: "https://shop.example.com/item/42?utm_source=newsletter&utm_medium=email&fbclid=IwAR123&gclid=abc&ref=home&color=red",
    opts: [{ key: "keep", label: "Keep these params (comma separated)", type: "text", def: "color,size,q,id,page" }],
    run: (s, o) => {
      const keep = new Set(String(o.keep).split(",").map((x) => x.trim()).filter(Boolean))
      const junk = /^(utm_|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_|igshid|yclid|_hs|ref$|ref_|si$|spm|_ga|oly_|vero_|trk|s_cid)/i
      return lines(s)
        .map((l) => {
          if (!l.trim()) return l
          try {
            const u = new URL(l.trim())
            ;[...u.searchParams.keys()].forEach((k) => !keep.has(k) && junk.test(k) && u.searchParams.delete(k))
            return u.toString().replace(/\?$/, "")
          } catch {
            return l
          }
        })
        .join("\n")
    },
  },
  "utm-cleaner": {
    type: "text",
    sample: "https://example.com/blog/post?utm_source=twitter&utm_medium=social&utm_campaign=launch&id=7",
    run: (s) =>
      lines(s)
        .map((l) => {
          try {
            const u = new URL(l.trim())
            ;[...u.searchParams.keys()].forEach((k) => k.toLowerCase().startsWith("utm_") && u.searchParams.delete(k))
            return u.toString().replace(/\?$/, "")
          } catch {
            return l
          }
        })
        .join("\n"),
  },
  "query-string-builder": {
    type: "text",
    sample: "q=hello world\nlang=en\npage=2\ntags=a,b",
    opts: [{ key: "base", label: "Base URL (optional)", type: "text", def: "https://example.com/search" }],
    run: (s, o) => {
      const p = new URLSearchParams()
      lines(s).forEach((l) => {
        const i = l.indexOf("=")
        if (l.trim()) p.append(i < 0 ? l.trim() : l.slice(0, i).trim(), i < 0 ? "" : l.slice(i + 1).trim())
      })
      const q = p.toString()
      return o.base ? `${o.base}${o.base.includes("?") ? "&" : "?"}${q}` : q
    },
  },
  "query-string-parser": {
    type: "stats",
    mono: true,
    sample: "https://example.com/?q=hello+world&tags=a&tags=b&page=2&empty=",
    run: (s) => {
      const q = s.includes("?") ? s.slice(s.indexOf("?") + 1).split("#")[0] : s.replace(/^#/, "")
      const p = new URLSearchParams(q)
      const obj: Record<string, string | string[]> = {}
      p.forEach((v, k) => (obj[k] = k in obj ? [...([] as string[]).concat(obj[k]), v] : v))
      return { stats: [{ label: "Parameters", value: [...p].length, big: true }], table: { head: ["Key", "Value"], rows: [...p] }, text: JSON.stringify(obj, null, 2), textLang: "json" }
    },
  },
  "utm-builder": {
    type: "gen",
    mono: true,
    opts: [
      { key: "url", label: "Website URL", type: "text", def: "https://example.com/landing" },
      { key: "source", label: "Source (utm_source)", type: "text", def: "newsletter" },
      { key: "medium", label: "Medium (utm_medium)", type: "text", def: "email" },
      { key: "campaign", label: "Campaign (utm_campaign)", type: "text", def: "spring_sale" },
      { key: "term", label: "Term (utm_term)", type: "text", def: "" },
      { key: "content", label: "Content (utm_content)", type: "text", def: "" },
    ],
    run: (o) => {
      const u = new URL(o.url)
      ;(["source", "medium", "campaign", "term", "content"] as const).forEach((k) => o[k] && u.searchParams.set(`utm_${k}`, o[k].trim()))
      return u.toString()
    },
  },
  "http-status": {
    type: "stats",
    sample: "",
    placeholder: "Search a code or word, e.g. 404 or redirect",
    run: (s) => {
      const q = s.trim().toLowerCase()
      const rows = STATUS.filter(([c, n, d]) => !q || `${c} ${n} ${d}`.toLowerCase().includes(q))
      return { table: { head: ["Code", "Name", "Meaning"], rows: rows.map(([c, n, d]) => [c, n, d]) } }
    },
  },
  "mime-lookup": {
    type: "stats",
    sample: "",
    placeholder: "Type an extension (pdf) or a MIME type (image/)",
    run: (s) => {
      const q = s.trim().toLowerCase().replace(/^\./, "")
      const rows = MIME.filter(([e, m]) => !q || e.includes(q) || m.includes(q))
      return { table: { head: ["Extension", "MIME type"], rows: rows.map(([e, m]) => [`.${e}`, m]) } }
    },
  },
  "http-headers-reference": {
    type: "stats",
    sample: "",
    placeholder: "Search headers, e.g. cache or cors",
    run: (s) => ({ table: { head: ["Header", "Used in", "What it does"], rows: HEADERS.filter((r) => r.join(" ").toLowerCase().includes(s.trim().toLowerCase())) } }),
  },
  "git-commands": {
    type: "stats",
    sample: "",
    placeholder: "Search, e.g. undo, branch, stash",
    run: (s) => ({ table: { head: ["Topic", "Command", "What it does"], rows: GIT.filter((r) => r.join(" ").toLowerCase().includes(s.trim().toLowerCase())) } }),
  },
  "ascii-table": {
    type: "stats",
    sample: "",
    placeholder: "Filter by character, code or name",
    run: (s) => {
      const names = ["NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL", "BS", "TAB", "LF", "VT", "FF", "CR", "SO", "SI", "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB", "CAN", "EM", "SUB", "ESC", "FS", "GS", "RS", "US"]
      const rows = Array.from({ length: 128 }, (_, i) => [i, "0x" + i.toString(16).toUpperCase().padStart(2, "0"), i.toString(8).padStart(3, "0"), i.toString(2).padStart(7, "0"), i < 32 ? names[i] : i === 32 ? "Space" : i === 127 ? "DEL" : String.fromCharCode(i)])
      const q = s.trim().toLowerCase()
      return { table: { head: ["Dec", "Hex", "Oct", "Binary", "Char"], rows: q ? rows.filter((r) => r.join(" ").toLowerCase().includes(q)) : rows } }
    },
  },
  "gitignore-generator": {
    type: "gen",
    mono: true,
    outName: ".gitignore",
    opts: Object.keys(GITIGNORE).map((k) => ({ key: k, label: { node: "Node.js", next: "Next.js / Vercel", python: "Python", java: "Java / Gradle", go: "Go", rust: "Rust", env: ".env secrets", macos: "macOS", windows: "Windows", ide: "VS Code / JetBrains", logs: "Logs", coverage: "Test coverage", terraform: "Terraform", android: "Android", ios: "iOS / Xcode" }[k]!, type: "bool" as const, def: ["node", "env", "macos", "ide", "logs"].includes(k) })),
    run: (o) => Object.entries(GITIGNORE).filter(([k]) => o[k]).map(([k, v]) => `# ${k}\n${v}`).join("\n\n") + "\n",
  },
  "conventional-commit": {
    type: "gen",
    mono: true,
    opts: [
      { key: "type", label: "Type", type: "select", def: "feat", choices: [["feat", "feat: new feature"], ["fix", "fix: bug fix"], ["docs", "docs"], ["style", "style"], ["refactor", "refactor"], ["perf", "perf"], ["test", "test"], ["build", "build"], ["ci", "ci"], ["chore", "chore"], ["revert", "revert"]] },
      { key: "scope", label: "Scope (optional)", type: "text", def: "auth" },
      { key: "desc", label: "Short description", type: "text", def: "add password reset by email" },
      { key: "body", label: "Body (optional)", type: "textarea", def: "" },
      { key: "breaking", label: "Breaking change", type: "bool", def: false },
      { key: "issue", label: "Closes issue # (optional)", type: "text", def: "" },
    ],
    run: (o) => {
      const head = `${o.type}${o.scope ? `(${o.scope.trim()})` : ""}${o.breaking ? "!" : ""}: ${o.desc.trim().replace(/\.$/, "").replace(/^./, (c: string) => c.toLowerCase())}`
      const parts = [head]
      if (o.body.trim()) parts.push(o.body.trim())
      const foot = [o.breaking && "BREAKING CHANGE: describe what changed and how to migrate.", o.issue && `Closes #${String(o.issue).replace("#", "")}`].filter(Boolean)
      if (foot.length) parts.push(foot.join("\n"))
      return parts.join("\n\n") + (head.length > 72 ? "\n\n# ⚠ Subject is over 72 characters" : "")
    },
  },
  "git-branch-name": {
    type: "text",
    mono: false,
    sample: "Fix login button not working on Safari\nAdd dark mode to settings page",
    opts: [
      { key: "type", label: "Prefix", type: "select", def: "feature", choices: ["feature", "fix", "bugfix", "hotfix", "chore", "docs", "refactor", "release", "none"] },
      { key: "ticket", label: "Ticket (optional)", type: "text", def: "" },
      { key: "max", label: "Max length", type: "number", def: 50 },
    ],
    run: (s, o) =>
      lines(s)
        .filter((l) => l.trim())
        .map((l) => {
          const slug = slugify(l).slice(0, Math.max(10, o.max || 50)).replace(/-+$/, "")
          return [o.type !== "none" && o.type, [o.ticket?.trim(), slug].filter(Boolean).join("-")].filter(Boolean).join("/")
        })
        .join("\n"),
  },
  "semver-parser": {
    type: "calc",
    fields: [
      { key: "a", label: "Version", type: "text", def: "2.4.1-beta.3+build.77" },
      { key: "b", label: "Compare with (optional)", type: "text", def: "2.4.1" },
      { key: "range", label: "Check against range (optional)", type: "text", def: "^2.3.0" },
    ],
    run: (v) => {
      const s = semver(v.a)
      const stats = [
        { label: "Major", value: s.major },
        { label: "Minor", value: s.minor },
        { label: "Patch", value: s.patch },
        { label: "Pre-release", value: s.pre || "–" },
        { label: "Build metadata", value: s.build || "–" },
        { label: "Stable?", value: s.major > 0 && !s.pre ? "Yes" : "No" },
      ]
      if (v.b?.trim()) {
        const c = cmpSemver(v.a, v.b)
        stats.unshift({ label: "Comparison", value: `${v.a} ${c > 0 ? ">" : c < 0 ? "<" : "="} ${v.b}`, big: true } as any)
      }
      if (v.range?.trim()) stats.push({ label: `Satisfies ${v.range}`, value: satisfies(v.a, v.range) ? "Yes" : "No" })
      return { stats }
    },
  },
  "semver-calculator": {
    type: "calc",
    fields: [
      { key: "v", label: "Current version", type: "text", def: "1.4.2" },
      { key: "pre", label: "Pre-release id", type: "text", def: "beta" },
    ],
    run: (v) => {
      const s = semver(v.v)
      const id = v.pre || "beta"
      const pre = s.pre ? s.pre.replace(/(\d+)$/, (n) => String(+n + 1)) : ""
      return {
        table: {
          head: ["Bump", "Next version", "When to use"],
          rows: [
            ["Patch", s.pre ? `${s.major}.${s.minor}.${s.patch}` : `${s.major}.${s.minor}.${s.patch + 1}`, "Backwards-compatible bug fixes"],
            ["Minor", `${s.major}.${s.minor + 1}.0`, "New features, nothing breaks"],
            ["Major", `${s.major + 1}.0.0`, "Breaking changes"],
            ["Pre-patch", `${s.major}.${s.minor}.${s.patch + 1}-${id}.0`, "Testing a fix"],
            ["Pre-minor", `${s.major}.${s.minor + 1}.0-${id}.0`, "Testing a feature release"],
            ["Pre-major", `${s.major + 1}.0.0-${id}.0`, "Testing a breaking release"],
            ...(s.pre ? [["Next pre-release", `${s.major}.${s.minor}.${s.patch}-${pre}`, "Another pre-release build"]] : []),
          ],
        },
      }
    },
  },
  "github-url-parser": { type: "stats", mono: true, sample: "https://github.com/vercel/next.js/blob/canary/packages/next/package.json", run: (s) => parseGithub(s) },
  "user-agent": { type: "stats", mono: true, sample: typeof navigator === "undefined" ? "" : navigator.userAgent, run: (s) => parseUA(s) },
  "sql-insert-generator": {
    type: "text",
    sample: "id,name,email,active\n1,Ada,ada@example.com,true\n2,O'Brien,ob@example.com,false",
    opts: [
      { key: "table", label: "Table name", type: "text", def: "users" },
      { key: "batch", label: "One statement with many rows", type: "bool", def: true },
    ],
    run: (s, o) => csvToInserts(s, o.table, o.batch),
    outName: "inserts.sql",
  },
  "sql-in-clause": {
    type: "text",
    sample: "101\n102\n103\nabc-9",
    opts: [
      { key: "col", label: "Column", type: "text", def: "id" },
      { key: "quote", label: "Quote values", type: "select", def: "auto", choices: [["auto", "Auto (numbers stay bare)"], ["always", "Always"], ["never", "Never"]] },
    ],
    run: (s, o) => {
      const vals = [...new Set(s.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean))]
      const q = (x: string) => (o.quote === "never" || (o.quote === "auto" && /^-?\d+(\.\d+)?$/.test(x)) ? x : `'${x.replace(/'/g, "''")}'`)
      return `${o.col ? `${o.col} ` : ""}IN (${vals.map(q).join(", ")})`
    },
  },
  "mock-json": {
    type: "gen",
    mono: true,
    outName: "mock.json",
    opts: [
      { key: "fields", label: "Fields (comma separated)", type: "text", def: "id, fullName, email, city, age, boolean", hint: `Available: ${FIELDS.join(", ")}` },
      { key: "n", label: "Rows", type: "number", def: 5, min: 1, max: 1000 },
    ],
    run: (o) => JSON.stringify(mockRows(String(o.fields).split(",").map((x) => x.trim()).filter(Boolean), Math.min(1000, Math.max(1, o.n || 1))), null, 2),
  },
  "html-formatter": { type: "text", sample: '<!doctype html><html><head><title>Page</title></head><body><div class="a"><p>Hello <b>world</b></p><ul><li>One</li><li>Two</li></ul><img src="x.png"></div></body></html>', run: (s) => prettyHtml(s), outName: "index.html" },
  "html-minifier": { type: "text", sample: "<div class=\"card\">\n  <!-- comment -->\n  <h1>  Hello  </h1>\n  <p>\n    World\n  </p>\n</div>", run: minifyHtml, outName: "index.min.html" },
  "css-formatter": { type: "text", sample: ".a{color:red;padding:0 4px}.b:hover,.c{margin:0;display:flex}@media (max-width:600px){.a{color:blue}}", run: (s) => prettyCss(s), outName: "styles.css" },
  "css-minifier": { type: "text", sample: "/* Card */\n.card {\n  color: #333;\n  padding: 16px 24px;\n}\n\n.card:hover { color: red; }", run: minifyCss, outName: "styles.min.css" },
  "yaml-formatter": {
    type: "text",
    sample: "name:   demo\nservices:\n    web: {image: nginx, ports: [80, 443]}\n    db:\n          image: postgres",
    opts: [{ key: "indent", label: "Indent", type: "select", def: "2", choices: ["2", "4"] }, { key: "sort", label: "Sort keys", type: "bool", def: false }],
    run: (s, o) => yaml.dump(yaml.load(s), { indent: Number(o.indent), sortKeys: o.sort, lineWidth: 120 }),
    outName: "formatted.yaml",
  },
  "xml-formatter": { type: "text", sample: '<?xml version="1.0"?><catalog><book id="1"><title>XML Basics</title><price>29.99</price></book><book id="2"><title>Advanced</title></book></catalog>', opts: [{ key: "i", label: "Indent", type: "select", def: "2", choices: ["2", "4", "tab"] }], run: (s, o) => prettyXml(s, o.i === "tab" ? "\t" : " ".repeat(Number(o.i))), outName: "formatted.xml" },
  "xml-validator": {
    type: "stats",
    mono: true,
    sample: "<note><to>Ada</to><from>Bob</from><body>Hi</body></note>",
    run: (s) => {
      const doc = new DOMParser().parseFromString(s, "application/xml")
      const err = doc.querySelector("parsererror")
      if (err) return { stats: [{ label: "Result", value: "✗ Invalid XML", big: true }], note: err.textContent?.trim().split("\n").slice(0, 2).join(" ") }
      return { stats: [{ label: "Result", value: "✓ Well-formed XML", big: true }, { label: "Root element", value: doc.documentElement.tagName }, { label: "Elements", value: doc.getElementsByTagName("*").length }] }
    },
  },
  "nanoid-generator": {
    type: "gen",
    mono: true,
    opts: [
      { key: "len", label: "Length", type: "number", def: 21, min: 2, max: 128 },
      { key: "n", label: "How many", type: "number", def: 10, min: 1, max: 1000 },
      { key: "abc", label: "Alphabet", type: "select", def: "url", choices: [["url", "URL-safe (A-Za-z0-9_-)"], ["alnum", "Alphanumeric"], ["lower", "Lowercase + digits"], ["hex", "Hex"], ["num", "Numbers"], ["nolook", "No look-alikes"]] },
    ],
    run: (o) => {
      const a = { url: "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict", alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", lower: "abcdefghijklmnopqrstuvwxyz0123456789", hex: "0123456789abcdef", num: "0123456789", nolook: "346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz" }[o.abc as "url"]
      return Array.from({ length: Math.min(1000, o.n || 1) }, () => randomFrom(a, Math.min(128, o.len || 21))).join("\n")
    },
  },
  "number-base-converter": {
    type: "calc",
    fields: [
      { key: "v", label: "Number", type: "text", def: "255" },
      { key: "from", label: "Base of that number", type: "select", def: "10", choices: [["2", "Binary (2)"], ["8", "Octal (8)"], ["10", "Decimal (10)"], ["16", "Hex (16)"], ["36", "Base 36"]] },
    ],
    run: (v) => {
      const base = Number(v.from)
      const s = String(v.v).trim().toLowerCase().replace(/^(0x|0b|0o)/, "").replace(/[_\s]/g, "")
      const digits = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, base)
      if (!s || [...s.replace(/^-/, "")].some((c) => !digits.includes(c))) throw new Error(`"${v.v}" isn't a valid base-${base} number`)
      let n = BigInt(0)
      for (const c of s.replace(/^-/, "")) n = n * BigInt(base) + BigInt(digits.indexOf(c))
      if (s.startsWith("-")) n = -n
      return {
        stats: [
          { label: "Decimal", value: n.toString(10), big: true },
          { label: "Binary", value: n.toString(2) },
          { label: "Octal", value: n.toString(8) },
          { label: "Hex", value: n.toString(16).toUpperCase() },
          { label: "Base 36", value: n.toString(36) },
          { label: "Bits needed", value: n === BigInt(0) ? 1 : n.toString(2).replace("-", "").length },
        ],
      }
    },
  },
  "jwt-generator": {
    type: "gen",
    mono: true,
    opts: [
      { key: "alg", label: "Algorithm", type: "select", def: "HS256", choices: ["HS256", "HS384", "HS512"] },
      { key: "payload", label: "Payload (JSON)", type: "textarea", def: '{\n  "sub": "1234567890",\n  "name": "Ada Lovelace",\n  "role": "admin"\n}' },
      { key: "secret", label: "Secret", type: "text", def: "change-me-to-a-long-random-secret" },
      { key: "exp", label: "Expires in (minutes, 0 = never)", type: "number", def: 60 },
      { key: "iat", label: "Add issued-at (iat)", type: "bool", def: true },
    ],
    run: async (o) => {
      const p = JSON.parse(o.payload)
      const now = Math.floor(Date.now() / 1000)
      if (o.iat) p.iat = now
      if (o.exp > 0) p.exp = now + o.exp * 60
      return signJwt({ alg: o.alg, typ: "JWT" }, p, o.secret)
    },
  },
}

export function randomFrom(alphabet: string, len: number) {
  const out: string[] = []
  const max = 256 - (256 % alphabet.length)
  while (out.length < len) {
    for (const b of crypto.getRandomValues(new Uint8Array(len * 2))) {
      if (b < max) out.push(alphabet[b % alphabet.length])
      if (out.length === len) break
    }
  }
  return out.join("")
}

const pow2 = (e: number) => { let r = BigInt(1); for (let i = 0; i < e; i++) r *= BigInt(2); return r }
const toBin = (n: number) => (n >>> 0).toString(2).padStart(32, "0").match(/.{8}/g)!.join(".")

function satisfies(v: string, range: string) {
  const r = range.trim()
  const m = r.match(/^(\^|~|>=|<=|>|<|=)?\s*v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(-[\w.]+)?$/i)
  if (!m) throw new Error(`Range "${range}" isn't supported (use ^1.2.3, ~1.2, >=1.0.0, 1.x)`)
  const s = semver(v)
  const [, op = "", M, mi, p] = m
  const base = `${M}.${mi && !/x|\*/i.test(mi) ? mi : 0}.${p && !/x|\*/i.test(p) ? p : 0}${m[5] ?? ""}`
  const c = cmpSemver(v, base)
  if (op === "^") return c >= 0 && (+M > 0 ? s.major === +M : +(mi ?? 0) > 0 ? s.major === 0 && s.minor === +mi : s.major === 0 && s.minor === 0 && s.patch === +(p ?? 0))
  if (op === "~") return c >= 0 && s.major === +M && (mi === undefined || /x|\*/i.test(mi) || s.minor === +mi)
  if (op === ">=") return c >= 0
  if (op === "<=") return c <= 0
  if (op === ">") return c > 0
  if (op === "<") return c < 0
  if (/x|\*/i.test(mi ?? "")) return s.major === +M
  if (/x|\*/i.test(p ?? "") || p === undefined) return s.major === +M && (mi === undefined || s.minor === +mi)
  return c === 0
}

export function parseCsv(text: string, delim = ","): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cur = ""
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"'
          i++
        } else q = false
      } else cur += c
    } else if (c === '"' && cur === "") q = true
    else if (c === delim) {
      row.push(cur)
      cur = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++
      row.push(cur)
      rows.push(row)
      row = []
      cur = ""
    } else cur += c
  }
  if (cur !== "" || row.length) {
    row.push(cur)
    rows.push(row)
  }
  return rows.filter((r) => r.length > 1 || r[0] !== "")
}

const sqlVal = (v: string) => (v === "" || /^null$/i.test(v) ? "NULL" : /^-?\d+(\.\d+)?$/.test(v) ? v : /^(true|false)$/i.test(v) ? v.toUpperCase() : `'${v.replace(/'/g, "''")}'`)
const sqlId = (s: string) => (/^[a-z_][a-z0-9_]*$/i.test(s) ? s : `"${s.replace(/"/g, '""')}"`)
export function csvToInserts(csv: string, table: string, batch: boolean) {
  const [head, ...rows] = parseCsv(csv)
  if (!head) return ""
  const cols = head.map(sqlId).join(", ")
  const vals = rows.map((r) => `(${head.map((_, i) => sqlVal(r[i] ?? "")).join(", ")})`)
  return batch ? `INSERT INTO ${sqlId(table)} (${cols}) VALUES\n  ${vals.join(",\n  ")};` : vals.map((v) => `INSERT INTO ${sqlId(table)} (${cols}) VALUES ${v};`).join("\n")
}

export default specs
