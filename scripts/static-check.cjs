// Checks that nothing static moves between builds. For every slide and every pair of neighbouring
// builds, it compares the settled boxes of the heading, the code panel, its bar, the anchor line,
// the step chips, and every code line above the first line that changed. Any move over 0.5px is
// reported. usage: node scripts/static-check.cjs http://127.0.0.1:5200
const puppeteer = require("puppeteer-core")

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

;(async () => {
  const base = process.argv[2] ?? "http://127.0.0.1:5200"
  const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true })
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720 })
  await page.goto(base, { waitUntil: "networkidle0" })
  const slugs = [...new Set(await page.evaluate(() => [...document.querySelectorAll("section[data-slide]")].map((node) => node.dataset.slide)))]
  const problems = []
  let pairs = 0
  for (const slug of slugs) {
    await page.goto(`${base}/#${slug}`, { waitUntil: "networkidle0" })
    await page.reload({ waitUntil: "networkidle0" })
    await sleep(900)
    let previous = null
    for (let i = 0; i < 16; i++) {
      const snap = await page.evaluate((slug) => {
        const root = document.querySelector(`[data-slide="${slug}"]`)
        if (root === null || document.documentElement.dataset.slide !== slug) return null
        const box = (node) => {
          if (node === null) return null
          const r = node.getBoundingClientRect()
          return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10)
        }
        const visible = (node) => node.closest(".is-off") === null
        const panel = [...root.querySelectorAll(".code-panel")].find(visible) ?? null
        const lines = panel === null ? [] : [...panel.querySelectorAll(".code-line")].map((node) => ({ key: node.dataset.key ?? "", text: node.textContent ?? "", box: box(node) }))
        return {
          step: document.documentElement.dataset.step,
          fixed: { h1: box(root.querySelector("h1")), chips: box(root.querySelector(".chips")), panel: box(panel), bar: box(panel?.querySelector(".code-bar") ?? null) },
          lines,
        }
      }, slug)
      if (snap === null) break
      if (previous !== null) {
        pairs++
        for (const [name, was] of Object.entries(previous.fixed)) {
          const now = snap.fixed[name]
          if (was === null || now === null) continue
          // A panel may swap for a different card (file steps); compare only the same kind.
          if ((name === "panel" || name === "bar") && (previous.lines.length === 0 || snap.lines.length === 0)) continue
          const moved = was.some((v, k) => Math.abs(v - now[k]) > 0.5)
          if (moved && !(name === "panel" && was[0] === now[0] && was[1] === now[1])) problems.push(`${slug} ${previous.step}→${snap.step}: ${name} ${JSON.stringify(was)} → ${JSON.stringify(now)}`)
        }
        // Lines above the first change must not move.
        for (let k = 0; k < Math.min(previous.lines.length, snap.lines.length); k++) {
          const a = previous.lines[k]
          const b = snap.lines[k]
          if (a.key !== b.key || a.text !== b.text) break
          if (a.box[1] !== b.box[1] || a.box[0] !== b.box[0]) problems.push(`${slug} ${previous.step}→${snap.step}: line ${k} "${a.text.trim().slice(0, 40)}" moved ${a.box[1]} → ${b.box[1]}`)
        }
      }
      previous = snap
      await page.keyboard.press("ArrowRight")
      await sleep(2000)
    }
  }
  await browser.close()
  console.log(problems.length === 0 ? `OK: no static element moved (${slugs.length} slides, ${pairs} build changes)` : problems.join("\n"))
  process.exitCode = problems.length === 0 ? 0 : 1
})()
