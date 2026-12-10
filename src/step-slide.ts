// A code slide told in steps, in one code panel. Every code slide in the deck uses it.
//
// - A fixed comment at the top of the panel says what the code is for. It never changes.
// - A step marked `diff` takes two builds: first the new lines appear under the old ones, with the
//   old lines marked "−" and the new ones "+"; then the old lines are gone. Nothing animates line
//   by line; the panel and the code size are fixed for the whole slide, so nothing shifts.
// - A checklist gives each responsibility a number and a colour. Lines tagged `⟦n⟧` at their end
//   take that colour and badge once the checklist is shown.
// - A strip under the code may show a compiler error or what happens at runtime.
// - Beside the panel, each step may add what the audience can't see in the code.
// - A file step (such as an AGENTS.md) replaces the panel with a copyable card.
// - Log strips under the notes show what the code printed when it ran, each from its own step on.

import { animate } from "animejs"
import { highlightLine } from "./highlight.ts"
import { chips, clearInline, h1, motionFor, rise, slide, type Slide, type StepTone } from "./kit.ts"
import { el, prose, rich } from "./ui.ts"

export interface CodeStep {
  readonly kind: "code"
  /** The chip's label. */
  readonly label: string
  readonly tone: StepTone
  /** The panel's label at this step, such as "Before · better-result". */
  readonly title: string
  /** The code. A line may end in `⟦1⟧` or `⟦2,3⟧`: the checklist items it does. */
  readonly code: string
  /** What the audience can't see in the code: one line, or short bullets. */
  readonly note?: string | ReadonlyArray<string>
  /** A compiler error to show under the code at this step. */
  readonly problem?: string
  /** What happens when the code runs, shown in the same strip under the code. */
  readonly runtime?: string
  /** 1-based lines of `code` to mark as the mistake. */
  readonly warn?: ReadonlyArray<number>
  /** 1-based lines of `code` to mark in the error colour, without striking them out. */
  readonly fail?: ReadonlyArray<number>
  /** 1-based lines of `code` to point at, in the accent colour. */
  readonly mark?: ReadonlyArray<number>
  /** Show this step as an edit of the step before: new lines under old ones, then settle. */
  readonly diff?: boolean
  /** With `diff`, one build: the edit already settled, its new lines marked "+". */
  readonly settled?: boolean
  /** A rewrite: cross-fade the panel. */
  readonly swap?: boolean
  /**
   * Show the checklist from this step on: how many items are done, and which one is being done.
   * `whole` ticks partial items in full, with their plain `detail`.
   */
  readonly checklist?: { readonly done: number; readonly active?: number; readonly whole?: boolean }
  readonly quote?: { readonly text: string; readonly by: string }
}

export interface FileStep {
  readonly kind: "file"
  readonly label: string
  /** The file's name, such as "AGENTS.md". */
  readonly title: string
  readonly text: string
  readonly note?: string
}

export type Step = CodeStep | FileStep

/** What a run printed: a request, then its log lines. Shown from step `from` on. */
export interface LogStrip {
  readonly from: number
  readonly request: string
  readonly lines: ReadonlyArray<{ readonly level: "warn" | "error"; readonly text: string }>
}

interface Row {
  readonly key: string
  readonly text: string
  readonly items: ReadonlyArray<number>
  readonly tone: "" | "add" | "del" | "warn" | "fail" | "mark"
}

interface CodeView {
  readonly kind: "code"
  readonly step: number
  readonly rows: ReadonlyArray<Row>
  readonly swap: boolean
  readonly colours: boolean
}

interface FileView {
  readonly kind: "file"
  readonly step: number
}

type View = CodeView | FileView

const TAG = /\s*⟦([\d,]+)⟧\s*$/u

function parse(code: string): Array<{ text: string; items: number[] }> {
  return code.split("\n").map((line) => {
    const match = TAG.exec(line)
    return match === null ? { text: line, items: [] } : { text: line.slice(0, match.index), items: (match[1] ?? "").split(",").map(Number) }
  })
}

