// Five user fetches; user 3 answers 502. Two measured runs (see NOTES.md), played back on arrival:
// - `Promise.all` starts all five and rejects at the 502, but nothing aborts the other four: they
//   run on to their 200s.
// - `Effect.forEach(…, { concurrency: 3 })` starts three. At the 502 it interrupts the other two,
//   and `HttpClient` aborts their requests; users 4 and 5 never start. The hatched work after the
//   cut is how long the test server would have held each aborted request.

import { animate } from "animejs"
import type { Motion } from "./kit.ts"
import { svg } from "./trace-waterfall.ts"
import { el, rich } from "./ui.ts"
import "./css/shines.css"

interface Lane {
  readonly id: number
  readonly start: number
  /** When it ended: its response, its abort, or for user 3, its 502. */
  readonly end: number
  /** How long the server would have held it. */
  readonly planned: number
  readonly failed?: boolean
  /** Never started: the run failed while it waited for a slot. */
  readonly skipped?: boolean
}

interface Run {
  readonly title: string
  readonly parent: string
  /** Aborted: the others stop at `exit`. Wasted: they run on to their own end. */
  readonly kind: "aborted" | "wasted"
  readonly lanes: ReadonlyArray<Lane>
  /** When user 3's 502 failed the parent. */
  readonly fail: number
  /** When the last bar stops. */
  readonly exit: number
  readonly done: string
  /** The failed lane's error. */
  readonly error: string
  readonly caption: string
  readonly legend: string
  readonly label: string
  readonly duration: number
}

export const promiseAllRun: Run = {
  title: "Promise.all",
  parent: "all",
  kind: "wasted",
  lanes: [
    { id: 1, start: 1, end: 321, planned: 321 },
    { id: 2, start: 1, end: 262, planned: 262 },
    { id: 3, start: 1, end: 181, planned: 181, failed: true },
    { id: 4, start: 1, end: 403, planned: 403 },
    { id: 5, start: 1, end: 353, planned: 353 },
  ],
  fail: 182,
  exit: 403,
  done: "rejected at 182ms · last 200 at 403ms",
  error: "502 HttpError",
  caption: "Measured · Node `fetch`, local server",
  legend: "ran on after the reject",
  label: "Five requests start together. At 182 ms user 3 fails with a 502 and Promise.all rejects, but the other four requests keep running to completion, the last at 403 ms.",
  duration: 2600,
}

export const forEachRun: Run = {
  title: "Effect.forEach · concurrency: 3",
  parent: "forEach",
  kind: "aborted",
  lanes: [
    { id: 1, start: 1, end: 183, planned: 320 },
    { id: 2, start: 1, end: 183, planned: 260 },
    { id: 3, start: 1, end: 182, planned: 182, failed: true },
    { id: 4, start: 183, end: 183, planned: 0, skipped: true },
    { id: 5, start: 183, end: 183, planned: 0, skipped: true },
  ],
  fail: 182,
  exit: 183,
  done: "exit after 183ms",
  error: "502 HttpClientError",
  caption: "Measured · `HttpClient`, local server",
  legend: "work never done",
  label: "Three requests start. At 182 ms user 3 fails with a 502; the other two requests are aborted at once, and users 4 and 5 are never requested.",
  duration: 1700,
}

const W = 540
const X0 = 84
const K = 1.06
const TOP = 74
const ROW = 46
const ROWS = 6
const BOTTOM = TOP + ROWS * ROW
const H = BOTTOM + 8
const x = (ms: number) => X0 + ms * K
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export interface CancelDiagram {
  readonly node: HTMLElement
  play(animated: boolean, motion: Motion): void
}

