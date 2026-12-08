/* IPv4 / IPv6 helpers (pure functions). */

export function ip4ToInt(ip: string): number {
  const p = ip.trim().split(".")
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) throw new Error(`"${ip}" isn't a valid IPv4 address`)
  return ((+p[0] << 24) >>> 0) + (+p[1] << 16) + (+p[2] << 8) + +p[3]
}
export const intToIp4 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".")
export const maskOf = (prefix: number) => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0)

export function parseCidr(s: string) {
  const [ip, p = "32"] = s.trim().split("/")
  const prefix = Number(p)
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) throw new Error("Prefix must be between 0 and 32")
  const n = ip4ToInt(ip)
  const mask = maskOf(prefix)
  const network = (n & mask) >>> 0
  const broadcast = (network | (~mask >>> 0)) >>> 0
  return { ip: n, prefix, mask, network, broadcast, size: 2 ** (32 - prefix) }
}

export function ipClass(n: number) {
  const a = n >>> 24
  if (a === 10 || (a === 172 && ((n >>> 16) & 255) >= 16 && ((n >>> 16) & 255) <= 31) || (a === 192 && ((n >>> 16) & 255) === 168)) return "Private"
  if (a === 127) return "Loopback"
  if (a === 169 && ((n >>> 16) & 255) === 254) return "Link-local"
  if (a >= 224 && a <= 239) return "Multicast"
  if (a === 100 && ((n >>> 16) & 255) >= 64 && ((n >>> 16) & 255) <= 127) return "Carrier-grade NAT"
  return "Public"
}

/** Smallest list of CIDR blocks that exactly covers start..end */
export function rangeToCidrs(start: number, end: number) {
  if (end < start) throw new Error("End address is before the start address")
  const out: string[] = []
  let cur = start
  while (cur <= end) {
    let size = 32
    while (size > 0) {
      const mask = maskOf(size - 1)
      if ((cur & mask) >>> 0 !== cur) break
      if (cur + 2 ** (32 - (size - 1)) - 1 > end) break
      size--
    }
    out.push(`${intToIp4(cur)}/${size}`)
    cur += 2 ** (32 - size)
    if (out.length > 5000) break
  }
  return out
}

export function expand6(ip: string): string {
  let s = ip.trim().toLowerCase().split("%")[0]
  let tail: string[] = []
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/)
  if (v4) {
    const n = ip4ToInt(v4[1])
    tail = [(n >>> 16).toString(16), (n & 0xffff).toString(16)]
    s = s.slice(0, -v4[1].length).replace(/:$/, ":0") // placeholder handled below
    s = s.replace(/:0$/, "")
  }
  const halves = s.split("::")
  if (halves.length > 2) throw new Error("Only one :: is allowed")
  const head = halves[0] ? halves[0].split(":") : []
  const back = halves.length === 2 && halves[1] ? halves[1].split(":") : []
  const body = [...head, ...back, ...tail]
  if (body.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) throw new Error(`"${ip}" isn't a valid IPv6 address`)
  const missing = 8 - body.length
  if (halves.length === 1 && missing !== 0) throw new Error("An IPv6 address needs 8 groups (or ::)")
  if (missing < 0) throw new Error("Too many groups")
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...back, ...tail]
  return groups.map((g) => g.padStart(4, "0")).join(":")
}

export function compress6(full: string) {
  const g = full.split(":").map((x) => x.replace(/^0+(?=.)/, ""))
  let best = [-1, 0]
  for (let i = 0; i < 8; ) {
    if (g[i] !== "0") {
      i++
      continue
    }
    let j = i
    while (j < 8 && g[j] === "0") j++
    if (j - i > best[1] && j - i > 1) best = [i, j - i]
    i = j
  }
  if (best[0] < 0) return g.join(":")
  return (g.slice(0, best[0]).join(":") + "::" + g.slice(best[0] + best[1]).join(":")).replace(/^:{3}/, "::")
}

export const big6 = (full: string) => BigInt("0x" + full.replace(/:/g, ""))
export const fromBig6 = (n: bigint) =>
  n
    .toString(16)
    .padStart(32, "0")
    .match(/.{4}/g)!
    .join(":")
