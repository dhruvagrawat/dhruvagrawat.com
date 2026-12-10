# Releases on /music

The three tracks in `public/music/` are composed in code: `tracks.js` holds the chords,
grooves, vocal-chop hooks and arrangement of each song, and `synth.js` renders them with
the Web Audio API (offline, in 4-bar chunks, then one mastering pass).

```sh
node scripts/music/render.cjs kitchen-light still-here-4am leave-the-light-on   # writes <id>.wav next to the script
ffmpeg -i kitchen-light.wav -af "volume=4dB,alimiter=limit=0.75:attack=3:release=60:level=disabled:asc=1" \
  -c:a libmp3lame -q:a 2 public/music/kitchen-light.mp3
```
