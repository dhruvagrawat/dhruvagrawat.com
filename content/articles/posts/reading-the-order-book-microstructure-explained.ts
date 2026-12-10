import { defineArticle } from "@/content/define"

export default defineArticle({
  slug: "reading-the-order-book-microstructure-explained",
  title: "Reading the Order Book: Microprice, OFI, VPIN and Market Making, Explained",
  description:
    "A plain-language guide to the market-microstructure measures behind Kairos: microprice, order-book and order-flow imbalance, Kyle's lambda, VPIN, spoof detection and the Avellaneda–Stoikov market-making model.",
  date: "2026-12-09",
  category: "Engineering",
  tags: ["Kairos", "Trading", "Market microstructure", "Quant", "Finance"],
  coverImage: "/projects/kairos/cover.webp",
  body: `Price charts tell you what happened. The **limit order book** tells you what's *about* to happen: who is waiting to buy, who is waiting to sell, and how much. While building [Kairos](/blogs/kairos-hft-order-book-terminal-zero-backend), a browser terminal that streams live order books from Binance, I implemented the standard measures a market-making desk watches. This is a tour of them, with the intuition first and the formula second.

*This is an explanation of models, not trading advice.*

## The book in one minute

At any moment there are resting **bids** (offers to buy) at various prices and resting **asks** (offers to sell) above them. The best bid and best ask form the **spread**; their average is the **mid price**. A trade happens when someone sends a market order that "crosses the spread" and hits resting orders. That someone is the **aggressor**, and the side they hit tells you which way the pressure is.

## Microprice: a smarter mid

The mid price ignores size. If there's 50 BTC bid and only 1 BTC offered, the next move is much more likely to be up, because the ask side is about to run out. The **microprice** leans towards the side that's more likely to be depleted:

\`\`\`text
P_micro = (P_ask · Q_bid + P_bid · Q_ask) / (Q_bid + Q_ask)
\`\`\`

With a big bid and a thin ask, it sits close to the ask. It's a better short-term estimate of "fair value" than the mid, and it's free to compute.

## Depth imbalance (OBI)

Widen the view from the top of the book to everything within ±10 basis points of mid. If D is the resting size on each side:

\`\`\`text
OBI = (D_bid − D_ask) / (D_bid + D_ask)
\`\`\`

It runs from −1 (all asks) to +1 (all bids). The question Kairos's Alpha Lab asks live is: does OBI *now* predict the price move over the *next five seconds*? It fits a line as the future arrives and reports the information coefficient and hit rate. On the built-in simulator, which has a real signal baked in, you can watch the correlation climb. On BTC, a deep and efficient market, it's much weaker. That gap is a lesson in itself.

## Order-flow imbalance (OFI)

OBI is a snapshot. **Order-flow imbalance** (Cont, Kukanov and Stoikov, 2014) measures *changes* at the top of the book: a bid that rises or grows adds buying pressure, a bid that falls or shrinks removes it, and the mirror for asks. Kairos sums these contributions over five seconds and normalises by typical touch depth. Empirically, OFI is close to linear in short-horizon price changes, which makes it one of the cleaner signals in microstructure.

## Kyle's λ: how much does flow move price?

Kyle's lambda is **price impact**: how far the price moves per unit of net market-order flow. Kairos estimates it as the slope of a regression of one-second mid-price returns (in basis points) on one-second signed aggressor notional (in millions of dollars). A high λ means a thin, fragile market where a modest buyer pushes price around; a low λ means you can trade size quietly.

## VPIN: is the flow toxic?

Market makers lose money when they trade against someone who knows more than they do. **VPIN** (Easley, López de Prado and O'Hara) is a proxy for that "toxic" flow. Trades are grouped into buckets of equal notional (Kairos auto-calibrates them to about two seconds of flow), and for each bucket you measure how one-sided it was:

\`\`\`text
VPIN = average over the last 50 buckets of |V_buy − V_sell| / V
\`\`\`

Balanced flow gives a low VPIN. A run of one-sided buckets, values above about 0.5, gets flagged as toxic.

## Spoofing: walls that disappear

A **wall** is an unusually large resting order. Kairos calls a price bucket a wall when it holds at least five times the median and 2.5 times the mean size of nearby buckets, and only announces it once it has survived two seconds.

The interesting part is what happens next. While a wall is tracked, every trade into its price is counted. When the wall shrinks below 40% of its peak:

- if at least half of the lost size actually **traded**, the wall was **absorbed**: someone really wanted to trade there;
- otherwise it was **pulled**: the liquidity was cancelled before anyone could hit it.

Repeated pulls near the touch are the footprint of **spoofing**: displaying size to move other traders, with no intention of trading it. On a busy pair you can count them over ten minutes and see how much of the visible book is real.

## Market making: Avellaneda–Stoikov

A market maker quotes on both sides and earns the spread, but carries **inventory risk**: if you get filled on one side repeatedly, you're holding a position the market may be moving against. The Avellaneda–Stoikov model (2008) answers two questions: *where* should I centre my quotes, and *how wide* should they be?

\`\`\`text
reservation price  r = s − q · γ · σ² · τ
half-spread        δ = ½ · γ · σ² · τ + (1/γ) · ln(1 + γ/κ)
quotes at r ± δ
\`\`\`

Here s is the mid, q your inventory, σ volatility, τ the horizon, γ your risk aversion and κ how quickly order arrivals fall off away from the mid. The intuition: when you're **long** (q > 0), the reservation price drops below mid, so your bid gets less attractive and your ask more attractive, nudging inventory back towards zero. Higher volatility or risk aversion widens the spread. Kairos expresses everything in basis points so one parameter set works on any instrument.

## Why latency matters: markouts

The model assumes you can update quotes instantly. You can't. Kairos's paper market maker adds the uncomfortable parts: a configurable **order latency** during which your old quote stays live, joining the **back of the queue** at your price, and maker fees.

To score it, it measures **markouts**: the mid-price move one and five seconds after each fill, signed in your favour. Positive markouts mean you were paid to provide liquidity; negative ones mean faster traders picked off your stale quotes. Set latency to 0 ms and then to 500 ms and watch the markouts turn red. Set the maker fee to a retail 10 basis points and you'll see why retail market making doesn't work.

## And the clock

None of these numbers are trustworthy if you mismeasure time. Kairos estimates the offset between your clock and the exchange's with several round-trip probes, keeping the fastest one, which is the same idea NTP uses, so its latency figures are honest to within half that round trip.

## Try it

Everything above runs live in [Kairos](https://kairos.dhruvagrawat.com), on any Binance spot pair or the built-in simulator, with no account and no server. The implementation, with tests for book sync, the strategy and the statistics, is on [GitHub](https://github.com/dhruvagrawat/kairos).
`,
})
