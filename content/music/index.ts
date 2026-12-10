import type { MusicMeta } from "@/content/types"

// ── Add each release here ─────────────────────────────────────────────────
// Put audio in public/music/<slug>.mp3 and cover art in public/music/<slug>.webp:
// {
//   slug: "my-track",
//   title: "My Track",
//   artist: "Dhruv Agrawat",
//   tags: ["EDM", "Big Room"],
//   duration: 214,
//   coverImage: "/music/my-track.webp",
//   audioUrl: "/music/my-track.mp3",
//   date: "2026-12-10",
// },
export const allMusic: MusicMeta[] = [
  {
    slug: "still-here-4am",
    title: "Still Here (4am)",
    artist: "Dhruv Agrawat",
    album: "After Hours",
    tags: ["House", "Melodic", "Vocal chops"],
    duration: 182,
    bpm: 128,
    musicalKey: "F♯ minor",
    blurb: "Four-to-the-floor house for the end of the night: rolling piano, chopped vocal hook, one more drop.",
    coverImage: "/music/still-here-4am.webp",
    audioUrl: "/music/still-here-4am.mp3",
    date: "2026-12-10",
  },
  {
    slug: "kitchen-light",
    title: "Kitchen Light",
    artist: "Dhruv Agrawat",
    album: "After Hours",
    tags: ["UK Garage", "2-step", "Vocal chops"],
    duration: 162,
    bpm: 132,
    musicalKey: "F minor",
    blurb: "Shuffled 2-step drums, warm electric piano and a pitched vocal line, with room tone and vinyl crackle underneath.",
    coverImage: "/music/kitchen-light.webp",
    audioUrl: "/music/kitchen-light.mp3",
    date: "2026-12-10",
  },
  {
    slug: "leave-the-light-on",
    title: "Leave the Light On",
    artist: "Dhruv Agrawat",
    album: "After Hours",
    tags: ["Breaks", "Halftime", "Vocal chops"],
    duration: 153,
    bpm: 140,
    musicalKey: "D minor",
    blurb: "Halftime breaks with a stuttering vocal, a wide supersaw drop and a misty piano breakdown.",
    coverImage: "/music/leave-the-light-on.webp",
    audioUrl: "/music/leave-the-light-on.mp3",
    date: "2026-12-10",
  },
]

export function getMusicBySlug(slug: string): MusicMeta | undefined {
  return allMusic.find((m) => m.slug === slug)
}
