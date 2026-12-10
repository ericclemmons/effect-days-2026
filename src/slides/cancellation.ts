// One 502 should stop the rest. Before: `Promise.all` rejects at the 502, and the other four
// fetches run on to their 200s. After: `Effect.forEach` with three requests in flight; one fails,
// the other two are interrupted and `HttpClient` aborts their requests, and the last two never
// start. Both codes were run against a local server and the After type-checks against effect
// 4.1.4 (see NOTES.md).

import { cancelDiagram, forEachRun, promiseAllRun } from "../cancel-diagram.ts"
import { highlightBlock } from "../highlight.ts"
import { chips, clearInline, G, h1, motionFor, rise, slide, type Slide } from "../kit.ts"
import { el, rich } from "../ui.ts"
import { animate } from "animejs"

const anchor = "// Load five users"

const before = `const getUser = async (id: string) => {
  const res = await fetch(\`/api/users/\${id}\`);
  if (!res.ok) {
    throw new HttpError(res.status);
  }
  return res.json();
};

await Promise.all(ids.map(getUser));`

const after = `const getUser = Effect.fn(function* (id: string) {
  const res = yield* HttpClient.get(\`/api/users/\${id}\`);
  yield* HttpClientResponse.filterStatusOk(res);
  return yield* res.json;
});

yield* Effect.forEach(ids, getUser, { concurrency: 3 });`

const block = (code: string) =>
  el(
    "div",
    {},
    highlightBlock(`${anchor}\n${code}`)
      .split("\n")
      .map((line) => el("div", { class: "code-line" }, el("code", { html: line === "" ? "\u200b" : line }))),
  )

export function cancellationSlide(): Slide {
  const views = [
    { label: "Before · nothing aborts the rest", code: block(before), diagram: cancelDiagram(promiseAllRun) },
    { label: "After · `HttpClient` aborts the rest", code: block(after), diagram: cancelDiagram(forEachRun) },
  ]
  const label = el("b", { class: "code-label" })
  const panel = el("figure", { class: "code-panel cancel-code" }, [
    el("figcaption", { class: "code-bar" }, [label, el("span", { class: "code-file", text: "users.ts" })]),
    el("div", { class: "code-pre cancel-swap" }, views.map((view) => view.code)),
  ])
  const figures = el("div", { class: "cancel-swap" }, views.map((view) => view.diagram.node))
  const chipRow = chips([
    { label: "Promise.all", tone: "before" },
    { label: "Effect.forEach", tone: "after" },
  ])
  const result = slide(
    {
      slug: "one-failure-cancels",
      title: "Optimal programs require careful planning",
      group: G.shines,
      kind: "code cancel",
      topic: "Cancellation",
      credit: "Credit to Pedro Cattori",
      steps: 1,
      headRight: chipRow.node,
      quiet: true,
      onStep(step, animated) {
        chipRow.show(step)
        const view = views[step] ?? views[0]
        if (view === undefined) return
        label.replaceChildren(...rich(view.label))
        views.forEach(({ code, diagram }, i) => {
          for (const node of [code, diagram.node]) {
            clearInline(node)
            node.classList.toggle("is-off", i !== step)
          }
        })
        const motion = motionFor(result.panel)
        view.diagram.play(animated, motion)
        if (!animated) return
        for (const node of [view.code, view.diagram.node]) {
          node.style.opacity = "0"
          motion.add(animate(node, { opacity: [0, 1], duration: 320, ease: "outCubic", onComplete: () => clearInline(node) }))
        }
      },
    },
    [h1("Optimal programs require careful planning"), rise(el("div", { class: "cancel-grid" }, [panel, figures]))],
  )
  result.setStep(0, false)
  result.enter = (animated) => views[result.step]?.diagram.play(animated, motionFor(result.panel))
  return result
}
