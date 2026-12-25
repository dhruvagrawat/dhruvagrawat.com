"use client"

import { Card, CardContent } from "@/components/ui/card"
import { MusicAdmin } from "./music-admin"

/**
 * Admin home. Projects, photos, blog posts, articles and recipes are files in `content/`
 * (edit them in the repo and push); only the music library is stored in the database.
 */
export function EnhancedAdminDashboard() {
  return (
    <div className="w-full">
      <div className="mb-8">
        <h1 className="mb-2 text-4xl font-bold">Music library</h1>
        <p className="text-zinc-400">
          Add, edit and remove tracks. Projects, photos, writing and recipes live in the repo&apos;s <code>content/</code> folder.
        </p>
      </div>
      <Card className="border-zinc-800 bg-zinc-900">
        <CardContent className="pt-6">
          <MusicAdmin />
        </CardContent>
      </Card>
    </div>
  )
}
