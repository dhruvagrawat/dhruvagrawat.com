<!-- Snapshot of dhruvagrawat/Chrom-wallpaper-extention@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs wallpaper-sync -->
# Wallpaper Sync: Chrome extension

Upload your own wallpapers once and use the same one in every Chrome you sign in to.

## Features

- Sign up or sign in from the extension popup
- Upload wallpapers; they're stored in your account, not on one machine
- Pick the active wallpaper and it syncs across your browsers
- Delete wallpapers you no longer want

## Stack

Chrome Manifest V3 (service worker, content script, popup) · JavaScript · Supabase (Auth, Postgres, Storage)

## Install (developer mode)

1. Create a Supabase project with a `wallpapers` storage bucket and a `user_wallpapers` table
2. Put your project URL and anon key in `supabase-client.js`
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose this folder

| File | What |
| --- | --- |
| `manifest.json` | Extension manifest (MV3) |
| `background.js` | Service worker: auth and wallpaper actions |
| `popup.html` / `popup.js` | The popup UI |
| `content.js` | Applies the active wallpaper |
| `supabase-client.js` | Supabase calls for auth, storage and the table |
