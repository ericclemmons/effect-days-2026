// The trace of the sample Worker as a waterfall that plays back on arrival: each span grows from
// its start, failed attempts turn red when they end, and the WARN logs pop in when they were
// written. The numbers are one real run of the sample (trace 19bcf7f2, see NOTES.md), in ms from
// the start of `handleRequest`. The "gap" variant is synthesized from the same run: only the
// spans someone wrapped by hand, so `getOrder` has no children (see NOTES.md).

import { animate } from "animejs"
import type { Motion } from "./kit.ts"
import { el, rich } from "./ui.ts"

const NS = "http://www.w3.org/2000/svg"

/** Makes an SVG element. `text` sets its content; any other key is an attribute. */
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string | number>> = {}, children: ReadonlyArray<SVGElement> = []): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") node.textContent = String(value)
    else node.setAttribute(key, String(value))
  }
  node.append(...children)
  return node
}

interface Span {
  readonly name: string
  readonly depth: number
  readonly start: number
  readonly ms: number
  readonly failed?: boolean
  /** The numbered point on the slide that this row shows. */
  readonly spot?: number
  /** The WARN log written when this attempt failed. */
  readonly warn?: { readonly at: number; readonly text: string }
  /** The retry's wait before this attempt, from the last failure. */
  readonly backoff?: number
}

const TOTAL = 237
const full: ReadonlyArray<Span> = [
  { name: "handleRequest", depth: 0, start: 0, ms: 237, spot: 1 },
  { name: "getOrder", depth: 1, start: 0, ms: 237 },
  { name: "authenticate", depth: 2, start: 0, ms: 19 },
  { name: "fetchOrder", depth: 2, start: 19, ms: 43, failed: true, spot: 2, warn: { at: 62, text: "attempt=1" } },
  { name: "fetchOrder", depth: 2, start: 73, ms: 43, failed: true, backoff: 62, warn: { at: 116, text: "attempt=2" } },
  { name: "fetchOrder", depth: 2, start: 138, ms: 42, backoff: 116 },
  { name: "loadItems", depth: 2, start: 181, ms: 56 },
  { name: "loadCustomer", depth: 2, start: 180, ms: 38, spot: 3 },
  { name: "quoteShipping", depth: 2, start: 181, ms: 30 },
]

const gap: ReadonlyArray<Span> = [
  { name: "handleRequest", depth: 0, start: 0, ms: 237 },
  { name: "getOrder", depth: 1, start: 0, ms: 237 },
]

const W = 1080
const X0 = 262
const K = 3
const TOP = 72
const ROW = 28
const BOTTOM = TOP + full.length * ROW
const H = BOTTOM + 6
const x = (ms: number) => X0 + ms * K
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export interface TraceWaterfall {
  readonly node: HTMLElement
  /** Plays the trace from 0 ms, or shows it complete. */
  play(animated: boolean, motion: Motion): void
}

