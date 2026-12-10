// Adoption: the survey (what Effect users say, what holds others back), then the takeaway.
// Bars are drawn to scale. Survey counts, package removals and author counts are in NOTES.md.

import { animate, stagger } from "animejs"
import { chips, clearInline, G, h1, motionFor, rise, slide, type Slide } from "../kit.ts"
import { growth } from "./starts.ts"
import { highlightLine } from "../highlight.ts"
import { el, rich } from "../ui.ts"
import "../css/adoption.css"
import { effectLogoPaths } from "../assets/effect-logo.ts"
import "../css/thanks.css"

interface Bar {
  readonly label: string
  readonly value: number
}

/** Grows bars from nothing. Width only: nothing travels. */
function grow(result: Slide, fills: ReadonlyArray<HTMLElement>): void {
  const motion = motionFor(result.panel)
  fills.forEach((fill, i) => {
    motion.add(animate(fill, { scaleX: [0, 1], duration: 480, delay: 100 + i * 40, ease: "outCubic", onComplete: () => clearInline(fill) }))
  })
}

/** Views stacked in one place; each build cross-fades to the next. */
function views(result: () => Slide, nodes: ReadonlyArray<HTMLElement>, onShow?: (step: number, animated: boolean) => void) {
  return (step: number, animated: boolean) => {
    nodes.forEach((node, i) => {
      clearInline(node)
      node.classList.toggle("is-off", i !== step)
    })
    onShow?.(step, animated)
    const entering = nodes[step]
    if (!animated || entering === undefined) return
    entering.style.opacity = "0"
    motionFor(result().panel).add(animate(entering, { opacity: [0, 1], duration: 320, ease: "outCubic", onComplete: () => clearInline(entering) }))
  }
}

/** One ✓ or ✗ line, with a survey count at its end. */
function mark(kind: "pro" | "con", label: string, count?: string, extra?: HTMLElement): HTMLElement {
  return el("li", { class: `pc-item is-${kind}` }, [
    el("span", { class: "pc-mark", text: kind === "pro" ? "✅" : "❌" }),
    el("span", { class: "pc-label" }, rich(label)),
    count === undefined ? null : el("span", { class: "pc-count", text: count }),
    extra ?? null,
  ])
}

/** Lines of a diff: `-` removed, `+` added, anything else unchanged. Coloured as TypeScript. */
function diffLines(text: string, numbered = false): HTMLElement[] {
  return text.split("\n").map((line, i) => {
    const sign = line.startsWith("-") ? "del" : line.startsWith("+") ? "add" : ""
    const body = sign === "" ? line : line.slice(1)
    return el("div", { class: `ad-line${sign === "" ? "" : ` is-${sign}`}` }, [
      el("span", { class: "ad-sign", text: numbered ? String(i + 1) : sign === "del" ? "−" : sign === "add" ? "+" : "" }),
      el("code", { html: highlightLine(body) }),
    ])
  })
}

/** Packages that teams deleted as they moved to Effect, each verified in a real repo (NOTES.md). */
const replaced: ReadonlyArray<string> = ["better-result", "zod", "p-retry", "p-timeout", "hono"]

