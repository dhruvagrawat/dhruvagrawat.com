const { chromium } = require("playwright-core") // npm i -D playwright-core; needs a local Chrome
const fs = require("fs")
const path = require("path")
const ids = process.argv.slice(2)
;(async () => {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome-stable" })
  const p = await b.newPage()
  p.on("pageerror", (e) => console.log("pageerror:", e.message))
  await p.goto("about:blank")
  await p.addScriptTag({ path: path.join(__dirname, "synth.js") })
  await p.addScriptTag({ path: path.join(__dirname, "tracks.js") })
  for (const id of ids) {
    const t0 = Date.now()
    const cal = await p.evaluate((id) => calibrate(TRACKS[id], TARGET), id)
    console.log(id, "solo dB:", JSON.stringify(cal.report))
    const r = await p.evaluate(async ({ id, levels }) => renderWav(TRACKS[id], levels), { id, levels: cal.levels })
    fs.writeFileSync(path.join(__dirname, `${id}.wav`), Buffer.from(r.b64, "base64"))
    console.log(id, `${r.seconds.toFixed(1)}s peak ${r.peakDb.toFixed(1)}dB chunks ${r.chunks} mixPeak ${r.mixPeak.toFixed(2)} in ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  }
  await b.close()
})()
