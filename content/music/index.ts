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
export const allMusic: MusicMeta[] = []

export function getMusicBySlug(slug: string): MusicMeta | undefined {
  return allMusic.find((m) => m.slug === slug)
}