export function adoptersSlide(): Slide {
  const pros = el("section", { class: "pc-card is-pros" }, [
    el("h3", { text: "✅ Why they stay" }),
    el("ul", { class: "pc-list" }, [
      mark("pro", "Error handling got better", "3 of 5"),
    ]),
    el("div", { class: "ad-replaced" }, [
      el("h4", { text: "Replaced by Effect" }),
      el("div", { class: "ad-gone" }, replaced.map((name) => el("code", { class: "ad-pkg" }, [el("span", { class: "ad-sign", text: "−" }), name]))),
      el("div", { class: "ad-gone" }, ["try/catch", "hand-written retry and queues"].map((name) => el("span", { class: "ad-pkg is-code-pattern" }, [el("span", { class: "ad-sign", text: "−" }), name]))),
    ]),
  ])
  const cons = el("section", { class: "pc-card is-cons" }, [
    el("h3", { text: "❌ Friction" }),
    el("ul", { class: "pc-list" }, [
      mark("con", "The learning curve", "2 of 5"),
      mark("con", "Onboarding teammates", "1 of 5"),
      mark("con", "AI-written Effect code isn't a silver bullet", "1 of 5"),
    ]),
  ])
  const chipRow = chips([
    { label: "Pros", tone: "after" },
    { label: "Cons", tone: "gotcha" },
  ])
  const result: Slide = slide(
    {
      slug: "adoption-users",
      title: "Adoption: what Effect users say",
      group: G.adoption,
      kind: "survey",
      topic: "Survey · people who use Effect",
      steps: 1,
      headRight: chipRow.node,
      onStep(step, animated) {
        chipRow.show(step)
        clearInline(cons)
        cons.classList.toggle("is-off", step < 1)
        if (!animated || step !== 1) return
        motionFor(result.panel).add(animate(cons, { opacity: [0, 1], duration: 320, ease: "outCubic", onComplete: () => clearInline(cons) }))
      },
    },
    [
      h1("Adoption: what Effect users say"),
      rise(
        el("div", { class: "survey-stats" }, [
          el("div", { class: "survey-stat" }, [el("b", { text: "9 out of 10" }), el("span", { text: "would use Effect in another project" })]),
          el("div", { class: "survey-stat" }, [el("b", { text: "All" }), el("span", { text: "say AI writes their Effect code" })]),
        ]),
      ),
      rise(el("div", { class: "pc-grid" }, [pros, cons])),
    ],
  )
  cons.classList.add("is-off")
  chipRow.show(0)
  return result
}

export function nonUsersSlide(): Slide {
  const reasons: ReadonlyArray<Bar & { readonly extra?: ReadonlyArray<string> }> = [
    { label: "Unsure it works on Workers", value: 3 },
    { label: "Internal guidance points elsewhere", value: 2 },
    { label: "Prior art", value: 0, extra: ["hono", "better-result", "zod"] },
    { label: "Unfamiliar to review", value: 2 },
    { label: "Migration cost", value: 2 },
    { label: "Tried it and it didn't click", value: 2 },
  ]
  const fills: HTMLElement[] = []
  const rows = reasons.map(({ label, value, extra }) => {
    if (extra !== undefined) {
      return el("li", { class: "nu-row" }, [
        el("span", { class: "pc-mark", text: "❌" }),
        el("span", { class: "pc-label", text: label }),
        el("span", { class: "nu-chips" }, extra.map((name) => el("code", { text: name }))),
        el("span", { class: "pc-count" }),
      ])
    }
    const fill = el("span", { class: "fill", style: `--w: ${((value / 5) * 100).toFixed(1)}%` })
    fills.push(fill)
    return el("li", { class: "nu-row" }, [
      el("span", { class: "pc-mark", text: "❌" }),
      el("span", { class: "pc-label", text: label }),
      el("span", { class: "track" }, fill),
      el("span", { class: "pc-count", text: `${value} of 5` }),
    ])
  })
  const result = slide(
    { slug: "adoption-non-users", title: "Adoption: what holds others back", group: G.adoption, kind: "survey", topic: "Survey · people who don't use Effect" },
    [
      h1("Adoption: what holds others back"),
      rise(
        el("div", { class: "survey-stats" }, [
          el("div", { class: "survey-stat" }, [el("b", { text: "4 of 5" }), el("span", { text: "tried Effect, then stopped" })]),
          el("div", { class: "survey-stat" }, [el("b", { text: "1 of 5" }), el("span", { text: "never tried it" })]),
        ]),
      ),
      rise(el("section", { class: "pc-card is-cons nu-card" }, [el("h3", { text: "❌ Friction" }), el("ul", { class: "nu-list" }, rows)])),
    ],
  )
  result.enter = (animated) => {
    if (animated) grow(result, fills)
  }
  return result
}

// ── A pit of success: six steps, each with its own visual. ─────────────────────────────

/** Effect files per author, top 5, anonymised (from the 61-project scan; see NOTES.md). */
const authors: ReadonlyArray<number> = [989, 267, 94, 91, 83]

