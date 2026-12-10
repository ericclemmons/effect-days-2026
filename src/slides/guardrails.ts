// Guardrail 2: two lint rules, one after the other, laid out like the language service slide: the
// code on the left, and on the right what lint says with the presets at their defaults (top) and with
// the rule raised to "error" (below). Then the fix, where both are clean. Every version sits in one
// grid cell, so nothing moves. The code, positions, messages and exit codes are real
// `effect-tsgo oxlint --type-aware` output (repros/lint-rules/output.txt, NOTES.md).

import "../css/guardrails.css"
import { animate } from "animejs"
import { highlightLine } from "../highlight.ts"
import { chips, clearInline, G, h1, motionFor, rise, slide, type Slide, type StepTone } from "../kit.ts"
import { el, rich } from "../ui.ts"

interface Example {
  readonly file: string
  readonly firstLine: number
  readonly before: string
  readonly after: string
  /** 1-based lines of `after` that the fix changed. */
  readonly added: ReadonlyArray<number>
  readonly rule: string
  /** Where the rule comes from, shown in the panel's bar. */
  readonly preset: string
  /** The rule's level with only the @effect/tsgo presets at their defaults. */
  readonly defaultLevel: "off" | "warn"
  readonly squiggle: { readonly line: number; readonly column: number; readonly length: number }
  readonly message: string
  readonly chip: string
}

const examples: ReadonlyArray<Example> = [
  {
    file: "src/recover.ts",
    firstLine: 4,
    before: `export const user = findUser("42").pipe(
  Effect.catch((error) =>
    error._tag === "UserNotFound"
      ? Effect.succeed(null)
      : Effect.fail(error),
  ),
)`,
    after: `export const user = findUser("42").pipe(
  Effect.catchTag("UserNotFound", () =>
    Effect.succeed(null),
  ),
)`,
    added: [2, 3],
    rule: "anti-slop-effect/no-manual-effect-error-tag",
    preset: "anti-slop · Effect rules",
    defaultLevel: "off",
    chip: "Tag check",
    squiggle: { line: 6, column: 5, length: 29 },
    message: "Use Effect.catchTag or Effect.catchTags instead of manually discriminating a tagged error in a broad Effect catch handler.",
  },
  {
    file: "src/find-user.ts",
    firstLine: 4,
    before: `const findUser = Effect.fn("findUser")(function* (id: string) {
  const users = yield* Users
  const user = yield* users.get(id)
  if (user === undefined) {
    return yield* new UserNotFound({ id })
  }
  return user
})`,
    after: `const findUser = Effect.fn("findUser")(function* (id: string) {
  const users = yield* Users
  const user = yield* users.get(id)
  if (user === undefined) {
    return yield* UserNotFound.make({ id })
  }
  return user
})`,
    added: [5],
    rule: "effecttsgo/new-schema-class",
    preset: "@effect/tsgo · style preset",
    defaultLevel: "warn",
    chip: "Schema new",
    squiggle: { line: 8, column: 23, length: 12 },
    message: "This Schema class is constructed with `new`. `UserNotFound.make(...)` can be used to construct the Schema class instance.",
  },
]

function code(example: Example, text: string, options: { squiggle?: boolean; added?: ReadonlyArray<number> }): HTMLElement {
  const added = new Set(options.added ?? [])
  return el(
    "div",
    { class: "gr-code" },
    text.split("\n").map((line, index) => {
      const number = example.firstLine + index
      const { squiggle } = example
      const isAdded = added.has(index + 1)
      return el("div", { class: `gr-line${isAdded ? " is-added" : ""}` }, [
        el("span", { class: "gr-gutter", text: isAdded ? "+" : String(number) }),
        el("span", { class: "gr-text" }, [
          el("code", { html: line === "" ? "\u200b" : highlightLine(line) }),
          options.squiggle === true && squiggle.line === number ? el("span", { class: "lsp-squiggle", style: `left: ${squiggle.column - 1}ch; width: ${squiggle.length}ch` }) : null,
        ]),
      ])
    }),
  )
}

