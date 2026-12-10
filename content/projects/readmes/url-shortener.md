<!-- Snapshot of dhruvagrawat/url-shortener@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs url-shortener -->
# URL Shortener

Turn long links into short ones you can share, and manage them from your own account.

## Features

- Sign in with [Clerk](https://clerk.com); every short link belongs to its owner
- Short slugs generated with `nanoid`, unique in the database
- Edit where a link points (only its owner can)
- `/li/<slug>` redirects to the original URL, with a friendly 404 for unknown slugs

## Stack

Next.js (App Router) · TypeScript · Clerk · Prisma · PostgreSQL · React Hook Form

## Run locally

```bash
npm install
# .env.local
#   DATABASE_URL=postgresql://...
#   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=...
#   CLERK_SECRET_KEY=...
npx prisma migrate dev
npm run dev            # http://localhost:3000
```

| Path | What |
| --- | --- |
| `prisma/schema.prisma` | The `Url` model: owner, original URL, slug |
| `app/api/shorten` | Create a short link |
| `app/api/update` | Change a link's destination |
| `app/api/li/[slug]` | Redirect |