function championVisual(): { node: HTMLElement; fills: HTMLElement[] } {
  const fills: HTMLElement[] = []
  const max = Math.max(...authors)
  const node = el("div", { class: "pv-card pv-chart" }, [
    el("div", { class: "pv-head" }, [el("span", { class: "pv-file", text: "Effect files by author" }), el("span", { class: "pv-tag", text: "top 5 · 61 projects" })]),
    el(
      "div",
      { class: "pv-bars" },
      authors.map((files, i) => {
        const fill = el("span", { class: "fill", style: `--w: ${((files / max) * 100).toFixed(1)}%` })
        fills.push(fill)
        return el("div", { class: "pv-bar" }, [el("span", { class: "pv-rank", text: `#${i + 1}` }), el("span", { class: "track" }, fill), el("b", { text: files.toLocaleString("en-US") })])
      }),
    ),
  ])
  return { node, fills }
}

interface GraphNode {
  readonly id: string
  readonly file: string
  readonly sub: string
  readonly x: number
  readonly y: number
  readonly effect: boolean
}

const graphNodes: ReadonlyArray<GraphNode> = [
  { id: "index", file: "index.ts", sub: "fetch() · Promise", x: 270, y: 16, effect: false },
  { id: "routes", file: "routes.ts", sub: "Promise", x: 110, y: 132, effect: false },
  { id: "auth", file: "auth.ts", sub: "Promise", x: 430, y: 132, effect: false },
  { id: "storage", file: "storage.ts", sub: "Effect", x: 20, y: 272, effect: true },
  { id: "upstream", file: "upstream.ts", sub: "Effect", x: 270, y: 272, effect: true },
  { id: "queue", file: "queue.ts", sub: "Effect", x: 520, y: 272, effect: true },
]
const graphEdges: ReadonlyArray<readonly [string, string]> = [
  ["index", "routes"],
  ["index", "auth"],
  ["routes", "storage"],
  ["routes", "upstream"],
  ["auth", "upstream"],
  ["auth", "queue"],
]
const NODE_W = 180
const NODE_H = 58

function graphVisual(): { node: HTMLElement; leaves: SVGElement[] } {
  const at = new Map(graphNodes.map((n) => [n.id, n]))
  const edges = graphEdges
    .map(([from, to]) => {
      const a = at.get(from)
      const b = at.get(to)
      if (a === undefined || b === undefined) return ""
      const x1 = a.x + NODE_W / 2
      const y1 = a.y + NODE_H
      const x2 = b.x + NODE_W / 2
      const y2 = b.y
      const mid = (y1 + y2) / 2
      return `<path class="pg-edge${b.effect ? " is-effect" : ""}" d="M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}"/>`
    })
    .join("")
  const boxes = graphNodes
    .map(
      (n) => `<g class="pg-node${n.effect ? " is-effect" : ""}" transform="translate(${n.x} ${n.y})">
  <rect width="${NODE_W}" height="${NODE_H}" rx="10"/>
  <text class="pg-file" x="16" y="${n.effect ? 35 : 25}">${n.file}</text>
  ${n.effect ? `<g class="pg-logo" transform="translate(${NODE_W - 46} 13) scale(0.18)">${effectLogoPaths}</g>` : `<text class="pg-sub" x="16" y="45">${n.sub}</text>`}
</g>`,
    )
    .join("")
  const svg = `<svg class="pg-svg" viewBox="0 0 720 350" role="img" aria-label="A module graph: the entry point and routes stay Promise code, the leaf modules are Effect">
  ${edges}
  <line class="pg-boundary" x1="0" y1="238" x2="720" y2="238"/>
  <text class="pg-boundary-label" x="716" y="230" text-anchor="end">Effect.runPromise</text>
  ${boxes}
</svg>`
  const node = el("div", { class: "pv-card pv-graph" }, [
    el("div", { class: "pv-head" }, [el("span", { class: "pv-file", text: "Module graph" }), el("span", { class: "pv-tag", text: "Effect at the leaves" })]),
    el("div", { class: "pv-graph-body", html: svg }),
  ])
  return { node, leaves: [...node.querySelectorAll<SVGElement>(".pg-node.is-effect, .pg-edge.is-effect")] }
}

