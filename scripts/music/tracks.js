// Three original tracks: UK garage / house with chopped, pitched vocal-style synth hooks,
// warm electric-piano chords, room tone and vinyl crackle.
const S = (name, bars, layers, extra = {}) => ({ name, bars, layers, ...extra })

window.TRACKS = {
  "kitchen-light": {
    title: "Kitchen Light",
    bpm: 132, swing: 0.57, seed: 11, chordBars: 1, voxBars: 2, stutNote: 72, duck: 0.28,
    chords: [
      { root: 37, notes: [53, 56, 60, 61, 63] }, // Dbmaj9
      { root: 36, notes: [55, 58, 60, 63] }, // Cm7
      { root: 41, notes: [56, 60, 63, 65, 67] }, // Fm9
      { root: 39, notes: [55, 58, 63, 65] }, // Eb(add9)
    ],
    bass: [[0, 3, 0], [3, 1, 0], [6, 2, 12], [10, 3, 0], [14, 2, 7]],
    keys: [[0, 3], [3, 2], [6, 4], [11, 2], [14, 2]],
    drums: {
      kick: "x.........x.....",
      kick2: "x.........x.....x.........x..x..",
      clap: "....x.......x...",
      rim: "...x.....x....x.",
      hat: "xoxoxoxoxoxoxoxo",
      ohat: "..x...x...x...x.",
      shaker: "oooooooooooooooo",
    },
    vox: {
      A: [[0, 2, 72, "o"], [3, 1, 72, "a"], [6, 3, 68, "e"], [10, 2, 67, "a"], [12, 2, 68, "o"], [16, 3, 72, "a"], [20, 1, 72, "a"], [22, 2, 75, "i"], [26, 4, 72, "o"], [30, 2, 70, "a"]],
      B: [[0, 2, 72, "o"], [3, 1, 72, "a"], [6, 3, 68, "e"], [10, 2, 67, "a"], [12, 2, 68, "o"], [16, 3, 72, "a"], [20, 1, 75, "a"], [22, 2, 77, "i"], [26, 4, 75, "a"], [30, 2, 72, "o"]],
    },
    sections: [
      S("intro", 8, ["atmos", "keys", "voxLow"], { lp: [450, 1300], keysCut: 1800 }),
      S("verse", 8, ["atmos", "keys", "rim", "shaker", "hat", "vox"], { lp: [1300, 5000], dlp: [2500, 9000] }),
      S("build", 8, ["keys", "hat", "shaker", "clap", "vox", "pad", "roll", "stut"], { riser: 8, lp: [2000, 12000] }),
      S("drop", 16, ["kick", "clap", "hat", "ohat", "rim", "shaker", "sub", "keys", "pad", "vox"], { impact: true }),
      S("break", 16, ["atmos", "piano", "pad", "voxLow", "vox"], { lp: [800, 2600], impact: true }),
      S("build2", 8, ["piano", "keys", "hat", "clap", "roll", "stut", "pad", "vox"], { riser: 8, lp: [1600, 14000] }),
      S("drop2", 16, ["kick", "clap", "hat", "ohat", "rim", "shaker", "sub", "keys", "pad", "vox"], { impact: true, kick2: true, vox: "B" }),
      S("outro", 8, ["kick", "hat", "shaker", "keys", "atmos", "voxLow"], { lp: [9000, 700], fade: true }),
    ],
  },

  "still-here-4am": {
    title: "Still Here (4am)",
    bpm: 128, swing: 0.53, seed: 23, chordBars: 2, voxBars: 2, stutNote: 73, duck: 0.32,
    chords: [
      { root: 42, notes: [57, 61, 64, 68] }, // F#m9
      { root: 38, notes: [57, 61, 62, 66] }, // Dmaj7
      { root: 37, notes: [57, 61, 64, 69] }, // A/C#
      { root: 44, notes: [56, 59, 64, 68] }, // E/G#
    ],
    bass: [[2, 2, 0], [6, 2, 0], [10, 2, 0], [14, 1, 12], [15, 1, 0]],
    keys: [[0, 6], [6, 4], [10, 6]],
    drums: {
      kick: "x...x...x...x...",
      clap: "....x.......x...",
      rim: "......x.......x.",
      hat: "o.o.o.o.o.o.o.oo",
      ohat: "..x...x...x...x.",
      shaker: "xoxoxoxoxoxoxoxo",
    },
    vox: {
      A: [[0, 3, 76, "i"], [3, 1, 76, "i"], [4, 4, 73, "o"], [10, 2, 71, "a"], [12, 4, 69, "a"], [18, 2, 71, "e"], [20, 2, 73, "o"], [24, 6, 76, "a"], [30, 2, 78, "i"]],
      B: [[0, 3, 76, "i"], [3, 1, 78, "i"], [4, 4, 80, "o"], [10, 2, 78, "a"], [12, 4, 76, "a"], [18, 2, 78, "e"], [20, 2, 80, "o"], [24, 6, 81, "a"], [30, 2, 78, "o"]],
    },
    sections: [
      S("intro", 8, ["atmos", "piano", "voxLow"], { lp: [600, 2200] }),
      S("groove", 16, ["kick", "hat", "rim", "sub", "keys", "atmos", "shaker"], { lp: [1500, 6000], keysCut: 2400 }),
      S("build", 8, ["kick", "hat", "keys", "clap", "vox", "pad", "roll", "stut"], { riser: 8, lp: [2500, 14000] }),
      S("drop", 16, ["kick", "clap", "hat", "ohat", "rim", "shaker", "sub", "keys", "pad", "vox"], { impact: true }),
      S("break", 16, ["piano", "pad", "voxLow", "atmos", "vox"], { lp: [900, 3000], impact: true }),
      S("build2", 8, ["piano", "hat", "clap", "roll", "stut", "pad", "vox", "keys"], { riser: 8, lp: [1800, 16000] }),
      S("drop2", 16, ["kick", "clap", "hat", "ohat", "rim", "shaker", "sub", "keys", "pad", "vox"], { impact: true, vox: "B", bright: true }),
      S("outro", 8, ["kick", "hat", "piano", "atmos", "voxLow"], { lp: [8000, 600], fade: true }),
    ],
  },

  "leave-the-light-on": {
    title: "Leave the Light On",
    bpm: 140, swing: 0.55, seed: 41, chordBars: 1, voxBars: 2, stutNote: 74, duck: 0.3,
    chords: [
      { root: 34, notes: [53, 57, 58, 62] }, // Bbmaj7
      { root: 36, notes: [55, 57, 60, 64] }, // C6
      { root: 38, notes: [57, 60, 62, 64, 65] }, // Dm9
      { root: 33, notes: [55, 57, 60, 64] }, // Am7
    ],
    bass: [[0, 4, 0], [6, 2, 0], [8, 2, 12], [10, 4, 0]],
    keys: [[0, 2], [3, 2], [8, 3], [12, 2]],
    drums: {
      kick: "x.....x...x.....",
      kick2: "x.....x...x.....x.....x.x.......",
      clap: "........x.......",
      snare: "........x.....o.",
      rim: "..o.......o...o.",
      hat: "xoxoxoxoxoxoxoxo",
      ohat: "......x.......x.",
      shaker: "o.o.o.o.o.o.o.o.",
    },
    vox: {
      A: [[0, 2, 74, "a"], [2, 2, 74, "o"], [4, 4, 77, "i"], [10, 2, 76, "e"], [12, 4, 74, "a"], [16, 2, 72, "o"], [18, 2, 72, "a"], [20, 4, 69, "e"], [26, 2, 72, "i"], [28, 4, 74, "o"]],
      B: [[0, 2, 74, "a"], [2, 2, 74, "o"], [4, 4, 77, "i"], [10, 2, 76, "e"], [12, 4, 74, "a"], [16, 2, 72, "o"], [18, 2, 76, "a"], [20, 4, 81, "a"], [26, 2, 79, "i"], [28, 4, 77, "o"]],
    },
    sections: [
      S("intro", 8, ["atmos", "keys", "voxLow"], { lp: [500, 1500], keysCut: 1600 }),
      S("verse", 16, ["atmos", "keys", "hat", "rim", "shaker", "sub", "vox"], { lp: [1500, 5000], dlp: [3000, 12000] }),
      S("build", 8, ["keys", "hat", "clap", "roll", "stut", "pad", "vox"], { riser: 8, lp: [2000, 14000] }),
      S("drop", 16, ["kick", "clap", "hat", "ohat", "rim", "shaker", "sub", "keys", "pad", "vox"], { impact: true, bright: true }),
      S("break", 8, ["piano", "pad", "voxLow", "atmos"], { lp: [900, 2500], impact: true }),
      S("build2", 8, ["piano", "keys", "hat", "clap", "roll", "stut", "vox", "pad"], { riser: 8, lp: [1600, 16000] }),
      S("drop2", 16, ["kick", "clap", "hat", "ohat", "rim", "shaker", "sub", "keys", "pad", "vox"], { impact: true, kick2: true, vox: "B", bright: true }),
      S("outro", 8, ["kick", "hat", "keys", "atmos", "voxLow"], { lp: [8000, 600], fade: true }),
    ],
  },
}

// Solo loudness targets (dBFS RMS) before the master chain
window.TARGET = {
  kick: -15, clap: -23, rim: -31, hat: -29, ohat: -31, shaker: -34, roll: -24,
  sub: -17, keys: -23, pad: -27, piano: -21, vox: -19, voxLow: -29, stut: -22,
  atmos: -40, riser: -25, impact: -22,
}
