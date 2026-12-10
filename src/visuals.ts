// The data slides: the reach dot grid and the smells comparison.

import { animate } from "animejs"
import { layerKeys, type LayerKey, pooledReach, reachByApp } from "./data/matrix.ts"
import { build, G, h1, motionFor, rise, slide, type Slide } from "./kit.ts"
import { el } from "./ui.ts"

const layerNames: Readonly<Record<LayerKey, string>> = {
  iac: "IaC",
  tooling: "Scripts & CLIs",
  backend: "Services",
  tests: "Tests",
  ui: "UI",
}

/** A cell's fill: the share of the layer's code that Effect reaches, as accent strength. */
const fill = (reached: number): string => `color-mix(in srgb, var(--accent) ${Math.round(8 + reached * 0.92)}%, #121726)`

function dot(reached: number | null, key: LayerKey): HTMLElement {
  if (reached === null) return el("i", { class: "reach-cell is-none", "data-row": key })
  return el("i", { class: "reach-cell", "data-row": key, style: `background: ${fill(reached)}`, title: `${reached}% of ${layerNames[key]} code` })
}

export function heatmapSlide(): Slide {
  const grid = el(
    "div",
    { class: "reach-grid", style: `--cols: ${reachByApp.length}`, role: "img", "aria-label": `Reach of Effect in ${reachByApp.length} apps, by layer` },
    layerKeys.map((key, row) =>
      el("div", { class: "reach-row", "data-row": key }, [
        el("span", { class: "reach-label", text: layerNames[key] }),
        ...reachByApp.map((app) => dot(app[row] ?? null, key)),
      ]),
    ),
  )
  return slide(
    {
      slug: "reach-by-app",
      title: "Where a team uses Effect, it goes deep",
      group: G.starts,
      kind: "heatmap",
      topic: "Reach by layer",
      steps: 1,
      onStep(step) {
        grid.classList.toggle("is-services", step >= 1)
      },
    },
    [
      h1("Where a team uses Effect, [[it goes deep]]"),
      rise(grid),
      rise(
        el("div", { class: "reach-foot" }, [
          el("p", { class: "reach-legend" }, [
            el("span", { text: "Less" }),
            ...[0, 25, 50, 75, 100].map((n) => el("i", { class: "reach-cell", style: `background: ${fill(n)}` })),
            el("span", { text: "More" }),
            el("i", { class: "reach-cell is-none reach-none-key" }),
            el("span", { text: "No code in that layer" }),
          ]),
          build(el("p", { class: "reach-stat" }, [el("b", { text: `${pooledReach.backend}%` }), " of services files in these apps import Effect or are imported by Effect code"]), 1),
        ]),
      ),
    ],
  )
}

interface Pair {
  readonly smell: string
  readonly effect: number
  readonly other: number
}

interface SmellGroup {
  readonly heading: string
  readonly verdict: string
  readonly effectLabel: string
  readonly otherLabel: string
  readonly pairs: ReadonlyArray<Pair>
  readonly good: boolean
}

const smellGroups: readonly [SmellGroup, SmellGroup] = [
  {
    heading: "Type escapes go down",
    verdict: "Effect repos vs 6 similar repos without Effect",
    effectLabel: "Effect repos",
    otherLabel: "Baseline repos",
    good: true,
    pairs: [
      { smell: "as unknown as", effect: 0.1, other: 0.33 },
      { smell: "Record<string, unknown>", effect: 0.8, other: 1.55 },
      { smell: "non-null !", effect: 0.22, other: 0.41 },
    ],
  },
  {
    heading: "Plain errors go up",
    verdict: "Effect files vs non-Effect files, same 10 repos",
    effectLabel: "Effect files",
    otherLabel: "Non-Effect files",
    good: false,
    pairs: [
      { smell: "plain Error (throw or Effect.fail)", effect: 4.3, other: 3.08 },
      { smell: "swallowed errors (incl. catch-alls)", effect: 1.32, other: 1.11 },
    ],
  },
]

function bars(group: SmellGroup): { node: HTMLElement; fills: HTMLElement[] } {
  const fills: HTMLElement[] = []
  const bar = (kind: string, value: number, max: number) => {
    const fill = el("span", { class: "fill", style: `--w: ${((value / max) * 100).toFixed(1)}%` })
    fills.push(fill)
    return el("div", { class: `smells-bar is-${kind}` }, [el("span", { class: "track" }, fill), el("b", { text: value.toFixed(2) })])
  }
  const node = el("section", { class: `smells-card ${group.good ? "is-good" : "is-bad"}` }, [
    el("h3", { text: group.heading }),
    el("p", { class: "smells-verdict", text: group.verdict }),
    el("div", { class: "smells-legend" }, [el("span", { class: "smells-key is-effect", text: group.effectLabel }), el("span", { class: "smells-key is-other", text: group.otherLabel })]),
    ...group.pairs.map((pair) => {
      const max = Math.max(pair.effect, pair.other)
      return el("div", { class: "smells-pair" }, [el("code", { class: "smells-name", text: pair.smell }), bar("effect", pair.effect, max), bar("other", pair.other, max)])
    }),
  ])
  return { node, fills }
}

export function smellsSlide(): Slide {
  const [good, bad] = smellGroups.map(bars) as [ReturnType<typeof bars>, ReturnType<typeof bars>]
  const result = slide(
    {
      slug: "smells",
      title: "What changes in Effect code",
      group: G.gotchas,
      topic: "Smells per 1,000 lines",
      steps: 1,
      onStep(step, animated) {
        if (!animated || step !== 1) return
        // The second card's bars grow from nothing as it comes in. Width only: nothing travels.
        const motion = motionFor(result.panel)
        for (const fill of bad.fills) {
          motion.add(animate(fill, { scaleX: [0, 1], duration: 480, delay: 60, ease: "outCubic", onComplete: () => { fill.style.transform = "" } }))
        }
      },
    },
    [
      h1("What changes in Effect code"),
      el("div", { class: "smells-grid" }, [rise(good.node), build(bad.node, 1)]),
    ],
  )
  return result
}

