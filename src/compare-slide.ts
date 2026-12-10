// Before and After side by side, both fully visible on every build. Each build lights one
// conversion in both panels: the lines tagged `⟦n⟧` in Before and their replacement in After, in
// that number's colour. Other lines dim; nothing moves. A line may do several jobs (`⟦2,3,4⟧`): it
// takes the colour of whichever of them is lit. The `bug` tag marks defects, in red. A build may
// show Before alone, to name its problem first: After keeps its room, hidden, until a later build.
// Under the panels, a build shows ✅/❌ marks (`marks`) instead of prose.

import { animate } from "animejs"
import { highlightLine } from "./highlight.ts"
import { chips, clearInline, h1, motionFor, rise, slide, type Slide, type StepTone } from "./kit.ts"
import { el, prose, rich } from "./ui.ts"
import "./css/shines.css"

const TAG = /\s*⟦([\w,]+)⟧\s*$/u
const CHAR = 0.602
const LINE = 1.5
/** Room for both panels, in the slide's pixels. */
const ROOM = { width: 1124, height: 412, gap: 16, bar: 37, pad: 26, side: 42, badges: 30 }

interface Side {
  readonly title: string
  readonly file: string
  readonly code: string
}

export interface CompareBuild {
  readonly label: string
  readonly tone: StepTone
  /** The tag to light, or none. */
  readonly lit?: string
  /** A numbered heading for the lit conversion. */
  readonly check?: string
  readonly note?: string
  /** ✅/❌ lines, each starting with its mark. */
  readonly marks?: ReadonlyArray<string>
  /** Show Before alone. After keeps its room. */
  readonly solo?: boolean
}

/** A tag's badge: its number, or "!" for the `bug` tag. */
const badge = (tag: string): string => (tag === "bug" ? "!" : tag)

/** ✅/❌ lines, each starting with its mark, as a list whose marks take their colour. */
export function markList(marks: ReadonlyArray<string>): HTMLElement {
  return el(
    "ul",
    { class: "marks" },
    marks.map((text) => {
      const [mark = ""] = text
      return el("li", { class: mark === "❌" ? "is-no" : "is-yes" }, [el("span", { class: "mark", text: mark }), el("span", {}, rich(text.slice(mark.length).trim()))])
    }),
  )
}

function parse(code: string): Array<{ text: string; tag: string }> {
  return code.split("\n").map((line) => {
    const match = TAG.exec(line)
    return match === null ? { text: line, tag: "" } : { text: line.slice(0, match.index), tag: match[1] ?? "" }
  })
}

export function compareSlide(spec: {
  slug: string
  title: string
  group: number
  topic: string
  heading: string
  before: Side
  after: Side
  builds: readonly [CompareBuild, ...ReadonlyArray<CompareBuild>]
}): Slide {
  const sides = [spec.before, spec.after].map((side) => ({ side, lines: parse(side.code) }))
  const widths = sides.map(({ lines }) => Math.max(...lines.map((line) => line.text.length)))
  const tallest = Math.max(...sides.map(({ lines }) => lines.length))
  const chars = widths.reduce((sum, width) => sum + width, 0)
  const room = ROOM.width - ROOM.gap - 2 * (ROOM.side + ROOM.badges)
  const size = Math.max(11.5, Math.min(16, room / (chars * CHAR), (ROOM.height - ROOM.bar - ROOM.pad) / (tallest * LINE)))

  const rows: HTMLElement[][] = []
  const panels = sides.map(({ side, lines }, s) => {
    rows[s] = lines.map((line, i) => {
      const tags = line.tag === "" ? [] : line.tag.split(",")
      const first = tags.length > 0 && lines[i - 1]?.tag !== line.tag
      const row = el("div", { class: `code-line${tags.map((tag) => ` tag-${tag}`).join("")}` }, [
        el("code", { html: line.text === "" ? "\u200b" : highlightLine(line.text) }),
        el("span", { class: "line-badges" }, first ? tags.map((tag) => el("i", { class: `item-${tag}`, text: badge(tag) })) : []),
      ])
      row.dataset.tags = line.tag
      return row
    })
    return el("figure", { class: `code-panel compare-panel is-${s === 0 ? "before" : "after"}` }, [
      el("figcaption", { class: "code-bar" }, [el("b", { class: "code-label" }, rich(side.title)), el("span", { class: "code-file", text: side.file })]),
      el("div", { class: "code-pre" }, rows[s]),
    ])
  })
  const grid = el("div", { class: "compare-grid", style: `--code-size: ${size.toFixed(2)}px; --line-h: ${(size * LINE).toFixed(2)}px; grid-template-columns: ${widths.map((w) => `minmax(0, ${w}fr)`).join(" ")}` }, panels)

  const notes = spec.builds.map((build) =>
    el("div", { class: "compare-note is-off" }, [
      build.check === undefined || build.lit === undefined ? null : el("p", { class: `compare-check item-${build.lit}` }, [el("span", { class: "check-badge", text: badge(build.lit) }), el("span", {}, rich(build.check))]),
      build.note === undefined ? null : el("p", { class: "step-note" }, prose(build.note)),
      build.marks === undefined ? null : markList(build.marks),
    ]),
  )
  const chipRow = chips(spec.builds.map(({ label, tone }) => ({ label, tone })))

  const result = slide(
    {
      slug: spec.slug,
      title: spec.title,
      group: spec.group,
      kind: "code compare",
      topic: spec.topic,
      steps: spec.builds.length - 1,
      headRight: chipRow.node,
      quiet: true,
      onStep(index, animated) {
        chipRow.show(index)
        const after = panels[1]
        const solo = spec.builds[index]?.solo === true
        const waited = after?.classList.contains("is-waiting") === true
        if (after !== undefined) {
          clearInline(after)
          after.classList.toggle("is-waiting", solo)
          if (animated && waited && !solo) {
            after.style.opacity = "0"
            motionFor(result.panel).add(animate(after, { opacity: [0, 1], duration: 320, ease: "outCubic", onComplete: () => clearInline(after) }))
          }
        }
        const lit = spec.builds[index]?.lit
        grid.classList.toggle("is-lit", lit !== undefined)
        for (const side of rows) {
          for (const row of side) {
            const on = lit !== undefined && (row.dataset.tags ?? "").split(",").includes(lit)
            row.classList.toggle("is-lit", on)
            row.style.setProperty("--item", on ? `var(--i${lit})` : "")
          }
        }
        notes.forEach((node, i) => {
          clearInline(node)
          node.classList.toggle("is-off", i !== index)
        })
        const shown = notes[index]
        if (!animated || shown === undefined) return
        shown.style.opacity = "0"
        motionFor(result.panel).add(animate(shown, { opacity: [0, 1], duration: 260, ease: "outCubic", onComplete: () => clearInline(shown) }))
      },
    },
    [h1(spec.heading), rise(el("div", { class: "compare-stage" }, [grid, el("div", { class: "compare-notes" }, notes)]))],
  )
  result.setStep(0, false)
  return result
}
