import { defineBlog } from "@/content/define"

export default defineBlog({
  slug: "kairos-hft-order-book-terminal-zero-backend",
  title: "Kairos: An HFT Order-Book Terminal With No Backend",
  description:
    "Building a market-microstructure terminal that runs in one browser tab: live L2 book reconstruction from Binance, a liquidity heatmap, latency telemetry, spoof detection and a paper-trading market maker, in ~30 KB.",
  date: "2026-12-08",
  category: "Build log",
  tags: ["Kairos", "TypeScript", "WebSockets", "Trading", "Performance", "Projects"],
  coverImage: "/projects/kairos/cover.webp",
  body: `The ancient Greeks had two words for time. *Chronos* is the clock ticking; *kairos* is the opportune moment. Most trading dashboards show you chronos: a candle chart and a price. High-frequency trading happens a layer below that, in the **limit order book**, in queue positions and in milliseconds of latency. [Kairos](https://kairos.dhruvagrawat.com) opens that layer up for anyone with a browser.

![Kairos streaming the live BTC/USDT order book](/projects/kairos/cover.webp)

There's no server, no API key and no sign-up. It connects straight to Binance's public market-data streams, rebuilds the full depth of book locally, and runs the toolkit a market-making desk would use, live, on real flow, for any Binance spot pair.

## Rebuilding the book correctly

The hard part isn't drawing the book, it's never showing a *wrong* one. Kairos subscribes to the \`depth@100ms\` diff stream, buffers it, and fetches a 5,000-level REST snapshot. Then it replays the buffered diffs under Binance's sequencing rules: the first diff must straddle the snapshot's \`lastUpdateId\`, and every later diff must start exactly where the previous one ended. Any gap flips the feed to \`RESYNCING\` and starts over. A status chip and a resync counter make this visible instead of hiding it.

About 10,000 live price levels sit in sorted arrays with O(log n) updates. If a socket won't open on \`binance.com\` it falls back to the market-data-only mirror, and if REST is unreachable altogether a simulator takes over, so the demo always works.

## Everything off the main thread

The socket, parser, order book, estimators and strategy all live in a **Web Worker**. Every 50 ms the worker builds one frame (best bid and offer, metrics, ladder, trades, heatmap columns, strategy state) and posts it to the UI. The heatmap columns cross threads as transferable \`ArrayBuffer\`s, so nothing is copied. The main thread only paints, at 60 fps.

## A heatmap that never re-renders

The Bookmap-style heatmap shows every resting order near the mid price over time. Each depth column is rasterised exactly **once** into a one-pixel strip of a large offscreen canvas, used as a ring buffer in x with absolute price buckets in y. Drawing a frame is then one or two \`drawImage\` blits with nearest-neighbour scaling, plus vector overlays for trades. Panning and zooming never re-rasterise anything. Walls of liquidity, spoofs being pulled and icebergs refilling become things you can simply *see*.

## Measuring latency honestly

"Latency" from an exchange is easy to get wrong because your clock and theirs disagree. Kairos probes Binance's \`/time\` endpoint five times and keeps the probe with the smallest round trip, then estimates the offset the way NTP does (Cristian's algorithm). The residual error is bounded by half that round trip. From there it reports one-way exchange-to-engine latency as p50, p90, p99 and max, with jitter, a histogram, messages per second and how long each UI frame costs.

## Spotting spoofing

An observations feed marks market events on the heatmap: walls appearing, whale prints, multi-level sweeps, toxic flow and spread blow-outs. The one I find most interesting is **pulled vs absorbed**. While a large wall is tracked, every trade into its price bucket is tallied. When the wall shrinks, if at least half of what disappeared actually traded, it was absorbed. Otherwise it was pulled: liquidity cancelled before anyone could hit it, which is the footprint of spoofing.

## A market maker that pays for latency

The paper-trading strategy quotes with the Avellaneda–Stoikov model against the real tape, with the parts that make market making hard: a configurable order latency during which the old quote stays exposed, joining the *back* of the queue, maker fees and inventory limits. It measures markouts one and five seconds after each fill. Set latency to 0 ms, then 500 ms, and watch the markouts turn red: that's the economic case for co-location in one slider.

I walk through the maths (microprice, order-flow imbalance, VPIN, Kyle's λ and Avellaneda–Stoikov) in [Reading the Order Book](/articles/reading-the-order-book-microstructure-explained).

## Small on purpose

Kairos has **zero runtime dependencies**. The charts, colour maps, statistics and WebSocket client are hand-written, and the production bundle is about 30 KB gzipped. It's a static site: \`npm run build\`, upload \`dist/\`, done.

[Open the live terminal](https://kairos.dhruvagrawat.com) · [Source on GitHub](https://github.com/dhruvagrawat/kairos)
`,
})
