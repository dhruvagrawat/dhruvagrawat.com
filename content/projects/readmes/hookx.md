<!-- Snapshot of dhruvagrawat/Virustotal-link-checker@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs hookx -->
# HookX: URL security scanner

Check a link before you click it. Paste any URL into a terminal-style scanner and HookX
runs it through [VirusTotal](https://www.virustotal.com), then shows the verdict line by line.

**[▶ Live: virus-checker.dhruvagrawat.com](https://virus-checker.dhruvagrawat.com)**

<img src="/projects/hookx/readme/demo-82bd36.mp4" alt="HookX scanning a URL" width="100%" />

## Features

- Terminal UI with a matrix-rain background and a live scan log
- URLs are submitted and checked through VirusTotal's scanning engines
- The API key stays on the server: the browser only talks to `/api/scan`

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · shadcn/ui · VirusTotal API

## Run locally

```bash
npm install
echo "VIRUSTOTAL_API_KEY=your-key" > .env.local   # free key from virustotal.com
npm run dev                                        # http://localhost:3000
```

| Path | What |
| --- | --- |
| `app/page.tsx` | The scanner page |
| `app/api/scan/route.ts` | Server route that calls VirusTotal |
| `components/scan-terminal.tsx` | Terminal UI and scan log |
| `components/matrix-rain.tsx` | Animated background |
