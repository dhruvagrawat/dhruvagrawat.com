/* Minimal EXIF reader for JPEG (APP1) and TIFF-based data. Browser-only, no deps. */
const TAGS: Record<number, string> = {
  0x010f: "Make", 0x0110: "Model", 0x0112: "Orientation", 0x011a: "XResolution", 0x011b: "YResolution", 0x0128: "ResolutionUnit", 0x0131: "Software", 0x0132: "DateTime", 0x013b: "Artist", 0x8298: "Copyright",
  0x829a: "ExposureTime", 0x829d: "FNumber", 0x8822: "ExposureProgram", 0x8827: "ISO", 0x9000: "ExifVersion", 0x9003: "DateTimeOriginal", 0x9004: "DateTimeDigitized", 0x9010: "OffsetTime",
  0x9201: "ShutterSpeedValue", 0x9202: "ApertureValue", 0x9204: "ExposureBias", 0x9205: "MaxAperture", 0x9207: "MeteringMode", 0x9209: "Flash", 0x920a: "FocalLength", 0xa002: "PixelXDimension", 0xa003: "PixelYDimension",
  0xa402: "ExposureMode", 0xa403: "WhiteBalance", 0xa405: "FocalLength35mm", 0xa406: "SceneCaptureType", 0xa430: "CameraOwner", 0xa431: "BodySerialNumber", 0xa433: "LensMake", 0xa434: "LensModel", 0xa435: "LensSerialNumber", 0x9286: "UserComment", 0x010e: "ImageDescription",
}
const GPS: Record<number, string> = { 0x0001: "GPSLatitudeRef", 0x0002: "GPSLatitude", 0x0003: "GPSLongitudeRef", 0x0004: "GPSLongitude", 0x0005: "GPSAltitudeRef", 0x0006: "GPSAltitude", 0x0007: "GPSTimeStamp", 0x000c: "GPSSpeedRef", 0x000d: "GPSSpeed", 0x0010: "GPSImgDirectionRef", 0x0011: "GPSImgDirection", 0x001d: "GPSDateStamp" }

export type Exif = Record<string, string | number | number[]>

function readTiff(v: DataView, start: number): Exif {
  const le = v.getUint16(start) === 0x4949
  const u16 = (o: number) => v.getUint16(start + o, le)
  const u32 = (o: number) => v.getUint32(start + o, le)
  const out: Exif = {}
  const sizes = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8]
  const ifd = (off: number, names: Record<number, string>, depth = 0) => {
    if (depth > 4 || off + 2 > v.byteLength - start) return
    const n = u16(off)
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12
      if (start + e + 12 > v.byteLength) return
      const tag = u16(e)
      const type = u16(e + 2)
      const count = u32(e + 4)
      const size = (sizes[type] ?? 1) * count
      const vo = size > 4 ? u32(e + 8) : e + 8
      if (tag === 0x8769) { ifd(u32(e + 8), TAGS, depth + 1); continue }
      if (tag === 0x8825) { ifd(u32(e + 8), GPS, depth + 1); continue }
      const name = names[tag]
      if (!name || start + vo + size > v.byteLength) continue
      try {
        let val: any
        if (type === 2) val = new TextDecoder().decode(new Uint8Array(v.buffer, v.byteOffset + start + vo, Math.max(0, count - 1))).replace(/\0+$/, "").trim()
        else if (type === 5 || type === 10) {
          const arr = Array.from({ length: count }, (_, k) => {
            const a = type === 5 ? u32(vo + k * 8) : v.getInt32(start + vo + k * 8, le)
            const b = type === 5 ? u32(vo + k * 8 + 4) : v.getInt32(start + vo + k * 8 + 4, le)
            return b ? a / b : 0
          })
          val = count === 1 ? arr[0] : arr
        } else if (type === 3) val = count === 1 ? u16(vo) : Array.from({ length: Math.min(count, 16) }, (_, k) => u16(vo + k * 2))
        else if (type === 4) val = count === 1 ? u32(vo) : Array.from({ length: Math.min(count, 16) }, (_, k) => u32(vo + k * 4))
        else if (type === 7) val = count <= 8 ? new TextDecoder().decode(new Uint8Array(v.buffer, v.byteOffset + start + vo, count)).replace(/[^\x20-\x7e]/g, "") : `${count} bytes`
        else val = v.getUint8(start + vo)
        if (val !== "" && val !== undefined) out[name] = val
      } catch {}
    }
  }
  ifd(u32(4), TAGS)
  return out
}

