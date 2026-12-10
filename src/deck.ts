// The deck: it puts the slides on the page as plain DOM, one shown at a time, and owns moving
// between them (the keys, a swipe, the timeline, the map) and the backdrop behind them.
//
// Ported from Maximo Guk's slide deck, without the comments and the export.
// What is added here: builds (an arrow steps through a slide's builds before it leaves it) and
// deep links by slug (#slug).
//
// Moving to another slide is small on purpose. The slide leaving eases back to 96% of its size
// and fades as it moves aside; the one arriving comes forward from the other side, and its parts
// rise in one after another. Between two groups the new group's colour also comes across behind
// the slides, and the backdrop's lit part hands over. Nothing rotates, nothing is zoomed
// through, no element moves further than `SHIFT` of the viewport's width, and all of it is over
// in `TRANSITION_MS`. Under reduced motion it is a cut.

import { animate, type JSAnimation, stagger } from "animejs"
import { createBackdrop } from "./backdrop.ts"
import { GROUPS, type Slide } from "./kit.ts"
import { el, icon } from "./ui.ts"

const ICONS = {
  previous: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  map: '<rect x="3.5" y="4" width="7" height="7" rx="1.5"/><rect x="13.5" y="4" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
}

/** How long a change of slide takes, in milliseconds: everything it moves is at rest by then. */
export const TRANSITION_MS = 520
const SHIFT = { share: 0.04, most: 56 }
const BACK = 0.96
const CONTROLS = 66
const MARGIN = { side: 24, top: 20 }

export interface PanelFit {
  designWidth: number
  designHeight: number
  zoom: number
  width: number
  height: number
  top: number
}

/** The wide panel, 1280 across, zoomed to fit the viewport and never shown above 150%. */
export function panelLayout(viewportWidth: number, viewportHeight: number): PanelFit {
  const roomWidth = Math.max(1, viewportWidth - MARGIN.side * 2)
  const roomHeight = Math.max(1, viewportHeight - CONTROLS - MARGIN.top)
  const designWidth = 1280
  const designHeight = Math.round(Math.max(640, Math.min(800, (designWidth * roomHeight) / roomWidth)))
  const zoom = Math.min(roomWidth / designWidth, roomHeight / designHeight, 1.5)
  const height = designHeight * zoom
  return { designWidth, designHeight, zoom, width: designWidth * zoom, height, top: MARGIN.top + (roomHeight - height) / 2 }
}

