<!-- Snapshot of dhruvagrawat/sonolith@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs sonolith -->
<div align="center">

# SONOLITH

**Turn any sound into living geometry.**

A real-time audio visualizer that runs entirely in your browser.<br/>
No uploads, no servers, no installs. It works offline once loaded.

### [▶ sonos.dhruvagrawat.com](https://sonos.dhruvagrawat.com)

<img src="/projects/sonolith/readme/hero-a5f5a7.mp4" alt="Hypertunnel mode reacting to music" width="760" />

</div>

---

## Modes

20 audio-reactive modes (10 WebGL shaders with feedback buffers, 10 canvas renderers), every one with its own live controls.

<table>
  <tr>
    <td align="center"><img src="/projects/sonolith/readme/kaleidofractal-a60ca1.mp4" width="260" /><br/><b>Kaleido Fractal</b><br/><sub>orbit-trap fractal folded into a kaleidoscope</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/liquidorb-40dd0f.mp4" width="260" /><br/><b>Liquid Orb</b><br/><sub>raymarched blob displaced by the spectrum</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/radialbloom-9e74c0.mp4" width="260" /><br/><b>Radial Bloom</b><br/><sub>circular spectrum + hexagonal beat shockwaves</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="/projects/sonolith/readme/sacredmandala-b2aaf6.mp4" width="260" /><br/><b>Sacred Mandala</b><br/><sub>nested polygons & flower-of-life rings</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/platonicsolids-03c377.mp4" width="260" /><br/><b>Platonic Solids</b><br/><sub>all five solids, nested, each on its own band</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/particlegalaxy-b7ab9a.gif" width="260" /><br/><b>Particle Galaxy</b><br/><sub>4,200 stars, spin driven by bass</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="/projects/sonolith/readme/feedbackvortex-698fd5.mp4" width="260" /><br/><b>Feedback Vortex</b><br/><sub>waveform drawn into an infinite zoom-twist</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/synthhorizon-248774.mp4" width="260" /><br/><b>Synth Horizon</b><br/><sub>retro sun, spectrum skyline, beat-speed grid</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/stringtheory-1f2fdd.mp4" width="260" /><br/><b>String Theory</b><br/><sub>modular times-tables: cardioids to stars</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td align="center"><img src="/projects/sonolith/readme/linearspectrum-36e774.gif" width="260" /><br/><b>Linear Spectrum</b><br/><sub>bars · line · dots · LED blocks, mirrored or stacked</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/wavelines-7eca71.mp4" width="260" /><br/><b>Wave Lines</b><br/><sub>waveform history in perspective, flat or circular</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/fxkaleido-8daa2a.mp4" width="260" /><br/><b>Post-FX</b><br/><sub>kaleidoscope mirror + RGB split + beat glitch on any mode</sub></td>
  </tr>
</table>

**Also included:** Hypertunnel · Voronoi Pulse · Neon Plasma · Starfield Warp · Ridgeline Terrain · XY Oscilloscope · Spectrogram

## Math Lab: write your own visuals

Two modes take **live formulas** wired to the audio.

<table>
  <tr>
    <td align="center"><img src="/projects/sonolith/readme/graphlab-8d70ef.mp4" width="260" /><br/><b>Graph Lab</b><br/><sub>polar butterfly with time echoes</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/formulalab-0623d9.mp4" width="260" /><br/><b>Formula Lab</b><br/><sub>log-spiral field</sub></td>
    <td align="center"><img src="/projects/sonolith/readme/mandelbrot-113975.mp4" width="260" /><br/><b>Formula Lab</b><br/><sub>Mandelbrot, contour coloring</sub></td>
  </tr>
</table>

**Graph Lab** plots on graph paper, in three kinds:
- `y = f(x)`
- polar `r = f(th)`
- parametric `x(s), y(s)`