export function readExif(buf: ArrayBuffer): Exif | null {
  const v = new DataView(buf)
  if (v.byteLength > 8 && (v.getUint16(0) === 0x4949 || v.getUint16(0) === 0x4d4d)) return readTiff(v, 0)
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null
  let o = 2
  while (o + 4 < v.byteLength) {
    const m = v.getUint16(o)
    if ((m & 0xff00) !== 0xff00) break
    const len = v.getUint16(o + 2)
    if (m === 0xffe1 && v.getUint32(o + 4) === 0x45786966) return readTiff(v, o + 10)
    if (m === 0xffda) break
    o += 2 + len
  }
  return null
}

export function gpsOf(e: Exif): [number, number] | null {
  const dms = (x: any) => (Array.isArray(x) ? x[0] + (x[1] ?? 0) / 60 + (x[2] ?? 0) / 3600 : null)
  const lat = dms(e.GPSLatitude)
  const lon = dms(e.GPSLongitude)
  if (lat === null || lon === null || (lat === 0 && lon === 0)) return null
  return [e.GPSLatitudeRef === "S" ? -lat : lat, e.GPSLongitudeRef === "W" ? -lon : lon]
}

export function prettyExif(e: Exif): [string, string][] {
  const f = (k: string, val: any): string => {
    if (k === "ExposureTime" && typeof val === "number") return val < 1 ? `1/${Math.round(1 / val)} s` : `${val} s`
    if (k === "FNumber" && typeof val === "number") return `f/${val.toFixed(1)}`
    if (k === "FocalLength" && typeof val === "number") return `${val.toFixed(1)} mm`
    if (k === "Flash" && typeof val === "number") return val & 1 ? "Fired" : "Did not fire"
    if (k === "Orientation") return ["", "Normal", "Mirrored", "Rotated 180°", "Mirrored vertical", "Mirrored + 90° left", "Rotated 90° right", "Mirrored + 90° right", "Rotated 90° left"][val as number] ?? String(val)
    if (Array.isArray(val)) return val.map((x) => (Number.isInteger(x) ? x : x.toFixed(4))).join(", ")
    return typeof val === "number" && !Number.isInteger(val) ? val.toFixed(4) : String(val)
  }
  return Object.entries(e).map(([k, v]) => [k.replace(/([a-z])([A-Z])/g, "$1 $2"), f(k, v)])
}

/** Strip APP1 (EXIF/XMP), APP13 (IPTC) and comment segments from a JPEG without re-encoding. */
export function stripJpeg(buf: ArrayBuffer): Uint8Array | null {
  const b = new Uint8Array(buf)
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  const out: Uint8Array[] = [b.subarray(0, 2)]
  let o = 2
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) return null
    const m = b[o + 1]
    if (m === 0xda) {
      out.push(b.subarray(o))
      break
    }
    const len = (b[o + 2] << 8) | b[o + 3]
    const keep = !(m === 0xe1 || m === 0xed || m === 0xfe || (m >= 0xe2 && m <= 0xef && m !== 0xee && m !== 0xe2))
    if (keep) out.push(b.subarray(o, o + 2 + len))
    o += 2 + len
  }
  const total = out.reduce((a, x) => a + x.length, 0)
  const r = new Uint8Array(total)
  let p = 0
  for (const x of out) r.set(x, p), (p += x.length)
  return r
}
