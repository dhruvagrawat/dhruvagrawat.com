import { z } from "zod"

const url = z.union([z.literal(""), z.url({ protocol: /^https?$/ }), z.string().regex(/^\/[^\s]*$/, "Use a full URL or a path starting with /")])

/** Fields the admin can write to the `music` table. Unknown keys are dropped. */
export const trackSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z
    .string()
    .max(120)
    .transform((v) => v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""))
    .pipe(z.string().min(1, "Slug needs at least one letter or number")),
  image_url: url.optional(),
  audio_url: url.optional(),
  artist: z.string().trim().max(200).optional(),
  album: z.string().trim().max(200).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  duration: z.number().int().min(0).max(24 * 60 * 60).optional(),
})

export const trackUpdateSchema = trackSchema.partial()

export function issues(e: z.ZodError) {
  return e.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ")
}
