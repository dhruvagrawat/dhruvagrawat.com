/**
 * Original procedural tracks for the DJ decks. Everything is a 16th-note step sequence;
 * drums repeat every bar (16 steps), melodic parts every 4 bars (64 steps).
 * Notes are MIDI numbers. `null` is a rest.
 */

export type Stem = "kick" | "clap" | "hats" | "bass" | "lead" | "chords"
export const STEMS: Stem[] = ["kick", "clap", "hats", "bass", "lead", "chords"]

export type Note = { n: number; len: number } | null
export type Preset = {
  id: string
  name: string
  style: string
  /** the tempo it was written at (the decks are synced to the master BPM) */
  bpm: number
  color: string
  bassKind: "saw" | "sub" | "acid" | "reese"
  leadKind: "supersaw" | "pluck" | "arp"
  /** pump the bass and chords on every kick (sidechain) */
  pump: number
  kick: number[] // 16 steps, velocity 0..1
  clap: number[]
  hats: number[] // 0 none, 0.x closed, >1 open (value-1 = velocity)
  bass: Note[] // 64
  lead: Note[] // 64
  chords: (number[] | null)[] // 64, a chord starts where defined
  chordLen: number
}

const _ = null
const bar = (s: string) => s.split("").map((c) => (c === "x" ? 1 : c === "o" ? 0.6 : c === "." ? 0 : c === "O" ? 2 : c === "h" ? 1.6 : 0))

/** Build a 64-step melodic line from "note:len" tokens, one per 16th step ("-" = rest). */
function line(tokens: string): Note[] {
  const out: Note[] = []
  for (const t of tokens.trim().split(/\s+/)) {
    if (t === "-") out.push(_)
    else {
      const [n, len = "1"] = t.split(":")
      out.push({ n: +n, len: +len })
    }
  }
  while (out.length < 64) out.push(_)
  return out.slice(0, 64)
}

/** Root notes per bar played on the given steps of each bar. */
function rootsOn(roots: number[], steps: number[], len = 1): Note[] {
  const out: Note[] = Array(64).fill(_)
  roots.forEach((r, b) => steps.forEach((s) => (out[b * 16 + s] = { n: r, len })))
  return out
}

function chordsEvery(chords: number[][], steps: number[]): (number[] | null)[] {
  const out: (number[] | null)[] = Array(64).fill(_)
  chords.forEach((c, b) => steps.forEach((s) => (out[b * 16 + s] = c)))
  return out
}

