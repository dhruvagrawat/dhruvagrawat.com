<!-- Snapshot of dhruvagrawat/dino@claude/dino-game-google-play-1rdbzj:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs voltbot -->
# 🤖 Voltbot — monorepo

An original, offline neon-arcade endless runner starring pixel robots, plus its marketing website.

**[▶ Live: dino.dhruvagrawat.com](https://dino.dhruvagrawat.com)**

<img src="/projects/voltbot/readme/demo-82bd36.mp4" alt="Voltbot website" width="100%" />

```
voltbot/
├── mobile/     # Expo + React Native + TypeScript game (the app)
└── website/    # Next.js landing page + privacy policy + terms
```

## mobile/ — the game
Polished, fully offline endless runner. Unlockable bots, skins and worlds, power-ups
and close-call combos; all
progress stored locally on the device. See [mobile/README.md](https://github.com/dhruvagrawat/dino/blob/claude/dino-game-google-play-1rdbzj/mobile/README.md).

```bash
cd mobile
npm install
npx expo start          # press 'a' for Android, or scan with Expo Go
```

Publish to Google Play with EAS:
```bash
cd mobile
eas build -p android --profile production
```

## website/ — the landing page
One-page site promoting the app, with **Privacy Policy** (`/privacy`) and
**Terms & Conditions** (`/terms`) — required for the Play Store listing.
Deploys to **dino.dhruvagrawat.com**.

```bash
cd website
npm install
npm run dev             # http://localhost:3000
npm run build           # production build (static)
```

Edit site-wide details (links, contact, Play Store URL) in
[website/src/lib/site.ts](https://github.com/dhruvagrawat/dino/blob/claude/dino-game-google-play-1rdbzj/website/src/lib/site.ts), and the legal copy in
[website/src/lib/legal.ts](https://github.com/dhruvagrawat/dino/blob/claude/dino-game-google-play-1rdbzj/website/src/lib/legal.ts).

---
Made with ♥ by **Quadcydle** · Delhi, India
