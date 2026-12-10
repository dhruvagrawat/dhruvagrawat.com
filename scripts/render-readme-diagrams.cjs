// Run from a folder with playwright-core and mermaid installed: node render-readme-diagrams.cjs <site-root> <slug...>
// (after scripts/snapshot-readmes.mjs; turns ```mermaid blocks into SVG like GitHub does)
// Render ```mermaid blocks in the given README snapshots to SVG files, and swap the block for an <img>.
// usage: node mermaid.cjs <site-root> <slug> [slug...]
const { chromium } = require("playwright-core")
const fs = require("fs")
const path = require("path")
const [root, ...slugs] = process.argv.slice(2)
;(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome-stable" })
  const page = await browser.newPage()
  await page.setContent("<!doctype html><body></body>")
  await page.addScriptTag({ path: path.join(__dirname, "node_modules/mermaid/dist/mermaid.min.js") })
  await page.evaluate(() =>
    mermaid.initialize({
      startOnLoad: false,
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      theme: "base",
      fontFamily: "ui-sans-serif, system-ui, sans-serif",
      themeVariables: {
        darkMode: true,
        background: "transparent",
        primaryColor: "#1c2230",
        primaryTextColor: "#e6e8ee",
        primaryBorderColor: "#3b4457",
        lineColor: "#8a93a6",
        secondaryColor: "#161b26",
        tertiaryColor: "#121722",
        clusterBkg: "#121722",
        clusterBorder: "#2c3446",
        actorBkg: "#1c2230",
        actorBorder: "#3b4457",
        actorTextColor: "#e6e8ee",
        signalColor: "#8a93a6",
        signalTextColor: "#e6e8ee",
        noteBkgColor: "#232a3a",
        noteTextColor: "#e6e8ee",
        edgeLabelBackground: "#121722",
      },
    })
  )
  for (const slug of slugs) {
    const file = path.join(root, "content/projects/readmes", `${slug}.md`)
    let md = fs.readFileSync(file, "utf8")
    let n = 0
    const blocks = [...md.matchAll(/```mermaid\n([\s\S]*?)```/g)]
    for (const b of blocks) {
      n++
      const svg = await page.evaluate(async ([code, id]) => (await mermaid.render(id, code)).svg, [b[1], `m${slug.replace(/\W/g, "")}${n}`])
      const dir = path.join(root, "public/projects", slug, "readme")
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, `diagram-${n}.svg`), svg)
      md = md.replace(b[0], `<p align="center"><a href="/projects/${slug}/readme/diagram-${n}.svg" target="_blank" title="Open the diagram full size"><img src="/projects/${slug}/readme/diagram-${n}.svg" alt="Diagram ${n}" class="readme-diagram" /></a></p>\n`)
    }
    fs.writeFileSync(file, md)
    console.log(slug, n, "diagrams")
  }
  await browser.close()
})()
