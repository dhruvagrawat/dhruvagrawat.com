import { allMusic } from "@/content/music"
import { MusicPageClient } from "@/components/music/music-page-client"

export const metadata = {
  title: "Music",
  description: "After Hours: a two-deck DJ mixer that runs in your browser, with a crowd that dances to your mix, plus the EDM I produce.",
  alternates: { canonical: "/music" },
}

export default function MusicPage() {
  return <MusicPageClient tracks={allMusic} />
}