export function mountDeck(slides: ReadonlyArray<Slide>): void {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches
  const motion = !reducedMotion
  const last = slides.length - 1
  const fromHash = () => {
    const slug = decodeURIComponent(location.hash.slice(1))
    const found = slides.findIndex((slide) => slide.slug === slug)
    return found === -1 ? 0 : found
  }
  let index = fromHash()
  let mapOpen = false
  const seen = new Set([index])
  const slideAt = (i: number): Slide => {
    const found = slides[i]
    if (found === undefined) throw new Error(`There is no slide ${i}`)
    return found
  }
  const colorOf = (slide: Slide) => GROUPS[slide.group]?.color ?? "#f6821f"

  // ── The page ──────────────────────────────────────────────────────────────────────────
  const tint = el("div", { class: "tint" })
  const tintNext = el("div", { class: "tint next" })
  const frame = el("div", { class: "frame" }, slides.map((slide) => slide.panel))
  const stage = el("div", { class: "stage" }, frame)
  const mapGrid = el("div", { class: "map-grid" })
  const map = el("div", { class: "map", role: "dialog", "aria-label": "Every slide, by group" }, mapGrid)
  const root = el("div", { class: "deck", role: "region", "aria-label": `Effect at Cloudflare, in ${slides.length} slides` }, [tint, tintNext, stage, map])
  document.body.append(root)
  const backdrop = createBackdrop(root, GROUPS.map(({ color, lit }) => ({ color, lit })))

  // ── The controls ──────────────────────────────────────────────────────────────────────
  const navButton = (label: string, paths: string, onclick: () => void) =>
    el("button", { class: "nav-btn", type: "button", title: label, "aria-label": label, html: icon(paths), onclick })
  const previous = navButton("Back (←)", ICONS.previous, () => advance(-1))
  const next = navButton("On (→)", ICONS.next, () => advance(1))
  const mapButton = navButton("Every slide (O)", ICONS.map, () => (mapOpen ? closeMap() : openMap()))

  const marks: HTMLButtonElement[] = []
  const mapSections: { size: number; node: HTMLElement }[] = []
  const mapButtons: HTMLButtonElement[] = []
  const timelineGroups = GROUPS.map((group, g) => {
    const members = slides.map((slide, i) => ({ slide, i })).filter(({ slide }) => slide.group === g)
    const firstIndex = members[0]?.i ?? 0
    const groupMarks = members.map(({ slide, i }) => {
      const label = `${i + 1}. ${slide.title}`
      const edge = i < 3 ? " first" : i > last - 3 ? " last" : ""
      const mark = el("button", { class: `tl-mark${edge}`, type: "button", "data-title": label, "aria-label": `Slide ${label}`, onclick: () => go(i, "start") }, el("i"))
      marks[i] = mark
      mapButtons[i] = el("button", { type: "button", "aria-label": `Slide ${label}`, onclick: () => go(i, "start") }, [el("b", { text: String(i + 1) }), slide.title])
      return mark
    })
    mapSections.push({ size: members.length + 1, node: el("section", { class: "map-group", style: `--c: ${group.color}` }, [el("h2", { text: group.name }), ...members.map(({ i }) => mapButtons[i] ?? null)]) })
    const place = g === 0 ? "first-group" : g === GROUPS.length - 1 ? "last-group" : (firstIndex + members.length / 2) / slides.length < 0.5 ? "early" : "late"
    return el("div", { class: `tl-group ${place}`, style: `--c: ${group.color}; --n: ${members.length}` }, [
      el("span", { class: "tl-name", text: group.short }),
      el("div", { class: "tl-marks" }, groupMarks),
    ])
  })
  // The map's groups in four columns, in order: a column holds groups until it has more than three slides; the last group joins the column before it.
  let column = el("div", { class: "map-column" })
  let filled = 0
  for (const [index, { size, node }] of mapSections.entries()) {
    if (filled > 4 && index < mapSections.length - 1) {
      filled = 0
      mapGrid.append(column)
      column = el("div", { class: "map-column" })
    }
    column.append(node)
    filled += size
  }
  mapGrid.append(column)
  const timeline = el("nav", { class: "timeline", "aria-label": "Slides" }, timelineGroups)
  root.append(el("div", { class: "hud" }, el("div", { class: "hud-inner" }, [previous, timeline, next, el("span", { class: "hud-gap" }), mapButton])))

  // ── Where the deck is ─────────────────────────────────────────────────────────────────
  function showPlace(): void {
    const slide = slideAt(index)
    root.style.setProperty("--tint", colorOf(slide))
    root.classList.toggle("map-open", mapOpen)
    map.inert = !mapOpen
    frame.inert = mapOpen
    slides.forEach((other, i) => {
      other.panel.inert = i !== index
      marks[i]?.setAttribute("aria-current", String(i === index))
      marks[i]?.classList.toggle("seen", seen.has(i))
      mapButtons[i]?.setAttribute("aria-current", String(i === index))
    })
    previous.disabled = index === 0 && slide.step === 0
    next.disabled = index === last && slide.step === slide.steps
    mapButton.setAttribute("aria-pressed", String(mapOpen))
    timelineGroups.forEach((element, g) => element.classList.toggle("current", g === slide.group))
    // For whoever checks the deck: which slide, and which of its builds.
    for (const target of [root, document.documentElement]) {
      target.dataset.slide = slide.slug
      target.dataset.step = String(slide.step)
      target.dataset.steps = String(slide.steps)
    }
    const hash = `#${slide.slug}`
    if (location.hash !== hash) history.replaceState(null, "", hash)
  }

  // ── Moving between slides ─────────────────────────────────────────────────────────────
  let zoom = 1
  let running: JSAnimation[] = []
  let settleTimer = 0
  let settle: (() => void) | undefined

  function finish(): void {
    clearTimeout(settleTimer)
    for (const animation of running.splice(0)) animation.cancel()
    settle?.()
    settle = undefined
  }

  const partsOf = (slide: Slide) => [...slide.panel.querySelectorAll<HTMLElement>("[data-rise]")]
  function clear(nodes: HTMLElement[]): void {
    for (const node of nodes) {
      node.style.opacity = ""
      node.style.transform = ""
    }
  }

  function rise(parts: HTMLElement[], start: number): void {
    if (parts.length === 0) return
    for (const part of parts) part.style.opacity = "0"
    const between = parts.length > 1 ? Math.min(40, 130 / (parts.length - 1)) : 0
    running.push(animate(parts, { opacity: [0, 1], translateY: [10, 0], duration: 240, delay: stagger(between, { start }), ease: "outCubic" }))
  }

  function change(from: number, to: number, cut: boolean): void {
    finish()
    const leaving = slideAt(from)
    const arriving = slideAt(to)
    const direction = Math.sign(to - from)
    const color = colorOf(arriving)
    arriving.panel.hidden = false
    if (cut) {
      leaving.panel.hidden = true
      tint.style.setProperty("--tint", color)
      backdrop?.show(arriving.group, { direction: 0, animate: false, quiet: arriving.quiet })
      return
    }
    const parts = partsOf(arriving)
    const shift = Math.min(stage.clientWidth * SHIFT.share, SHIFT.most) / zoom
    arriving.panel.style.opacity = "0"
    running.push(
      animate(leaving.panel, { opacity: [1, 0], translateX: [0, -direction * shift], scale: [1, BACK], duration: 220, ease: "inQuad" }),
      animate(arriving.panel, { opacity: [0, 1], translateX: [direction * shift, 0], scale: [BACK, 1], duration: 380, delay: 90, ease: "outCubic" }),
    )
    rise(parts, 150)
    backdrop?.show(arriving.group, { direction, animate: true, quiet: arriving.quiet })
    if (leaving.group !== arriving.group) {
      tintNext.style.setProperty("--tint", color)
      tintNext.style.setProperty("--sweep-angle", direction > 0 ? "270deg" : "90deg")
      const sweep = { across: 0 }
      running.push(
        animate(sweep, {
          across: 1,
          duration: TRANSITION_MS - 40,
          ease: "inOutQuad",
          onUpdate: () => tintNext.style.setProperty("--sweep", sweep.across.toFixed(3)),
        }),
      )
    }
    settle = () => {
      leaving.panel.hidden = true
      clear([leaving.panel, arriving.panel, ...parts])
      tint.style.setProperty("--tint", color)
      tintNext.style.setProperty("--sweep", "0")
    }
    settleTimer = window.setTimeout(finish, TRANSITION_MS)
  }

  /** Goes to slide `to`, at its first build or its last. */
  function go(to: number, at: "start" | "end", cut = !motion): void {
    const target = Math.max(0, Math.min(last, to))
    const from = index
    mapOpen = false
    index = target
    seen.add(index)
    const slide = slideAt(index)
    if (target !== from || at === "start") slide.setStep(at === "end" ? slide.steps : 0, false)
    showPlace()
    if (target === from) return
    change(from, target, cut)
    slide.enter?.(!cut)
  }

  /** One build on or back; past a slide's first or last build, the next or previous slide. */
  function advance(by: number): void {
    const slide = slideAt(index)
    if (mapOpen) {
      go(index + by, by < 0 ? "end" : "start", true)
      mapOpen = true
      showPlace()
      return
    }
    if (by > 0 && slide.step < slide.steps) {
      slide.setStep(slide.step + 1, motion)
      showPlace()
    } else if (by < 0 && slide.step > 0) {
      slide.setStep(slide.step - 1, motion)
      showPlace()
    } else if (index + by >= 0 && index + by <= last) {
      go(index + by, by < 0 ? "end" : "start")
    }
  }

  function openMap(): void {
    mapOpen = true
    showPlace()
  }
  function closeMap(): void {
    mapOpen = false
    showPlace()
  }

  // ── The viewport ──────────────────────────────────────────────────────────────────────
  function fit(): void {
    const width = root.clientWidth
    const height = root.clientHeight
    if (!width || !height) return
    const layout = panelLayout(width, height)
    zoom = layout.zoom
    const set = (name: string, value: string) => root.style.setProperty(name, value)
    set("--panel-w", `${layout.designWidth}px`)
    set("--panel-h", `${layout.designHeight}px`)
    set("--panel-zoom", String(layout.zoom))
    set("--station-w", `${layout.width}px`)
    set("--station-h", `${layout.height}px`)
    set("--frame-left", `${(width - layout.width) / 2}px`)
    set("--frame-top", `${layout.top}px`)
    backdrop?.resize(width, height)
  }
  new ResizeObserver(fit).observe(root)

  // ── Keys, swipes and links ────────────────────────────────────────────────────────────
  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const { key, target } = event
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/u.test(target.tagName))) return
    const onControl = target instanceof Element && target.closest("button, a") !== null
    if (onControl && (key === " " || key === "Enter")) return
    if (event.shiftKey && key.startsWith("Arrow")) return
    if (key === "ArrowRight" || key === "ArrowDown" || key === "PageDown" || (key === " " && !event.shiftKey)) advance(1)
    else if (key === "ArrowLeft" || key === "ArrowUp" || key === "PageUp" || key === "Backspace" || key === " ") advance(-1)
    else if (key === "Home") go(0, "start")
    else if (key === "End") go(last, "start")
    else if (key === "o" || key === "O" || key === "m" || key === "M") mapOpen ? closeMap() : openMap()
    else if (key === "f" || key === "F") void (document.fullscreenElement === null ? document.documentElement.requestFullscreen() : document.exitFullscreen())
    else if (key === "Enter" || key === "Escape") {
      if (mapOpen) closeMap()
      else return
    } else if (/^[1-9]$/u.test(key) && Number(key) <= slides.length) go(Number(key) - 1, "start")
    else return
    event.preventDefault()
  })

  let touch: { id: number; x: number; y: number; at: number } | undefined
  stage.style.touchAction = "pan-y"
  stage.addEventListener("pointerdown", (event) => {
    touch = event.pointerType === "mouse" ? undefined : { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp }
  })
  stage.addEventListener("pointercancel", () => {
    touch = undefined
  })
  stage.addEventListener("pointerup", (event) => {
    if (!touch || touch.id !== event.pointerId) return
    const dx = event.clientX - touch.x
    const dy = event.clientY - touch.y
    const quick = event.timeStamp - touch.at < 700
    touch = undefined
    if (quick && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) advance(dx < 0 ? 1 : -1)
  })

  window.addEventListener("hashchange", () => {
    const target = fromHash()
    if (target !== index) go(target, "start")
  })

  slides.forEach((slide, i) => {
    slide.panel.hidden = i !== index
  })
  const first = slideAt(index)
  tint.style.setProperty("--tint", colorOf(first))
  fit()
  showPlace()
  backdrop?.show(first.group, { direction: 0, animate: false, quiet: first.quiet })
  if (motion) {
    const parts = partsOf(first)
    rise(parts, 80)
    settle = () => clear(parts)
    settleTimer = window.setTimeout(finish, TRANSITION_MS)
  }
  first.enter?.(motion)
}