```js
sin(x*(1+A*4) + t*2) * (0.3 + bass*1.5)          // y = f(x)
cos(th*(2+floor(A*9))) * (1 + bass*0.8)          // rose curve
(1-A*0.6)*cos(s) + (0.3+bass*0.4)*cos(s*7)       // spirograph x(s)
```

Variables: `t bass mid treble beat level`, sliders `A B C`, `spec(x)`, `wave(x)`, everything in `Math`, and `^` for power.

**Formula Lab** compiles a GLSL expression `v = f(p, r, a, t)` on the GPU for every pixel. It has 4 coloring modes (palette, contours, zero-crossing glow, heatmap) and 10 presets, from ripple interference and moiré to superformula and Mandelbrot. Compile errors show inline. The share link carries your formula, so you can send someone your creation.

## Controls

<img src="/projects/sonolith/readme/controls-a1ee07.jpg" alt="Controls panel" width="760" />

Press `G` for the controls panel:
- **Mode**: per-mode sliders (sides, twist, segments, fold, layers, density, bar style, beam width, ...)
- **FX**: post-processing on any mode
  - mirror: L↔R, ↕, quad, kaleidoscope
  - RGB split, beat glitch, beat zoom pulse
  - bloom, hue rotate, saturation
  - pixelate, CRT scanlines, invert on beat, liquid warp
- **Audio**: sensitivity, trails, color drift, render resolution
- **↯ Chaos** (`C`): randomizes the mode and the FX for happy accidents

## Inputs

| Source | What it's for |
| --- | --- |
| **Demo synth** | Built-in generative techno (kick, acid bass, arps, builds), so it works with zero files |
| **Microphone** | Room sound, voice, instruments. Never routed back to the speakers |
| **Audio / video files** | MP3, WAV, FLAC, OGG, M4A, MP4… Pick them or drag & drop anywhere; playlist with seek |
| **Tab / system audio** | Spotify, YouTube, anything playing. Desktop Chrome/Edge: share a tab with "Share audio" ticked |

## Features

- **Beat detection + BPM**: adaptive threshold on bass energy, median-interval tempo
- **Auto-gain**: quiet and loud sources both look alive
- **Auto-cycle**: switches modes on a beat drop every ~12s
- **Record**: WebM video with audio, straight from the canvas
- **Screenshots**, **fullscreen**, idle-hiding UI
- **Share links** that open a specific mode: [`?mode=kaleido`](https://sonos.dhruvagrawat.com/?mode=kaleido)
- **Offline / installable** PWA via service worker
- Tunable sensitivity, trails, color drift, render resolution

## Keyboard

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| `←` `→` | Prev / next mode | `1`–`0` | Jump to mode |
| `Space` | Play / pause | `N` | Next track |
| `A` | Auto-cycle on beat | `H` | Hide UI |
| `F` | Fullscreen | `R` | Record video |
| `S` | Screenshot | `O` | Open files |
| `D` | Demo synth | `M` | Microphone |
| `G` | Controls panel | `C` | Chaos randomize |

## How it works

```
input ─► GainNode ─► AnalyserNode (FFT 2048) ─► bands · beat · BPM
                 └─► speakers / MediaStreamDestination (recording)

per frame:  spectrum + waveform ─► 512×1 textures ─► mode shader / canvas
            previous frame (ping-pong FBO) ─► uPrev ─► trails / feedback
            composed frame ─► post-FX shader (mirror, glitch, bloom…) ─► screen
```

- `lib/audio.ts`: sources, analysis, auto-gain, beat & BPM detection
- `lib/synth.ts`: procedural techno generator (Web Audio oscillators + noise)
- `lib/shaders.ts`: GLSL modes · `lib/gl.ts`: WebGL renderer with feedback buffers
- `lib/modes2d.ts`: canvas modes + Graph Lab · `lib/post.ts`: post-FX pass · `lib/params.ts`: control definitions
- `components/Visualizer.tsx`: UI & render loop

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # static export → ./out (host anywhere)
```

Built with Next.js, TypeScript, WebGL and the Web Audio API. No runtime dependencies beyond React.
