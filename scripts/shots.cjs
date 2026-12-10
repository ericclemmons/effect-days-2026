// Screenshot every build of every slide at 1600×900 and 1280×720, and report what does not fit:
// overflow, truncated text, blocks that overlap, text outside its slide, and text whose contrast
// is too low to read.
// usage: node scripts/shots.cjs <base-url> <out-dir>   (uses the installed Chrome)
const puppeteer = require("puppeteer-core")
const fs = require("node:fs")
const path = require("node:path")

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const viewports = [
  { name: "1600x900", width: 1600, height: 900 },
  { name: "1280x720", width: 1280, height: 720 },
]

// Runs in the page: what on the slide being shown does not fit, or cannot be read.
function findProblems() {
  const problems = []
  const panel = document.querySelector(".slide:not([hidden])")
  if (panel === null) return ["no slide shown"]
  const box = panel.getBoundingClientRect()
  const describe = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} "${(el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 50)}"`
  const visible = (el) => {
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < 0.05) return false
    }
    return true
  }

  const body = panel.querySelector(".slide-body")
  if (body && body.scrollHeight > body.clientHeight + 2) problems.push(`slide body overflows by ${body.scrollHeight - body.clientHeight}px`)
  for (const el of panel.querySelectorAll(".code-line, .lsp-line, .code-file, .chip, .hm-cell")) {
    if (!visible(el)) continue
    if (el.scrollWidth > el.clientWidth + 1) problems.push(`cut across: ${describe(el)} (${el.scrollWidth}>${el.clientWidth})`)
  }
  for (const el of panel.querySelectorAll(".code-panel, .prompt-card, .lsp-tooltip")) {
    if (!visible(el)) continue
    const r = el.getBoundingClientRect()
    if (r.bottom > box.bottom + 1 || r.right > box.right + 1) problems.push(`outside slide: ${describe(el)}`)
  }
  // Text outside the slide.
  const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT)
  const texts = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue
    const el = node.parentElement
    if (!el || !visible(el)) continue
    texts.push(el)
  }
  const unique = [...new Set(texts)]
  for (const el of unique) {
    const r = el.getBoundingClientRect()
    if (r.width === 0) continue
    if (r.bottom > box.bottom + 1 || r.right > box.right + 1 || r.top < box.top - 1) problems.push(`text outside slide: ${describe(el)}`)
  }
  // Blocks of the slide that overlap one another: the slide-inner's children and the foot.
  const blocks = [...panel.querySelectorAll(".slide-inner > *, .slide-head, .slide > .source, .foot, .stage-area")].filter(visible)
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i].getBoundingClientRect()
      const b = blocks[j].getBoundingClientRect()
      if (blocks[i].contains(blocks[j]) || blocks[j].contains(blocks[i])) continue
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (x > 2 && y > 2) problems.push(`overlap: ${describe(blocks[i])} / ${describe(blocks[j])}`)
    }
  }
  // Contrast: the text's colour against the first opaque-ish background behind it, on the page's.
  const parse = (c) => {
    const srgb = c.match(/color\(srgb ([^)]+)\)/)
    if (srgb) {
      const [r, g, b, a = 1] = srgb[1].split(/[ /]+/).filter(Boolean).map(Number)
      return { r: r * 255, g: g * 255, b: b * 255, a }
    }
    const m = c.match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
    return { r, g, b, a }
  }
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 })
  const lum = ({ r, g, b }) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const page = { r: 9, g: 12, b: 21, a: 1 }
  const seen = new Set()
  for (const el of unique) {
    const style = getComputedStyle(el)
    const color = parse(style.color)
    if (!color) continue
    const layers = []
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const bg = parse(getComputedStyle(node).backgroundColor)
      if (bg && bg.a > 0) layers.push(bg)
    }
    let background = page
    for (const layer of layers.reverse()) background = over(layer, background)
    let opacity = 1
    for (let node = el; node && node !== panel; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity)
    const fg = over({ ...color, a: color.a * opacity }, background)
    const [hi, lo] = [lum(fg), lum(background)].sort((x, y) => y - x)
    const ratio = (hi + 0.05) / (lo + 0.05)
    const size = parseFloat(style.fontSize)
    const bold = Number(style.fontWeight) >= 600
    const need = size >= 24 || (size >= 18.5 && bold) ? 3 : 4.5
    const key = `${describe(el)}`
    if (ratio < need && !seen.has(key)) {
      seen.add(key)
      problems.push(`low contrast ${ratio.toFixed(2)} (< ${need}): ${key}`)
    }
  }
  return problems
}

;(async () => {
  const [base, out] = process.argv.slice(2)
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  })
  const page = await browser.newPage()
  const errors = []
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`))
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`)
  })
  const report = []
  const place = () => page.evaluate(() => ({ slide: document.documentElement.dataset.slide, step: document.documentElement.dataset.step }))

  for (const viewport of viewports) {
    const dir = path.join(out, viewport.name)
    fs.mkdirSync(dir, { recursive: true })
    await page.setViewport({ width: viewport.width, height: viewport.height })
    await page.goto(`${base}/#cover`, { waitUntil: "networkidle0" })
    await page.reload({ waitUntil: "networkidle0" })
    let slide = 0
    let here = await place()
    for (let shot = 0; shot < 400; shot++) {
      await sleep(900)
      const name = `${String(slide + 1).padStart(2, "0")}-${here.slide}-${here.step}.png`
      await page.screenshot({ path: path.join(dir, name) })
      for (const problem of await page.evaluate(findProblems)) report.push(`${viewport.name} ${name}: ${problem}`)
      await page.keyboard.press("ArrowRight")
      await sleep(80)
      const next = await place()
      if (next.slide === here.slide && next.step === here.step) break
      if (next.slide !== here.slide) slide++
      here = next
    }
    // At rest nothing moves: the backdrop draws no frame while a slide is shown.
    const before = await page.evaluate(() => document.querySelector("canvas.backdrop")?.dataset.frames)
    await sleep(1200)
    const after = await page.evaluate(() => document.querySelector("canvas.backdrop")?.dataset.frames)
    if (before !== after) report.push(`${viewport.name}: backdrop drew ${after - before} frames at rest`)
    console.log(`${viewport.name}: ${slide + 1} slides`)
  }
  // The map, and a timeline title on hover.
  await page.keyboard.press("o")
  await sleep(400)
  await page.screenshot({ path: path.join(out, "map.png") })
  await page.keyboard.press("Escape")
  const marks = await page.$$(".tl-mark")
  await marks[9].hover()
  await sleep(300)
  await page.screenshot({ path: path.join(out, "hover.png") })

  console.log(report.length === 0 ? "no layout problems found" : report.join("\n"))
  console.log("errors:", JSON.stringify(errors))
  await browser.close()
})()