/** `full` is the real `Effect.fn` trace; `gap` is the same request with only hand-wrapped spans. */
export function traceWaterfall(variant: "full" | "gap" = "full"): TraceWaterfall {
  const spans = variant === "full" ? full : gap
  const clipId = `tw-root-clip-${variant}`
  const counts = { spans: svg("tspan", { class: "tw-strong" }), logs: svg("tspan", { class: "tw-warn-text" }), ms: svg("tspan", { class: "tw-strong" }) }
  const playhead = svg("line", { class: "tw-playhead", x1: X0, x2: X0, y1: 64, y2: BOTTOM })
  const ticks = [0, 50, 100, 150, 200, 250]

  const rows = spans.map((span, i) => {
    const cy = TOP + i * ROW + ROW / 2
    const bar = svg("rect", { class: i === 0 ? "tw-bar is-root" : "tw-bar", x: x(span.start), y: cy - 8, width: 0, height: 16, rx: 3 })
    const dur = svg("text", { class: "tw-dur", x: W - 8, y: cy + 4.5, "text-anchor": "end", text: `${span.ms}ms` })
    const label = svg("text", { class: "tw-name", x: 40 + span.depth * 16, y: cy + 4.5, text: span.name })
    const parts: SVGElement[] = [label, bar, dur]
    if (i === 0) {
      const clip = svg("clipPath", { id: clipId }, [svg("rect", { x: x(0), y: cy - 8, width: x(TOTAL) - x(0), height: 16 })])
      parts.push(clip, svg("text", { class: "tw-in-bar", x: x(0) + 10, y: cy + 4.5, "clip-path": `url(#${clipId})`, text: "GET /orders/42 · 200" }))
    }
    const backoff =
      span.backoff === undefined
        ? null
        : svg("g", { class: "tw-backoff" }, [
            svg("text", { class: "tw-backoff-text", x: x(span.backoff) - 8, y: cy + 4, "text-anchor": "end", text: `backoff ${span.start - span.backoff}ms` }),
            svg("line", { x1: x(span.backoff), x2: x(span.start), y1: cy, y2: cy }),
          ])
    const warn =
      span.warn === undefined
        ? null
        : svg("g", { class: "tw-log" }, [
            svg("path", { class: "tw-diamond", d: `M ${x(span.warn.at)} ${cy - 7} l 7 7 l -7 7 l -7 -7 z` }),
            svg("rect", { class: "tw-pill", x: x(span.warn.at) + 12, y: cy - 10, width: 136, height: 20, rx: 4 }),
            svg("text", { class: "tw-pill-text", x: x(span.warn.at) + 22, y: cy + 4.5 }, [svg("tspan", { class: "tw-warn-text", text: "WARN " }), svg("tspan", { text: span.warn.text })]),
          ])
    const spot = span.spot === undefined ? null : svg("g", { class: "tw-spot" }, [svg("circle", { cx: 14, cy, r: 11 }), svg("text", { x: 14, y: cy + 4.5, "text-anchor": "middle", text: String(span.spot) })])
    const group = svg("g", { class: "tw-row" }, [...(backoff === null ? [] : [backoff]), ...parts, ...(warn === null ? [] : [warn]), ...(spot === null ? [] : [spot])])
    return { span, group, bar, dur, label, backoff, warn }
  })

  const hole =
    variant === "gap"
      ? svg("g", { class: "tw-hole" }, [
          svg("rect", { class: "tw-hole-box", x: x(0), y: TOP + 2 * ROW + 4, width: TOTAL * K, height: (full.length - 2) * ROW - 8, rx: 6 }),
          svg("text", { class: "tw-hole-text", x: x(TOTAL / 2), y: TOP + ((full.length + 2) / 2) * ROW + 6, "text-anchor": "middle", text: "⚠️ no spans · 237ms" }),
        ])
      : null
  const label =
    variant === "gap"
      ? "A trace waterfall of 237 ms with two spans: handleRequest and getOrder, wrapped by hand. getOrder has no child spans, so its 237 ms are unexplained."
      : "A trace waterfall of 237 ms. handleRequest contains getOrder, which contains authenticate, then three fetchOrder attempts: the first two fail with TimeoutError and log a WARN, each after a backoff, and the third succeeds. Then loadItems, loadCustomer and quoteShipping run at the same time."
  const chart = svg("svg", { class: "tw-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label }, [
    svg("rect", { class: "tw-badge", x: 0, y: 4, width: 58, height: 20, rx: 4 }),
    svg("text", { class: "tw-badge-text", x: 29, y: 18, "text-anchor": "middle", text: "TRACE" }),
    svg("text", { class: "tw-id", x: 70, y: 18, text: variant === "full" ? "19bcf7f2197c32a8" : "" }),
    svg("text", { class: "tw-summary", x: W - 8, y: 18, "text-anchor": "end" }, [counts.spans, svg("tspan", { text: "  ·  " }), counts.logs, svg("tspan", { text: "  ·  " }), counts.ms]),
    svg("line", { class: "tw-rule", x1: 0, x2: W, y1: 34, y2: 34 }),
    svg("text", { class: "tw-head", x: 40, y: 54, text: "SPAN" }),
    ...ticks.map((ms) => svg("text", { class: "tw-axis", x: x(ms), y: 54, "text-anchor": ms === 0 ? "start" : "middle", text: `${ms}ms` })),
    svg("text", { class: "tw-head", x: W - 8, y: 54, "text-anchor": "end", text: "DUR" }),
    svg("line", { class: "tw-rule", x1: 0, x2: W, y1: 64, y2: 64 }),
    ...ticks.map((ms) => svg("line", { class: ms === 0 ? "tw-grid is-zero" : "tw-grid", x1: x(ms), x2: x(ms), y1: 64, y2: BOTTOM })),
    ...rows.map(({ group }) => group),
    ...(hole === null ? [] : [hole]),
    playhead,
  ])

  function render(t: number): void {
    let started = 0
    for (const { span, group, bar, dur, label, backoff, warn } of rows) {
      if (t > 0 && t >= span.start) started++
      const done = t >= span.start + span.ms
      group.classList.toggle("is-on", t > 0 && t >= (span.backoff ?? span.start))
      bar.classList.toggle("is-on", t > 0 && t >= span.start)
      bar.setAttribute("width", String(clamp(t - span.start, 0, span.ms) * K))
      dur.textContent = `${Math.round(clamp(t - span.start, 0, span.ms))}ms`
      const red = span.failed === true && done
      bar.classList.toggle("is-err", red)
      label.classList.toggle("is-err", red)
      dur.classList.toggle("is-err", red)
      if (backoff !== null && span.backoff !== undefined) backoff.classList.toggle("is-on", t >= span.backoff)
      if (warn !== null && span.warn !== undefined) warn.classList.toggle("is-on", t >= span.warn.at)
    }
    const logs = rows.filter(({ span }) => span.warn !== undefined && t >= span.warn.at).length
    counts.spans.textContent = `${started} ${started === 1 ? "span" : "spans"}`
    counts.logs.textContent = `${logs} ${logs === 1 ? "log" : "logs"}`
    counts.logs.classList.toggle("is-dim", logs === 0)
    counts.ms.textContent = `${Math.round(t)}ms`
    playhead.setAttribute("x1", String(x(t)))
    playhead.setAttribute("x2", String(x(t)))
    playhead.classList.toggle("is-on", t > 0 && t < TOTAL)
    hole?.classList.toggle("is-on", t >= TOTAL)
  }
  render(TOTAL)

  const legend = (kind: string, text: string) => el("span", { class: `tw-key is-${kind}` }, [el("i"), el("span", { text })])
  const node = el("figure", { class: "trace-figure" }, [
    el("div", { class: "trace-card" }, chart as unknown as Node),
    el("figcaption", { class: "trace-foot" }, [
      el("span", { class: "trace-caption" }, rich(variant === "full" ? "`cloudflare-effect-tracer` · Credit to Pedro Cattori" : "Credit to Pedro Cattori")),
      el(
        "span",
        { class: "trace-legend" },
        variant === "full" ? [legend("span", "span"), legend("err", "failed span"), legend("log", "WARN log"), legend("wait", "backoff")] : [legend("span", "span"), legend("hole", "no spans")],
      ),
    ]),
  ])

  return {
    node,
    play(animated, motion) {
      if (!animated) {
        render(TOTAL)
        return
      }
      const clock = { t: 0 }
      render(0)
      motion.add(animate(clock, { t: TOTAL, duration: 2600, delay: 380, ease: "linear", onUpdate: () => render(clock.t), onComplete: () => render(TOTAL) }))
    },
  }
}