export const PRESETS: Preset[] = [
  {
    id: "neon-rush",
    name: "Neon Rush",
    style: "Big-room house",
    bpm: 128,
    color: "#ff2bd6",
    bassKind: "saw",
    leadKind: "supersaw",
    pump: 0.75,
    kick: bar("x...x...x...x..."),
    clap: bar("....x.......x..."),
    hats: bar("..h...h...h...h."),
    // A minor: Am F C G
    bass: rootsOn([45, 41, 48, 43], [2, 6, 10, 14]),
    lead: line(`
      69:2 - 72 - 76:2 - 74 - 72:2 - 74 - 76:3 - - -
      69:2 - 72 - 77:2 - 76 - 74:2 - 72 - 69:3 - - -
      67:2 - 72 - 76:2 - 79 - 76:2 - 74 - 72:3 - - -
      67:2 - 71 - 74:2 - 79 - 78:2 - 76 - 74:4 - - -`),
    chords: chordsEvery([[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]], [0]),
    chordLen: 16,
  },
  {
    id: "midnight-drive",
    name: "Midnight Drive",
    style: "Synthwave house",
    bpm: 118,
    color: "#22d3ee",
    bassKind: "saw",
    leadKind: "arp",
    pump: 0.5,
    kick: bar("x...x...x...x..."),
    clap: bar("....x.......x..."),
    hats: bar("oooooooooooooooo").map((v, i) => (i % 2 ? v : v * 0.5)),
    // D minor: Dm Bb F C, running octave bass
    bass: (() => {
      const roots = [38, 34, 41, 36]
      const out: Note[] = []
      roots.forEach((r) => {
        for (let s = 0; s < 16; s++) out.push({ n: s % 2 ? r + 12 : r, len: 1 })
      })
      return out
    })(),
    lead: (() => {
      const chords = [[62, 65, 69, 74], [58, 62, 65, 70], [65, 69, 72, 77], [60, 64, 67, 72]]
      const order = [0, 1, 2, 3, 2, 1, 0, 2]
      const out: Note[] = []
      chords.forEach((c) => {
        for (let s = 0; s < 16; s++) out.push(s % 2 === 0 ? { n: c[order[(s / 2) % 8]], len: 1 } : _)
      })
      return out
    })(),
    chords: chordsEvery([[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], [0]),
    chordLen: 16,
  },
  {
    id: "afterglow",
    name: "Afterglow",
    style: "Future bass",
    bpm: 150,
    color: "#a78bfa",
    bassKind: "sub",
    leadKind: "pluck",
    pump: 0.9,
    kick: bar("x.........x....."),
    clap: bar("........x......."),
    hats: bar("x.x.x.x.xxx.x.xx").map((v) => v * 0.7),
    // F major: F Am Dm Bb (I iii vi IV)
    bass: rootsOn([41, 45, 38, 46], [0, 10], 6),
    lead: line(`
      77 - 76 - 72 - - 77 - 79 - 81:2 - - 79 -
      76 - 72 - 69 - - 72 - 76 - 77:2 - - 76 -
      74 - 72 - 69 - - 74 - 77 - 81:2 - - 79 -
      77 - 74 - 70 - - 74 - 77 - 82:3 - - - -`),
    chords: chordsEvery(
      [[65, 69, 72, 76], [64, 69, 72, 76], [62, 65, 69, 74], [58, 62, 65, 69]],
      [0, 3, 6, 10, 12]
    ),
    chordLen: 2,
  },
  {
    id: "acid-rain",
    name: "Acid Rain",
    style: "Acid techno",
    bpm: 132,
    color: "#a3e635",
    bassKind: "acid",
    leadKind: "pluck",
    pump: 0.35,
    kick: bar("x...x...x...x..."),
    clap: bar("............x..."),
    hats: bar("xxhxxxhxxxhxxxhx").map((v) => (v > 1 ? v : v * 0.55)),
    bass: line(`
      40 40 52 - 40 43 - 40 52 - 40 47 - 40 50 52
      40 40 52 - 40 43 - 40 52 - 40 47 - 45 43 40
      40 40 52 - 40 43 - 40 52 - 40 47 - 40 50 52
      43 43 55 - 43 47 - 43 55 - 50 48 - 47 45 43`),
    lead: line(`
      - - - - - - 76 - - - - - - - 74 -
      - - - - - - 76 - - - - - 79 - - -
      - - - - - - 76 - - - - - - - 74 -
      - - - - - - 79 - - - 78 - - - 76 -`),
    chords: Array(64).fill(null),
    chordLen: 2,
  },
  {
    id: "tidal",
    name: "Tidal",
    style: "Melodic techno",
    bpm: 124,
    color: "#f59e0b",
    bassKind: "reese",
    leadKind: "arp",
    pump: 0.6,
    kick: bar("x...x...x...x..."),
    clap: bar("....x.......x..."),
    hats: bar("..o...o...o..oo.").map((v, i) => (i === 14 ? 1.5 : v)),
    // C minor: Cm Ab Eb Bb
    bass: rootsOn([36, 32, 39, 34], [0, 3, 6, 8, 11, 14]),
    lead: (() => {
      const chords = [[60, 63, 67, 72, 75], [56, 60, 63, 68, 72], [63, 67, 70, 75, 79], [58, 62, 65, 70, 74]]
      const out: Note[] = []
      chords.forEach((c) => {
        for (let s = 0; s < 16; s++) out.push({ n: c[(s * 3) % 5], len: 1 })
      })
      return out
    })(),
    chords: chordsEvery([[48, 51, 55], [44, 48, 51], [51, 55, 58], [46, 50, 53]], [0]),
    chordLen: 16,
  },
]

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[0]