/** A code card: an anchor comment, then lines. Diff lines start with `-` or `+`. */
function codeVisual(file: string, tag: string, blocks: ReadonlyArray<string>, large = false, numbered = false): HTMLElement {
  return el("div", { class: `pv-card pv-code${large ? " is-large" : ""}${numbered ? " is-numbered" : ""}` }, [
    el("div", { class: "pv-head" }, [el("span", { class: "pv-file", text: file }), el("span", { class: "pv-tag", text: tag })]),
    ...blocks.map((block) => el("div", { class: "pv-block" }, diffLines(block, numbered))),
  ])
}

const agentPrompt = `Migrate src/storage.ts to Effect.
Keep its Promise exports, with Effect.runPromise at the boundary.
Give each failure a Schema.TaggedError, and handle them with Effect.catchTags.
Replace p-retry and p-timeout with Schedule and Effect.timeout, then remove both from package.json.
Run effect-tsgo tsc and effect-tsgo vp lint until both report 0 errors.
Don't turn off a rule to get there.`

function promptVisual(): HTMLElement {
  const button = el("button", { class: "copy", type: "button", text: "Copy prompt" })
  button.addEventListener("click", () => {
    void navigator.clipboard?.writeText(agentPrompt).then(() => {
      button.textContent = "Copied"
    })
  })
  return el("div", { class: "pv-card pv-prompt" }, [
    el("div", { class: "pv-head" }, [el("span", { class: "pv-file", text: "Prompt" }), el("span", { class: "head-gap" }), button]),
    el("div", { class: "pv-prompt-body" }, agentPrompt.split("\n").map((line) => el("div", { class: "pv-prompt-line", text: line }))),
  ])
}

const pitSteps: ReadonlyArray<string> = [
  "Have a champion",
  "Adopt at the edges",
  "Enforce contracts in types",
  "Enforce the language service",
  "Turn lint rules into errors",
  "Throw an agent at it",
]

export function pitSlide(): Slide {
  const champion = championVisual()
  const graph = graphVisual()
  const visuals = [
    champion.node,
    graph.node,
    codeVisual("handler.ts", "contracts + constraints", [
      `// The contract every HTTP handler meets
type Handler = (req: Request) => Effect.Effect<
  Response,
  never, // ✅ every error becomes a response
  never  // ✅ every service is provided
>
export const getUserHandler: Handler = (req) =>
  getUser(req).pipe(
    Effect.map((user) => Response.json(user)),
    Effect.catchTags({
      NotFound: () => reply(404, "Not found"),
      Unauthorized: () => reply(401, "Unauthorized"),
      Timeout: () => reply(504, "Timeout"),
    }),
    Effect.provide(UsersLive),
  )`,
      `// ❌ drop Timeout → Effect<Response, Timeout, never> is not assignable
// ❌ drop provide → Effect<Response, never, Users> is not assignable`,
    ]),
    codeVisual("Language service", "editor + CI", [
      `// terminal ✅ adds @effect/tsgo and the tsconfig plugin
npx @effect/tsgo setup`,
      `// tsconfig.json ✅ Effect diagnostics in the editor
{
  "compilerOptions": {
    "plugins": [{ "name": "@effect/language-service" }]
  }
}`,
      `// package.json ✅ and in CI
"scripts": {
  "typecheck": "effect-tsgo tsc -p tsconfig.json"
}`,
    ]),
    codeVisual("vite.config.ts", "effect-tsgo vp lint", [
      `import { presets } from "@effect/tsgo/oxlint-presets"
import { defineConfig } from "vite-plus"

const { correctness, antipattern, effectNative, style, recommended } = presets

// ✅ every rule the presets enable, as an error
const rules = Object.fromEntries(
  [correctness, antipattern, effectNative, style, recommended]
    .flatMap((preset) => Object.keys(preset.rules ?? {}))
    .map((rule) => [rule, "error" as const]),
)

export default defineConfig({
  lint: { plugins: recommended.plugins ?? [], rules },
})`,
    ], false, true),
    promptVisual(),
  ]
  const items = pitSteps.map((title, i) => el("li", { class: "pit-step" }, [el("span", { class: "pit-n", text: String(i + 1) }), el("b", {}, rich(title))]))
  const stage = el("div", { class: "pit-stage" }, visuals)
  const show = views(() => result, visuals, (step, animated) => {
    items.forEach((item, i) => {
      item.classList.toggle("is-current", i === step)
      item.classList.toggle("is-past", i < step)
    })
    if (!animated) return
    if (step === 0) grow(result, champion.fills)
    if (step === 1) {
      graph.leaves.forEach((leaf) => (leaf.style.opacity = "0"))
      motionFor(result.panel).add(
        animate(graph.leaves, { opacity: [0, 1], duration: 360, delay: stagger(70, { start: 200 }), ease: "outCubic", onComplete: () => graph.leaves.forEach((leaf) => leaf.style.removeProperty("opacity")) }),
      )
    }
  })
  const result: Slide = slide(
    {
      slug: "pit-of-success",
      title: "A pit of success for Effect",
      group: G.adoption,
      kind: "pit",
      topic: "What we learned",
      steps: pitSteps.length - 1,
      onStep: show,
    },
    [h1("A pit of success for Effect"), rise(el("div", { class: "pit-layout" }, [el("ol", { class: "pit-steps" }, items), stage]))],
  )
  show(0, false)
  result.enter = (animated) => {
    if (animated && result.step === 0) grow(result, champion.fills)
  }
  return result
}