export function cancelDiagram(run: Run): CancelDiagram {
  const { fail: FAIL, exit: EXIT, kind } = run
  const wasted = kind === "wasted"
  const clock = svg("tspan", { class: "cx-strong" })
  const ticks = [0, 100, 200, 300, 400]
  const parentY = TOP + ROW / 2
  const parentEnd = wasted ? FAIL : EXIT
  const parent = svg("rect", { class: "cx-bar is-parent", x: x(0), y: parentY - 10, width: 0, height: 20, rx: 3 })
  const parentLabel = svg("text", { class: "cx-lane is-parent", x: 8, y: parentY + 4.5, text: run.parent })
  const parentAfter = wasted ? svg("g", { class: "cx-after" }, [svg("text", { class: "cx-err-text", x: x(FAIL) + 10, y: parentY + 4.5, text: "rejects" })]) : null
  const cut = svg("g", { class: "cx-cut" }, [
    svg("line", { x1: x(FAIL), x2: x(FAIL), y1: 64, y2: BOTTOM }),
    svg("path", { d: `M ${x(FAIL) - 5} 64 h 10 l -5 7 z` }),
  ])

  const rows = run.lanes.map((lane, i) => {
    const cy = TOP + (i + 1) * ROW + ROW / 2
    const bar = svg("rect", { class: "cx-bar", x: x(lane.start), y: cy - 10, width: 0, height: 20, rx: 3 })
    // The part of a bar that runs on after the reject.
    const tail = wasted && lane.failed !== true ? svg("rect", { class: "cx-bar is-wasted", x: x(FAIL), y: cy - 10, width: 0, height: 20 }) : null
    const after = lane.failed
      ? svg("g", { class: "cx-after" }, [svg("text", { class: "cx-err-text", x: x(FAIL) + 10, y: cy + 4.5, text: run.error })])
      : lane.skipped === true
        ? svg("g", { class: "cx-after", style: `--delay: ${80 + i * 70}ms` }, [svg("text", { class: "cx-abort-text", x: x(EXIT) + 12, y: cy + 4.5, text: "never started" })])
        : wasted
        ? svg("g", { class: "cx-after" }, [svg("text", { class: "cx-waste-text", x: x(FAIL) + 8, y: cy + 4.5, text: "wasted" })])
        : svg("g", { class: "cx-after", style: `--delay: ${80 + i * 70}ms` }, [
            svg("rect", { class: "cx-avoided", x: x(EXIT), y: cy - 10, width: (lane.planned - EXIT) * K, height: 20 }),
            svg("rect", { class: "cx-abort-mark", x: x(EXIT) + 2, y: cy - 10, width: 3, height: 20 }),
            svg("text", { class: "cx-abort-text", x: x(EXIT) + 12, y: cy + 4.5, text: "aborted" }),
          ])
    const label = svg("text", { class: `cx-lane${lane.skipped === true ? " is-skipped" : ""}`, x: 8, y: cy + 4.5, text: `user ${lane.id}` })
    return { lane, bar, tail, after, label, group: svg("g", {}, tail === null ? [label, bar, after] : [label, bar, tail, after]) }
  })

  const chart = svg("svg", { class: "cx-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": run.label }, [
    svg("defs", {}, [
      svg("pattern", { id: "cx-hatch", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, [svg("line", { x1: 0, y1: 0, x2: 0, y2: 7, class: "cx-hatch-line" })]),
    ]),
    svg("text", { class: "cx-title", x: 8, y: 20, text: run.title }),
    svg("text", { class: "cx-clock", x: W - 4, y: 20, "text-anchor": "end" }, [clock]),
    svg("line", { class: "cx-rule", x1: 0, x2: W, y1: 34, y2: 34 }),
    ...ticks.map((ms) => svg("text", { class: "cx-axis", x: x(ms), y: 54, "text-anchor": ms === 0 ? "start" : ms === 400 ? "end" : "middle", text: `${ms}ms` })),
    svg("line", { class: "cx-rule", x1: 0, x2: W, y1: 64, y2: 64 }),
    ...ticks.map((ms) => svg("line", { class: ms === 0 ? "cx-grid is-zero" : "cx-grid", x1: x(ms), x2: x(ms), y1: 64, y2: BOTTOM })),
    parentLabel,
    parent,
    ...(parentAfter === null ? [] : [parentAfter]),
    ...rows.map(({ group }) => group),
    cut,
  ])

  function render(t: number): void {
    parent.setAttribute("width", String(clamp(t, 0, parentEnd) * K))
    const rejected = wasted && t >= FAIL
    parent.classList.toggle("is-err", rejected)
    parentLabel.classList.toggle("is-err", rejected)
    parentAfter?.classList.toggle("is-on", rejected)
    for (const { lane, bar, tail, after, label } of rows) {
      const stop = tail === null ? lane.end : FAIL
      bar.setAttribute("width", String(clamp(t - lane.start, 0, stop - lane.start) * K))
      tail?.setAttribute("width", String(clamp(t - FAIL, 0, lane.end - FAIL) * K))
      const red = lane.failed === true && t >= FAIL
      bar.classList.toggle("is-err", red)
      label.classList.toggle("is-err", red)
      bar.classList.toggle("is-stopped", !wasted && lane.failed !== true && t >= EXIT)
      after.classList.toggle("is-on", lane.failed === true ? t >= FAIL : wasted ? t >= lane.end : t >= EXIT)
    }
    cut.classList.toggle("is-on", t >= FAIL)
    clock.textContent = t >= EXIT ? run.done : `${Math.round(t)}ms`
  }
  render(EXIT)

  const node = el("figure", { class: `cancel-figure is-${kind}` }, [
    el("div", { class: "trace-card cancel-card" }, chart as unknown as Node),
    el("figcaption", { class: "trace-foot" }, [
      el("span", { class: "trace-caption" }, rich(run.caption)),
      el("span", { class: "trace-legend" }, [el("span", { class: "cx-key" }, [el("i"), el("span", { text: run.legend })])]),
    ]),
  ])

  return {
    node,
    play(animated, motion) {
      if (!animated) {
        render(EXIT)
        return
      }
      const time = { t: 0 }
      render(0)
      motion.add(animate(time, { t: EXIT, duration: run.duration, delay: 420, ease: "linear", onUpdate: () => render(time.t), onComplete: () => render(EXIT) }))
    },
  }
}
