<!-- Snapshot of dhruvagrawat/kairos@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs kairos -->
<div align="center">

# Κ KAIROS

### *καιρός* — the decisive moment

**A browser-native, zero-backend market-microstructure terminal.**
Live L2 order-book reconstruction · Bookmap-style liquidity heatmap · spoof & sweep detection · custom triggers · feed-latency telemetry · alpha research · a paper-trading Avellaneda–Stoikov market maker, all running in a single tab, on **any Binance spot pair**.

[**▶ Live demo**](https://kairos.dhruvagrawat.com) · [How it works](#architecture) · [Models](#the-models) · [Run locally](#run-locally)

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Zero backend](https://img.shields.io/badge/backend-none-f2b84b)
![Runtime deps](https://img.shields.io/badge/runtime%20deps-0-1fd49a)
![Bundle](https://img.shields.io/badge/gzip-~30%20KB-9b8cff)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

<img src="/projects/kairos/readme/screenshot-live-btc-f3db0c.jpg" alt="KAIROS streaming live BTC/USDT" width="100%" />


<img src="/projects/kairos/readme/demo-82bd36.mp4" alt="KAIROS streaming a live BTC order book" width="100%" />

</div>

---

> The ancient Greeks had two words for time. *Chronos* is the clock ticking. *Kairos* is the opportune moment, the instant when acting is right. High-frequency trading is the business of noticing *kairos* before anyone else. This project makes that visible.

## Why this exists

Most "trading dashboards" show a candle chart and a price. That's *chronos*. HFT happens one layer down: in the **limit order book**, in **queue positions**, in **milliseconds of latency** and in the **imbalance** between buyers and sellers right before the price moves.

KAIROS opens that layer up for anyone with a browser. There's no server, no API key and no sign-up. It connects straight to Binance's public market-data streams, rebuilds the full depth-of-book locally with exchange-grade sequence checking, and runs the quantitative toolkit a market-making desk would use, live, on real flow.

## Features

| | |
|---|---|
| 🕵️ **Observations feed** | Auto-detected market events, with every one marked on the heatmap: liquidity **walls** appearing, walls **pulled** (cancelled before trading, the spoofing signature) vs **absorbed** (actually traded through), **whale** prints, multi-level **sweeps**, session **breakouts**, **toxic flow** (VPIN), **spread blow-outs**, **latency spikes** and **book resyncs**. Filter by category or export to CSV. |
| ⚡ **Triggers** | Your own alert rules on 14 live metrics (price, single-print size, 5 s notional, spread, OBI, OFI, trade imbalance, microprice skew, VPIN, σ, trade rate, feed p99, MM P&L / inventory): *is above / below / crosses above / crosses below*, with sound, desktop notifications, one-shot mode and instrument-scaled presets. Saved in `localStorage`. |
| 🔎 **Any pair** | Type any Binance spot symbol (PEPEUSDT, ETHBTC…), with autocomplete ranked by 24 h volume. Tick size, price grouping and formatting adapt automatically, from BTC's $0.01 to PEPE's 0.00000001. |
| 🔥 **Liquidity heatmap** | Every resting order in ±$1000 of mid (BTC), rasterised at 10 Hz into a GPU-blitted ring buffer. Walls of liquidity, spoofs being pulled, icebergs refilling: you *see* them. Trades overlay as aggressor-coloured bubbles sized by notional. |
| 📚 **L2 book reconstruction** | `depth@100ms` diff stream + 5 000-level REST snapshot, replayed under Binance's `U ≤ lastUpdateId+1 ≤ u` / `U = u′+1` rules. Gap → automatic resync. ~10 000 live price levels held in sorted arrays with O(log n) updates. |
| ⏱️ **Latency telemetry** | One-way *exchange event → engine thread* latency, corrected for clock skew with a min-RTT NTP-style probe (Cristian's algorithm). p50/p90/p99/max, jitter, histogram, msg/s, bandwidth, UI frame cost. |
| 🧮 **Microstructure analytics** | Microprice, spread, depth imbalance (OBI), Cont–Kukanov–Stoikov order-flow imbalance (OFI), trade imbalance, realised σ, Kyle's λ, VPIN, VWAP, trade rate. |
| 🧪 **Alpha Lab** | Live signal research: does depth imbalance *now* predict the mid-price move over the *next 5 s*? Rolling scatter, OLS fit, information coefficient (IC) and hit rate, computed out-of-sample as the future arrives. |
| 🤖 **Market maker (paper)** | Avellaneda–Stoikov optimal quoting against the **real tape**: post-only quotes, configurable order latency, FIFO queue position, maker fees, inventory limits, P&L, drawdown, Sharpe, and **1 s / 5 s markouts** to measure adverse selection. |
| ⚗️ **Hawkes simulator** | When the live feed is unreachable (or you pick **SIM**), a synthetic exchange takes over: a latent fair value, Poisson limit flow and a self-exciting **Hawkes** market-order process tilted toward fair value, so the Alpha Lab has a real signal to find. |
| 🧵 **Off-main-thread engine** | Socket, parser, book, estimators and strategy all live in a **Web Worker**. The UI thread only paints, at 60 fps. Heatmap columns cross threads as transferable `ArrayBuffer`s (zero-copy). |

Instruments: one-click **BTC · ETH · SOL · BNB · XRP · DOGE** + **SIM**, or **any Binance spot pair** via the search box (`/`).

<img src="/projects/kairos/readme/screenshot-observations-1ae518.jpg" alt="Observations feed and triggers" width="100%" />

## Architecture

```
                       ┌──────────────────────── Web Worker (engine) ────────────────────────┐
 Binance public WS     │                                                                     │
 ─────────────────────►│  BinanceFeed ──► DepthSync ──► OrderBook (sorted arrays, 10k lvls)   │
  depth@100ms          │      │  ▲              gap? → resync                │                │
  aggTrade             │      │  └── REST /depth?limit=5000 snapshot         ▼                │
  bookTicker           │      │                                    heat column (400 buckets) │
                       │      ├──► MicroMetrics  (OFI, OBI, λ, VPIN, σ, IC…)                 │
 Binance REST          │      ├──► LatencyTracker (E vs local clock + offset)                │
 ─────────────────────►│      └──► MarketMaker   (A-S quotes, queue, latency, markouts)      │
  /time  (clock sync)  │                                                                     │
  /exchangeInfo        │   every 50 ms ──► Frame { bbo, metrics, ladder, trades,             │
                       │                           heat columns (transferable), mm, lat }    │
                       └──────────────────────────────────┬──────────────────────────────────┘
                                                          │ postMessage
                       ┌──────────────── Main thread (UI) ▼──────────────────────────────────┐
                       │  Store ──► Heatmap  (offscreen ring canvas → drawImage, overlays)   │
                       │        ──► Ladder · Tape · Tiles · Latency · Alpha Lab · MM panel   │
                       │  requestAnimationFrame @ 60 fps · time-interpolated smooth scroll   │
                       └─────────────────────────────────────────────────────────────────────┘
```

**Design choices worth calling out**

- **Correctness first.** The book never shows unsynced data. Diffs are buffered until a snapshot lands, stale events are dropped, and any sequence break flips the feed to `RESYNCING`. The status chip and the `resyncs` counter make this visible.
- **Fail-over.** `binance.com` → `binance.vision` (the market-data-only mirror) if a socket won't open; the **simulator** if REST is unreachable altogether. The demo always works.
- **Heatmap rendering.** Each depth column is rasterised exactly once into a 1-px strip of a 2400×1600 offscreen canvas (ring buffer in *x*, absolute price buckets in *y*). A frame is one or two `drawImage` blits with nearest-neighbour scaling plus vector overlays. Panning and zooming never re-rasterise.
- **Zero runtime dependencies.** Charts, colour maps, statistics and the WebSocket client are all hand-written. The production bundle is ~30 KB gzipped.

## The models

<details open>
<summary><b>Microprice</b></summary>

A size-weighted mid that leans toward the side more likely to be depleted:

$$P_{micro} = \frac{P_{ask}\,Q_{bid} + P_{bid}\,Q_{ask}}{Q_{bid}+Q_{ask}}$$
</details>

<details>
<summary><b>Order-flow imbalance (Cont, Kukanov & Stoikov, 2014)</b></summary>

For each top-of-book update *n*:

$$e_n = \mathbb{1}_{b_n \ge b_{n-1}} q^b_n - \mathbb{1}_{b_n \le b_{n-1}} q^b_{n-1} - \mathbb{1}_{a_n \le a_{n-1}} q^a_n + \mathbb{1}_{a_n \ge a_{n-1}} q^a_{n-1}$$

KAIROS sums $e_n$ over a 5 s window and normalises by mean touch depth. OFI is empirically close to linear in short-horizon price changes.
</details>

<details>
<summary><b>Depth imbalance (OBI)</b></summary>

$$\text{OBI} = \frac{D_{bid} - D_{ask}}{D_{bid} + D_{ask}}$$ with $D$ the resting size within ±10 bps of mid.
</details>

<details>
<summary><b>Kyle's λ (price impact)</b></summary>

OLS slope of 1-second mid returns (bps) on 1-second signed aggressor notional ($M). It tells you how far price moves per million dollars of net market-order flow.
</details>

<details>
<summary><b>VPIN (Easley, López de Prado & O'Hara)</b></summary>

Trades are grouped into equal-notional buckets (auto-calibrated to ≈ 2 s of flow). Then

$$\text{VPIN} = \frac{1}{n}\sum_{\tau=1}^{n} \frac{|V^{buy}_\tau - V^{sell}_\tau|}{V}$$

over the last 50 buckets. Values above ~0.5 are flagged as *toxic flow*.
</details>

<details>
<summary><b>Avellaneda–Stoikov market making (2008)</b></summary>

Expressed in basis points, so one parameter set works on any instrument:

$$r = s - q\,\gamma\,\sigma^2\,\tau \qquad \delta = \tfrac{1}{2}\gamma\sigma^2\tau + \tfrac{1}{\gamma}\ln\!\left(1+\tfrac{\gamma}{\kappa}\right)$$

- *s*: mid; *q*: inventory in lots; *σ*: realised vol in bps/√s; *τ*: horizon (s)
- *γ*: risk aversion; *κ*: order-arrival decay per bp
- quotes at $r \pm \delta$, rounded to tick, **post-only**

**Execution realism:**
- **Latency.** A cancel/replace takes effect only after `order latency` ms, and the old quote stays exposed meanwhile.
- **Queue.** We join the *back* of the visible queue at our price and only fill once that much size has traded through. Trades through our price fill immediately.
- **Markouts.** The mid move 1 s and 5 s after each fill, signed in our favour. Negative markouts mean you're being picked off. Crank latency to 500 ms and watch them turn red.
</details>

<details>
<summary><b>Wall, spoof &amp; sweep detection</b></summary>

- **Wall.** A price bucket (at the current grouping, within ±50 bp of mid) holding ≥ 5× the median and ≥ 2.5× the mean resting size of the 40 buckets on its side. It's announced once it survives 2 s.
- **Pulled vs absorbed.** While a wall is tracked, every aggressor print into its bucket is tallied. When the wall falls below 40 % of its peak size: if ≥ ½ of the lost size actually traded, it was **absorbed**; otherwise it was **pulled**, meaning liquidity was cancelled before anyone could hit it. Repeated pulls are the footprint of spoofing and layering.
- **Sweep.** Trades from one aggressor in the same exchange millisecond across ≥ 3 price levels (one marketable order walking the book), and ≥ 6× a typical print.
- **Whale.** A single aggressor burst ≥ 12× the rolling 90th-percentile print size.
- Every detector uses hysteresis (fire on entry, re-arm only after the condition clearly ends), so the feed stays readable.
</details>

<details>
<summary><b>Latency & clock sync</b></summary>

Latency is `local_now + offset − E`, where `E` is the exchange event time. `offset` comes from five probes of `/api/v3/time`, keeping the one with minimum round-trip:

$$\theta = T_{server} - \frac{t_0 + t_1}{2}$$

Residual error is bounded by ±RTT/2. This is the same idea NTP uses.
</details>

<details>
<summary><b>Hawkes simulator</b></summary>

The fair value follows a GBM with jumps. Limit orders arrive as a Poisson stream at geometric distances from fair value, and cancellations thin random levels. Market orders follow a self-exciting Hawkes process

$$\lambda(t) = \mu + \sum_{t_i<t} \alpha\, e^{-\beta (t-t_i)}$$

with branching ratio α/β ≈ 0.67, so trades cluster the way real ones do. Their side is tilted toward the hidden fair value. That's why OBI and OFI carry real predictive power in SIM mode, and you can watch the Alpha Lab discover it.
</details>

## Run locally

```bash
git clone https://github.com/dhruvagrawat/kairos.git
cd kairos
npm install
npm run dev        # http://localhost:5173
npm test           # order-book sync, strategy and stats unit tests
npm run build      # static bundle in dist/
```

No environment variables and no keys. The output in `dist/` is static and can be hosted anywhere (it's deployed on Vercel).

## Using it

| Key | Action |
|---|---|
| `1`–`7` | switch instrument (BTC, ETH, SOL, BNB, XRP, DOGE, SIM) |
| `Space` | freeze the display (the engine keeps recording) |
| `[` / `]` | finer / coarser price grouping |
| scroll / ⇧ scroll on heatmap | zoom price / zoom time |
| `/` | search any Binance spot pair |
| `S` | save heatmap snapshot (PNG) |
| `M` | strategy on / off |
| `R` | reset strategy P&L |
| `?` | in-app explainer |

Deep-link straight to any instrument: `…/#ETHUSDT`, `…/#PEPEUSDT`, `…/#SIM`.

**Things to try**
1. Watch a large wall on the heatmap and see whether price respects it, or whether it gets pulled just before being hit (spoofing).
2. In **SIM**, wait ~60 s and watch the Alpha Lab's IC climb. On **BTC**, see how much weaker (or negative) the same signal is in a real, efficient market.
3. Set the market maker's latency to 0 ms, then 500 ms, and compare the markouts. That's the economic case for co-location.
4. Set maker fee to 10 bp (Binance retail) and see why retail market-making doesn't work.
5. Filter Observations to **liquidity** and count how many walls near the touch get **pulled** versus **absorbed** over 10 minutes.
6. Add a trigger, *Single print $ is above* 25× typical (preset ◉), tab away with desktop alerts on, and get pinged when size hits the tape.

## Project layout

```
src/
├── engine/            ← runs in the Web Worker
│   ├── worker.ts      orchestration, 50 ms frame builder, heatmap columns
│   ├── binance.ts     WS + REST feed, snapshot sync, fail-over, clock sync
│   ├── book.ts        sorted-array order book + Binance DepthSync rules
│   ├── metrics.ts     OFI, OBI, VPIN, Kyle λ, σ, IC / hit-rate research
│   ├── strategy.ts    Avellaneda–Stoikov paper market maker
│   ├── latency.ts     latency quantiles, histogram, throughput
│   ├── simulator.ts   Hawkes-process synthetic exchange
│   ├── walls.ts       wall tracker: announce / pulled (spoof) / absorbed
│   └── stats.ts       ring buffers, rolling windows, OLS, Pearson
├── ui/                ← main thread, paint only
│   ├── heatmap.ts     offscreen ring-buffer raster + overlays
│   ├── panels.ts      ladder, tape, tiles, latency, alpha lab, MM
│   ├── observe.ts     sweep, whale, breakout, toxicity, spread, latency detectors
│   ├── alerts.ts      trigger engine + observations feed (filters, CSV)
│   ├── store.ts       rolling client history
│   └── util.ts        canvas DPR handling, formatting
├── shared/types.ts    worker ⇄ UI protocol
└── main.ts            bootstrap, render loop, controls
tests/                 vitest: book sync rules, queue model, wall/spoof detector, stats
```

## Caveats (honest ones)

- Browser latency includes your ISP, TLS and the JS event loop. It measures *your* path to Binance, not a co-located one. Timer resolution in browsers is clamped (often to 0.1 ms or 1 ms).
- `depth@100ms` is a 100 ms conflated stream. True HFT venues publish every event. `bookTicker` (tick-by-tick top of book) is used for BBO-driven metrics.
- The market maker is a **simulation**: no orders are sent anywhere, and fills are inferred from public trades. Real queue dynamics, hidden liquidity and your own market impact are not modelled.
- Nothing here is investment advice.

## References

- M. Avellaneda & S. Stoikov, *High-frequency trading in a limit order book*, Quantitative Finance (2008)
- R. Cont, A. Kukanov & S. Stoikov, *The price impact of order book events*, J. Financial Econometrics (2014)
- D. Easley, M. López de Prado & M. O'Hara, *Flow toxicity and liquidity in a high-frequency world*, RFS (2012)
- A. S. Kyle, *Continuous auctions and insider trading*, Econometrica (1985)
- S. Stoikov, *The micro-price: a high-frequency estimator of future prices*, Quantitative Finance (2018)
- A. G. Hawkes, *Spectra of some self-exciting and mutually exciting point processes*, Biometrika (1971)

## License

MIT © Dhruv Agrawat