/** One lint run's answer: its config, then its output and exit code. */
function box(head: string, tone: "plain" | "effect", example: Example, level: "off" | "warn" | "error", reported: boolean): HTMLElement {
  const { squiggle } = example
  const shown = reported && level !== "off"
  return el("section", { class: `gr-box is-${tone}` }, [
    el("p", { class: "gr-box-head", text: head }),
    el("div", { class: "gr-box-config" }, [el("code", { html: highlightLine(`"${example.rule}": "${level}"`) })]),
    shown
      ? el("div", { class: `gr-box-problem is-${level}` }, [
          el("span", { class: "gr-strip-head" }, [
            el("span", { class: "lsp-error", text: level === "warn" ? "warning" : "error" }),
            el("span", { class: "gr-rule", text: `${example.rule.replace("/", "(")})` }),
            el("span", { class: "gr-strip-at", text: `${squiggle.line}:${squiggle.column}` }),
          ]),
          el("span", { class: "gr-strip-text" }, rich(example.message)),
        ])
      : el("p", { class: "gr-box-none", text: "0 problems" }),
    el("p", { class: `gr-box-exit${shown && level === "error" ? " is-failed" : ""}`, text: shown && level === "error" ? "exit 1" : "exit 0" }),
  ])
}

interface Build {
  readonly label: string
  readonly tone: StepTone
  readonly code: HTMLElement
  readonly answers: HTMLElement
}

function builds(example: Example): ReadonlyArray<Build> {
  const answers = (reported: boolean) =>
    el("div", { class: "gr-pair" }, [
      box("@effect/tsgo presets · defaults", "plain", example, example.defaultLevel, reported),
      box("Raised to error", "effect", example, "error", reported),
    ])
  return [
    { label: example.chip, tone: "gotcha", code: code(example, example.before, { squiggle: true }), answers: answers(true) },
    { label: "Fixed", tone: "fix", code: code(example, example.after, { added: example.added }), answers: answers(false) },
  ]
}

function codePanel(example: Example, views: ReadonlyArray<HTMLElement>): HTMLElement {
  return el("figure", { class: "code-panel gr-panel" }, [
    el("figcaption", { class: "code-bar" }, [el("span", { class: "code-file", text: example.file }), el("span", { class: "gr-preset", text: example.preset })]),
    el("div", { class: "gr-stack is-code" }, views),
  ])
}

export function lintRulesSlide(): Slide {
  const perRule = examples.map((example) => ({ example, builds: builds(example) }))
  const all = perRule.flatMap(({ builds }) => builds)
  const panels = perRule.map(({ example, builds }) => codePanel(example, builds.map(({ code }) => code)))
  const answers = all.map(({ answers }) => answers)
  const chipRow = chips(all.map(({ label, tone }) => ({ label, tone })))
  const result = slide(
    {
      slug: "lint-rules",
      title: "Lint rules are a must",
      group: G.guardrails,
      kind: "code guardrails",
      topic: "Guardrail 2 · CI",
      steps: all.length - 1,
      headRight: chipRow.node,
      quiet: true,
      onStep(index, animated) {
        const current = all[index]
        const parts = [...panels, ...all.map(({ code }) => code), ...answers]
        const before = new Set(parts.filter((node) => !node.classList.contains("is-off")))
        chipRow.show(index)
        panels.forEach((panel, i) => panel.classList.toggle("is-off", !perRule[i]?.builds.some((b) => b === current)))
        for (const build of all) {
          build.code.classList.toggle("is-off", build !== current)
          build.answers.classList.toggle("is-off", build !== current)
        }
        if (!animated) return
        // The answers fade in; the code swaps in place.
        for (const node of answers.filter((shown) => !shown.classList.contains("is-off") && !before.has(shown))) {
          node.style.opacity = "0"
          motionFor(result.panel).add(animate(node, { opacity: [0, 1], duration: 240, ease: "outQuad", onComplete: () => clearInline(node) }))
        }
      },
    },
    [h1("Lint rules are a must"), rise(el("div", { class: "gr-grid" }, [el("div", { class: "gr-stack is-panels" }, panels), el("div", { class: "gr-stack is-answers" }, answers)]))],
  )
  result.setStep(0, false)
  return result
}
