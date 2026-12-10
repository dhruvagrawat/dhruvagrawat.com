import { defineBlog } from "@/content/define"

export default defineBlog({
  slug: "sonolith-audio-visualizer-webgl",
  title: "Sonolith: Turning Any Sound Into Living Geometry",
  description:
    "Inside Sonolith, a real-time audio visualizer in the browser: the Web Audio analysis pipeline, beat and BPM detection, WebGL feedback buffers, and two labs where you write the visuals as formulas.",
  date: "2026-12-07",
  category: "Build log",
  tags: ["Sonolith", "WebGL", "GLSL", "Web Audio", "Creative coding", "Projects"],
  coverImage: "/projects/sonolith/cover.webp",
  body: `[Sonolith](https://sonos.dhruvagrawat.com) turns any sound into moving geometry: your microphone, a song you drop in, a YouTube tab, or its own built-in techno synth. It runs entirely in the browser, with no uploads and no server, and keeps working offline once it's loaded.

![Sonolith reacting to music](/projects/sonolith/cover.webp)

There are 20 modes: ten WebGL shaders with feedback buffers and ten canvas renderers, each with its own live controls. Here's how the pieces fit.

## From sound to numbers

Every source goes through the same Web Audio graph:

\`\`\`text
input ─► GainNode ─► AnalyserNode (FFT 2048) ─► bands · beat · BPM
                 └─► speakers / MediaStreamDestination (recording)
\`\`\`

The analyser gives a spectrum and a waveform every frame. From those, Sonolith derives bass, mid and treble energy and an overall level. **Auto-gain** keeps a quiet room and a loud club track equally lively, so modes don't need tuning per source. The microphone is analysed but never routed back to the speakers, so there's no feedback howl.

**Beat detection** uses an adaptive threshold on bass energy: a beat is a jump well above the recent average, not above a fixed number. The tempo comes from the **median** interval between recent beats, which shrugs off the odd missed or doubled beat much better than an average does.

## From numbers to pixels

Each frame, the spectrum and waveform are packed into two tiny 512×1 textures and handed to the current mode's shader. The trick that gives Sonolith its trails and smears is a **ping-pong framebuffer**: the previous frame is fed back in as a texture (\`uPrev\`), so a mode can fade, warp or zoom what was there before and draw the new frame on top.

\`\`\`text
spectrum + waveform ─► 512×1 textures ─► mode shader / canvas
previous frame (ping-pong FBO) ─► uPrev ─► trails / feedback
composed frame ─► post-FX shader ─► screen
\`\`\`

A final post-processing pass works on *any* mode: kaleidoscope and quad mirroring, RGB split, glitch and zoom pulses on the beat, bloom, pixelation, CRT scanlines and a liquid warp. Press **C** for Chaos and it randomises the mode and effects together, which is where most of my favourite combinations came from.

## Write your own visuals

Two modes take live formulas wired to the audio.

**Graph Lab** plots on graph paper: \`y = f(x)\`, polar \`r = f(th)\` or parametric curves. You get variables like \`t\`, \`bass\`, \`beat\` and \`level\`, three sliders, and the spectrum and waveform as functions:

\`\`\`js
sin(x*(1+A*4) + t*2) * (0.3 + bass*1.5)     // y = f(x)
cos(th*(2+floor(A*9))) * (1 + bass*0.8)     // rose curve
\`\`\`

**Formula Lab** goes further and compiles your expression into a GLSL shader that runs for every pixel, with contour, glow and heatmap colouring. Compile errors show inline, and the share link carries your formula, so you can send someone exactly what you made.

## The demo synth

I didn't want the first thing a visitor sees to be a permission prompt, so Sonolith includes a procedural techno generator built from Web Audio oscillators and noise: kick, acid bass, arpeggios and builds. It means the visualizer works with zero files and zero permissions.

## Small extras

It records WebM video with audio straight from the canvas, takes screenshots, auto-cycles modes on a beat drop, and installs as an offline PWA. Share links can open a specific mode, like [\`?mode=kaleido\`](https://sonos.dhruvagrawat.com/?mode=kaleido).

[Open Sonolith](https://sonos.dhruvagrawat.com) and press **D** for the demo synth.
`,
})
