import { defineBlog } from "@/content/define"

export default defineBlog({
  slug: "simulating-fruit-fly-brain-in-browser",
  title: "Flybrain: Simulating Every Neuron of a Fruit Fly's Brain",
  description:
    "How Flybrain runs a whole-brain model of Drosophila, 138,639 neurons and 15.1 million connections from the FlyWire connectome, on a laptop, and lets you explore it in the browser.",
  date: "2026-10-02",
  category: "Build log",
  tags: ["Flybrain", "Python", "Numba", "WebGL", "Neuroscience", "Projects"],
  coverImage: "/projects/flybrain/cover.webp",
  body: `In 2024 the FlyWire project published the complete wiring diagram of an adult fruit fly's brain: every neuron and every synapse. Alongside it, Shiu et al. showed that a fairly simple model running on that wiring could predict real behaviour, like which neurons make a fly start feeding when it tastes sugar. I wanted to play with that model directly, so I built [Flybrain](https://fly-brain-sim.vercel.app).

![Flybrain's landing page and brain map](/projects/flybrain/cover.webp)

Flybrain simulates all **138,639 neurons** and **15.1 million connections**. You stimulate any cell type and watch the signal spread, from taste or vision to the neurons that move the body.

## The simulator: NumPy and Numba

The core is a reimplementation of the Shiu et al. whole-brain model in Python, with NumPy for the data and **Numba** for the inner loop. Each neuron is a leaky integrate-and-fire unit; each connection's weight comes from the connectome's synapse counts and the neurotransmitter of the sending neuron. One simulated second takes about **nine seconds on a single CPU core**, which is fast enough to run real experiments on a laptop.

The connectome data (around 140 MB) is downloaded on first run rather than shipped in the repo, and the original papers are credited and cited throughout.

\`\`\`bash
python -m flybrain fetch                              # connectome data, once
python -m flybrain run --stim sugar --rate 200 --trials 10
python -m flybrain run --stim looming --silence DNp01
\`\`\`

The first check was reproducing the paper's key result: stimulating sugar-taste neurons activates around 430 neurons and drives the feeding motor neuron **MN9** at roughly 115 Hz. Seeing that number come out of my own implementation was the moment the project felt real.

## The lab: every neuron in WebGL

\`python -m flybrain serve\` starts a local lab, and the same Next.js site is deployed for anyone to open. It draws every neuron at its real position in 3D with WebGL and replays experiments spike by spike. Around it are the tools you'd want for actual experiments: an output readout (feeding, escape, walking), a population chart, a spike raster, a neuron table, an experiment log, and side-by-side run comparison.

There's also a command center. Press **⌘K** and type something like \`stimulate sugar at 200 hz, silence CB0248, run\`.

The hosted site replays recorded experiments. If you're running \`flybrain serve\` locally, it can connect to it for live runs.

## Eight apps where the fly is in charge

The part people enjoy most is eight small apps where the fly's own neurons take control: a Fly Food Critic, Smell-o-vision, Fly Brain Surgeon, Flappy Fly played by the brain, Twitch Plays Fly Brain, Fly Brain Radio and more. Each one has an autopilot and a **scrambled-wiring control**: the same app driven by a randomly rewired brain. When the real connectome does something sensible and the scrambled one doesn't, you're looking at the wiring doing real work.

## Explainers you can poke

Neuroscience is hard to read about and easier to play with, so the site has animated explainers: a single live neuron you drive with sliders (watch the membrane charge, spike and reset), and a toy circuit you can lesion by clicking to see how removing one cell changes the output.

## What's next

The roadmap has three big items: a virtual body so the brain's outputs move something, training, and the male brain connectome. The repo also keeps a lab notebook of experiment results.

[Open Flybrain](https://fly-brain-sim.vercel.app) · [Source on GitHub](https://github.com/dhruvagrawat/fly-brain-sim)
`,
})