/** Aligns two lists of lines (LCS, ignoring indentation): for each line of `a`, its match in `b` or -1. */
function align(a: ReadonlyArray<string>, b: ReadonlyArray<string>): number[] {
  const left = a.map((line) => line.trim())
  const right = b.map((line) => line.trim())
  const width = right.length + 1
  const table = new Array<number>((left.length + 1) * width).fill(0)
  const at = (i: number, j: number): number => table[i * width + j] ?? 0
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      table[i * width + j] = left[i] === right[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
    }
  }
  const out = left.map(() => -1)
  let i = 0
  let j = 0
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      out[i] = j
      i++
      j++
    } else if (at(i + 1, j) >= at(i, j + 1)) i++
    else j++
  }
  return out
}

/** Room for the code panel, in the slide's pixels. */
const ROOM = { width: 752, height: 478, bar: 37, pad: 26, gutter: 18, badges: 60 }
const CHAR = 0.602
const LINE = 1.5

export function stepSlide(spec: {
  slug: string
  title: string
  group: number
  topic: string
  credit?: string
  heading: string
  /** A comment that heads the panel on every step: what the code is for, in plain words. */
  anchor: string
  /** The file name in the panel's bar. */
  file: string
  /**
   * Numbered responsibilities, each with its own colour. Given as `{ title, detail }`, they show
   * as checkbox cards that tick as each is done. A `partial` item shows "?" in place of its tick;
   * given as text, that text replaces `detail` while the item is partial.
   */
  checks?: ReadonlyArray<string | { readonly title: string; readonly detail: string; readonly partial?: boolean | string }>
  logs?: ReadonlyArray<LogStrip>
  /** Pin the content to the top of the slide, so two slides in a row share one frame. */
  top?: boolean
  /** Show the step chips even for a single step. */
  chip?: boolean
  /** Chips that each span several steps: a chip is current from step `from` until the next chip's. */
  chips?: ReadonlyArray<{ readonly label: string; readonly tone: StepTone; readonly from: number }>
  steps: readonly [CodeStep, ...ReadonlyArray<Step>]
}): Slide {
  // Build the views: one per step, two per diff step.
  let counter = 0
  const fresh = (): string => `l${counter++}`
  const views: View[] = []
  let previous: { rows: Row[]; step: CodeStep } | null = null
  spec.steps.forEach((step, index) => {
    if (step.kind === "file") {
      views.push({ kind: "file", step: index })
      return
    }
    const lines = parse(step.code)
    const warn = new Set(step.warn ?? [])
    const fail = new Set(step.fail ?? [])
    const mark = new Set(step.mark ?? [])
    const colours = step.checklist !== undefined
    const keyed = (keys: ReadonlyArray<string>, tone: (i: number) => Row["tone"]): Row[] =>
      lines.map((line, i) => ({ key: keys[i] ?? fresh(), text: line.text, items: line.items, tone: warn.has(i + 1) ? "warn" : fail.has(i + 1) ? "fail" : mark.has(i + 1) ? "mark" : tone(i) }))
    if (previous === null || step.swap === true) {
      const rows = keyed(lines.map(() => fresh()), () => "")
      views.push({ kind: "code", step: index, rows, swap: previous !== null, colours })
      previous = { rows, step }
      return
    }
    const before = previous.rows
    // Lines match on their text and their first checklist item, so a closing brace of one job
    // never stands in for another job's.
    const map = align(
      before.map((row) => `${row.text.trim()}|${row.items[0] ?? ""}`),
      lines.map((line) => `${line.text.trim()}|${line.items[0] ?? ""}`),
    )
    const keys: string[] = []
    map.forEach((j, i) => {
      if (j !== -1) keys[j] = before[i]?.key ?? fresh()
    })
    for (let j = 0; j < lines.length; j++) keys[j] ??= fresh()
    const kept = new Set(map.filter((j) => j !== -1))
    if (step.diff === true) {
      // (a) Old lines stay, marked removed; new lines open underneath the ones they replace.
      const merged: Row[] = []
      let next = 0
      const flushAdds = (until: number) => {
        while (next < until) {
          const line = lines[next]
          if (line !== undefined && !kept.has(next)) merged.push({ key: keys[next] ?? fresh(), text: line.text, items: line.items, tone: "add" })
          next++
        }
      }
      before.forEach((row, i) => {
        const j = map[i] ?? -1
        if (j === -1) {
          merged.push({ ...row, tone: "del" })
          return
        }
        flushAdds(j)
        next = j + 1
        // A kept line shows its old text until the edit settles.
        merged.push({ ...row, items: lines[j]?.items ?? row.items, tone: "" })
      })
      flushAdds(lines.length)
      const settled = keyed(keys, (i) => (kept.has(i) ? "" : "add"))
      if (step.settled !== true) views.push({ kind: "code", step: index, rows: underneath(merged), swap: false, colours })
      views.push({ kind: "code", step: index, rows: settled, swap: false, colours })
      previous = { rows: settled.map((row) => ({ ...row, tone: "" as const })), step }
      return
    }
    const rows = keyed(keys, () => "")
    views.push({ kind: "code", step: index, rows, swap: false, colours })
    previous = { rows, step }
  })

  const codeViews = views.filter((view): view is CodeView => view.kind === "code")
  const anchorRow: Row = { key: "anchor", text: spec.anchor, items: [], tone: "" }
  const hasChecks = spec.checks !== undefined
  const widest = Math.max(spec.anchor.length, ...codeViews.flatMap((view) => view.rows.map((row) => row.text.length)))
  const tallest = Math.max(...codeViews.map((view) => view.rows.length)) + 1
  const room = ROOM.width - 42 - ROOM.gutter - (hasChecks ? ROOM.badges : 0)
  const hasProblems = codeViews.some((view) => {
    const step = spec.steps[view.step]
    return step?.kind === "code" && (step.problem !== undefined || step.runtime !== undefined)
  })
  const size = Math.max(11.5, Math.min(16.5, room / (widest * CHAR), (ROOM.height - ROOM.bar - ROOM.pad - (hasProblems ? 46 : 0)) / (tallest * LINE)))
  const lineHeight = size * LINE

  // The panel.
  const label = el("b", { class: "code-label" })
  const pre = el("div", { class: "code-pre", style: `min-height: ${(tallest * lineHeight + ROOM.pad).toFixed(1)}px` })
  const problem = hasProblems ? el("div", { class: "code-problem is-empty" }) : null
  const panel = el("figure", { class: `code-panel step-panel${hasChecks ? " has-badges" : ""}` }, [
    el("figcaption", { class: "code-bar" }, [label, el("span", { class: "code-file", text: spec.file })]),
    pre,
    problem,
  ])

  // The column beside it, one view per step.
  const asides = spec.steps.map((step) => {
    if (step.kind === "file") return el("div", { class: "step-aside-view" })
    const parts: HTMLElement[] = []
    if (typeof step.note === "string") parts.push(el("p", { class: "step-note" }, prose(step.note)))
    else if (step.note !== undefined) parts.push(el("ul", { class: "step-bullets" }, step.note.map((text) => el("li", {}, rich(text)))))
    if (spec.checks !== undefined && step.checklist !== undefined) {
      const { done, active, whole } = step.checklist
      const state = (n: number): string => `item-${n + 1}${n < done ? " is-done" : ""}${active === n + 1 ? " is-active" : ""}`
      parts.push(
        el(
          "ol",
          { class: `checklist${spec.checks.some((check) => typeof check !== "string") ? " is-cards" : ""}` },
          spec.checks.map((check, n) => {
            if (typeof check === "string") {
              return el("li", { class: state(n) }, [
                el("span", { class: "check-badge", text: String(n + 1) }),
                el("span", { class: "check-text" }, rich(check)),
                n < done ? el("span", { class: "check-tick", text: "✓" }) : null,
              ])
            }
            const partial = check.partial !== undefined && check.partial !== false && whole !== true
            return el("li", { class: `${state(n)}${partial ? " is-partial" : ""}` }, [
              partial && n < done
                ? el("span", { class: "check-box", text: "?" })
                : el("span", { class: "check-box", html: '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 6.3L4.7 9L10 3.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg>' }),
              el("span", { class: "check-num", text: String(n + 1).padStart(2, "0") }),
              el("span", { class: "check-title", text: check.title }),
              el("span", { class: "check-detail" }, rich(partial && typeof check.partial === "string" ? check.partial : check.detail)),
            ])
          }),
        ),
      )
    }
    if (step.quote !== undefined) {
      parts.push(el("blockquote", { class: "step-quote" }, prose(`“${step.quote.text}”`)), el("p", { class: "step-quote-by", text: `— ${step.quote.by}` }))
    }
    return el("div", { class: "step-aside-view is-off" }, parts)
  })
  const logs = (spec.logs ?? []).map((strip) =>
    el("div", { class: "log-strip is-off" }, [
      el("div", { class: "log-request", text: strip.request }),
      ...strip.lines.map((line) => el("div", { class: `log-line is-${line.level}` }, [el("b", { text: line.level.toUpperCase() }), el("span", { text: line.text })])),
    ]),
  )
  const aside = el("div", { class: "step-aside" }, [...asides, logs.length === 0 ? null : el("div", { class: "step-logs" }, logs)])
  const main = el("div", { class: "step-main", style: `--code-size: ${size.toFixed(2)}px; --line-h: ${lineHeight.toFixed(2)}px` }, [panel, aside])
  const files = spec.steps.map((step) => (step.kind === "file" ? fileCard(step) : null))
  const stage = el("div", { class: "stage-area" }, [main, ...files.filter((node): node is HTMLElement => node !== null)])
  const chipRow =
    spec.chips !== undefined ? chips(spec.chips) : spec.steps.length > 1 || spec.chip === true ? chips(spec.steps.map((step) => ({ label: step.label, tone: step.kind === "file" ? "prompt" : step.tone }))) : null
  const chipAt = (step: number): number => (spec.chips === undefined ? step : spec.chips.reduce((at, chip, i) => (chip.from <= step ? i : at), 0))

  // Every build is drawn in place: the diff colours and gutters show the change, so no line moves
  // on its own. Only a rewrite (`swap`) cross-fades the code.
  let lastView = -1
  // Badges go on the first line of each run of lines that do the same jobs.
  const runKey = (row: Row | undefined): string => (row === undefined ? "" : `${row.items.join(",")}|${row.tone === "del" ? "del" : ""}`)
  const line = (row: Row, colours: boolean, previous: Row | undefined): HTMLElement => {
    const items = colours ? row.items : []
    const badges = runKey(previous) === runKey(row) ? [] : items
    const classes = ["code-line", row.key === "anchor" ? "is-anchor" : "", row.tone === "" ? "" : `is-marked tone-${row.tone}`, items.length > 0 ? `has-item item-${items[0]}` : ""]
    return el("div", { class: classes.filter(Boolean).join(" ") }, [
      el("span", { class: "code-gutter", text: row.tone === "add" ? "+" : row.tone === "del" ? "−" : "" }),
      el("code", { html: row.text === "" ? "\u200b" : highlightLine(row.text) }),
      el("span", { class: "line-badges" }, badges.map((n) => el("i", { class: `item-${n}`, text: String(n) }))),
    ])
  }

  function render(view: CodeView, animated: boolean): void {
    const rows = [anchorRow, ...view.rows]
    const step = spec.steps[view.step]
    label.textContent = step?.kind === "code" ? step.title : ""
    pre.replaceChildren(...rows.map((row, i) => line(row, view.colours, rows[i - 1])))
    if (problem !== null) {
      const error = step?.kind === "code" ? step.problem : undefined
      const runtime = step?.kind === "code" ? step.runtime : undefined
      const text = error ?? runtime
      problem.classList.toggle("is-empty", text === undefined)
      problem.classList.toggle("is-runtime", error === undefined && runtime !== undefined)
      problem.replaceChildren(...(text === undefined ? [] : [el("span", { class: "lsp-error", text: error === undefined ? "runtime" : "error" }), el("span", { class: "problem-text" }, rich(text))]))
    }
    clearInline(pre)
    if (animated && view.swap) {
      pre.style.opacity = "0"
      motionFor(result.panel).add(animate(pre, { opacity: [0, 1], duration: 360, ease: "outCubic", onComplete: () => clearInline(pre) }))
    }
  }

  const result = slide(
    {
      slug: spec.slug,
      title: spec.title,
      group: spec.group,
      kind: `code steps${spec.top === true ? " is-top" : ""}`,
      topic: spec.topic,
      ...(spec.credit === undefined ? {} : { credit: spec.credit }),
      steps: views.length - 1,
      ...(chipRow === null ? {} : { headRight: chipRow.node }),
      quiet: true,
      onStep(index, animated) {
        const motion = motionFor(result.panel)
        const view = views[index] ?? views[0]
        if (view === undefined) return
        chipRow?.show(chipAt(view.step))
        const fromView = views[lastView]
        const stepChanged = fromView === undefined || fromView.step !== view.step
        lastView = index
        const file = view.kind === "file" ? (files[view.step] ?? null) : null
        main.classList.toggle("is-off", file !== null)
        for (const node of files) node?.classList.toggle("is-off", node !== file)
        asides.forEach((node, i) => node.classList.toggle("is-off", i !== view.step))
        logs.forEach((node, i) => {
          const shown = view.step >= (spec.logs?.[i]?.from ?? 0)
          const was = !node.classList.contains("is-off")
          clearInline(node)
          node.classList.toggle("is-off", !shown)
          if (animated && shown && !was) {
            node.style.opacity = "0"
            motion.add(animate(node, { opacity: [0, 1], duration: 300, ease: "outCubic", onComplete: () => clearInline(node) }))
          }
        })
        if (view.kind === "code") render(view, animated && fromView?.kind === "code")
        if (!animated || !stepChanged) return
        const entering = file ?? asides[view.step]
        if (entering !== undefined) {
          entering.style.opacity = "0"
          motion.add(animate(entering, { opacity: [0, 1], duration: 300, delay: file === null ? 80 : 0, ease: "outCubic", onComplete: () => clearInline(entering) }))
        }
        if (file === null && fromView?.kind === "file") {
          main.style.opacity = "0"
          motion.add(animate(main, { opacity: [0, 1], duration: 280, ease: "outCubic", onComplete: () => clearInline(main) }))
        }
      },
    },
    [h1(spec.heading), rise(stage)],
  )
  result.setStep(0, false)
  return result
}