/** Active TypeScript repos in the same scope as the 61 (usage/denominator.json, see NOTES.md). */
const ACTIVE_REPOS = 2370

/** The exponential fit on Jun–Nov 2026 (usage/denominator.json): x is months after Nov 30, 2025. */
const projected = (x: number): number => Math.min(ACTIVE_REPOS, Math.exp(0.9188408400657528 + 0.2749526018224129 * x))

/** The `61-projects` bars again, then the fit carried on to Dec 2027, on a scale that reaches 2,370. */
export function thanksSlide(): Slide {
  const bar = (projects: number, isProjection: boolean) =>
    el("span", { class: `thanks-bar${isProjection ? " is-projection" : ""}`, style: `--h: ${((projects / ACTIVE_REPOS) * 100).toFixed(2)}%` })
  const real = growth.map(({ projects }) => el("span", { class: "thanks-col" }, bar(projects, false)))
  const ahead = Array.from({ length: 13 }, (_, i) => el("span", { class: "thanks-col" }, bar(projected(13 + i), true)))
  // Columns: 1 is Nov 2025, 13 is Nov 2026 (the last real bar), 26 is Dec 2027.
  const months = Array.from({ length: 26 }, (_, i) => el("span", { class: "thanks-month", text: "JFMAMJJASOND"[(i + 10) % 12] ?? "" }))
  const year = (text: string, columns: string, extra = "") => el("span", { class: `thanks-year${extra}`, style: `grid-column: ${columns}`, text })
  const svg = `<svg class="thanks-arrow" viewBox="0 0 1040 280" preserveAspectRatio="none" aria-hidden="true">
  <defs><marker id="thanks-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <path class="thanks-arrow-path" pathLength="1" d="M 500 238 C 640 236, 900 210, 1008 18" marker-end="url(#thanks-head)"/>
</svg>`
  const chart = el("figure", { class: "thanks-chart", role: "img", "aria-label": "Projects importing Effect, Nov 2025 to Nov 2026, then projected to every active TypeScript repo by Dec 2027" }, [
    el("div", { class: "thanks-plot" }, [
      el("div", { class: "thanks-cap" }),
      el("div", { class: "thanks-goal", text: "100% Effect adoption by Dec 2027? 🎯" }),
      el("div", { class: "thanks-bars" }, [...real, ...ahead]),
      el("div", { class: "thanks-svg", html: svg }),
      el("span", { class: "thanks-today", text: "61 today" }),
    ]),
    el("div", { class: "thanks-axis" }, months),
    el("div", { class: "thanks-axis thanks-years" }, [year("2025", "1 / 3"), year("2026", "3 / 15"), year("2027", "15 / 27", " is-projection")]),
  ])
  return slide({ slug: "thank-you", title: "Thank you", group: G.adoption, kind: "title thanks" }, [
    rise(el("h1", { text: "Thank you" })),
    rise(chart),
    rise(el("p", { class: "byline" }, el("a", { href: "https://x.com/ericclemmons", target: "_blank", rel: "noopener", text: "x.com/ericclemmons" }))),
  ])
}
