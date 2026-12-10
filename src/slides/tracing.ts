// Tracing just works: Kevin's quote, then a before and after. Before is a trace with a gap: only
// the spans someone wrapped by hand. After is the trace of `Effect.fn` spans, one real run of a
// sample Worker, played back as a waterfall (see NOTES.md).

import { animate } from "animejs"
import { chips, clearInline, G, motionFor, rise, slide, type Slide } from "../kit.ts"
import { highlightBlock } from "../highlight.ts"
import { traceWaterfall } from "../trace-waterfall.ts"
import { el, prose, rich } from "../ui.ts"
import "../css/tracing.css"

const handWrapped = `// ⚠️ spans only where someone wrapped one
const getOrder = (id: string) => traceSpan("getOrder", async () => {
  await authenticate()                // ❌ no span
  const order = await fetchOrder(id)  // ❌ no span
  await Promise.all(lookups(order))   // ❌ no spans
})`

export function tracingSlide(): Slide {
  const traces = [traceWaterfall("gap"), traceWaterfall("full")]
  const asides = [
    el("div", { class: "trace-code" }, el("pre", { class: "trace-code-text", html: highlightBlock(handWrapped) })),
    el("ol", { class: "proof-points" }, [
      el("li", { class: "is-spot" }, [el("span", { class: "spot-n", text: "1" }), el("span", {}, prose("Each `Effect.fn` is a span."))]),
      el("li", { class: "is-spot" }, [el("span", { class: "spot-n", text: "2" }), el("span", {}, prose("Each retry attempt is its own span, red when it fails."))]),
      el("li", { class: "is-spot" }, [el("span", { class: "spot-n", text: "3" }), el("span", {}, prose("`Effect.all` children run side by side."))]),
    ]),
  ]
  const chipRow = chips([
    { label: "traceSpan by hand", tone: "before" },
    { label: "Effect.fn", tone: "after" },
  ])
  const result = slide(
    {
      slug: "tracing-just-works",
      title: "Tracing just works",
      group: G.shines,
      kind: "proof",
      steps: 1,
      headRight: chipRow.node,
      onStep(step, animated) {
        chipRow.show(step)
        const shown = [asides, traces.map(({ node }) => node)]
        for (const nodes of shown) {
          nodes.forEach((node, i) => {
            clearInline(node)
            node.classList.toggle("is-off", i !== step)
          })
        }
        const motion = motionFor(result.panel)
        traces[step]?.play(animated, motion)
        if (!animated) return
        for (const node of shown.map((nodes) => nodes[step])) {
          if (node === undefined) continue
          node.style.opacity = "0"
          motion.add(animate(node, { opacity: [0, 1], duration: 320, ease: "outCubic", onComplete: () => clearInline(node) }))
        }
      },
    },
    [
      rise(
        el("div", { class: "proof-grid is-wide" }, [
          el("div", { class: "proof-quote" }, [
            el("blockquote", { class: "quote-text" }, rich("“Tracing just works.”")),
            el("p", { class: "quote-by", text: "— Kevin Kipp, Cloudflare Dashboard" }),
          ]),
          el("div", { class: "trace-swap" }, asides),
          el("div", { class: "trace-swap is-chart" }, traces.map(({ node }) => node)),
        ]),
      ),
    ],
  )
  result.setStep(0, false)
  result.enter = (animated) => traces[result.step]?.play(animated, motionFor(result.panel))
  return result
}