/** Moves each run of added lines to sit right under the run of removed lines just before it. */
function underneath(rows: ReadonlyArray<Row>): Row[] {
  const out: Row[] = []
  let i = 0
  while (i < rows.length) {
    const row = rows[i]
    if (row === undefined) break
    if (row.tone !== "del" && row.tone !== "add") {
      out.push(row)
      i++
      continue
    }
    const dels: Row[] = []
    const adds: Row[] = []
    while (i < rows.length && (rows[i]?.tone === "del" || rows[i]?.tone === "add")) {
      const r = rows[i] as Row
      ;(r.tone === "del" ? dels : adds).push(r)
      i++
    }
    out.push(...dels, ...adds)
  }
  return out
}

function fileCard(step: FileStep): HTMLElement {
  const button = el("button", { class: "copy", type: "button", text: "Copy" })
  button.addEventListener("click", () => {
    void navigator.clipboard?.writeText(step.text).then(() => {
      button.textContent = "Copied"
    })
  })
  const lines = step.text.split("\n").filter((line) => line !== "").map((line) => {
    const heading = /^#+\s/u.test(line)
    return el("div", { class: `file-line${heading ? " is-heading" : ""}` }, rich(line))
  })
  return el("div", { class: "file-view is-off" }, [
    el("div", { class: "file-card" }, [el("div", { class: "file-head" }, [el("span", { class: "file-name", text: step.title }), el("span", { class: "head-gap" }), button]), el("div", { class: "file-body" }, lines)]),
    step.note === undefined ? null : el("p", { class: "file-note" }, prose(step.note)),
  ])
}
