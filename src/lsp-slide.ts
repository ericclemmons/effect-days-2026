// The language service: one code panel on the left; per build, one line of it and what stock tsc
// and the Effect language service (@effect/tsgo) each say about it, stacked on the right. Every
// type and message is real LSP output, copied verbatim into src/data/lsp.ts.

import "./css/guardrails.css"
import { animate } from "animejs"
import { type CapturedDiagnostic, type CapturedTypes, effectDiagnostics, effectTypes, packagesFirstLine, packagesSource } from "./data/lsp.ts"
import { highlightBlock, highlightLine } from "./highlight.ts"
import { chips, clearInline, G, h1, motionFor, rise, slide, type Slide, type StepTone } from "./kit.ts"
import { el, rich } from "./ui.ts"

interface Mark {
  readonly line: number
  readonly column: number
  readonly length: number
}

interface Source {
  readonly file: string
  readonly code: string
  readonly firstLine: number
}

const packages: Source = { file: "src/packages.ts", code: packagesSource, firstLine: packagesFirstLine }

const markStyle = (mark: Mark): string => `left: ${mark.column - 1}ch; width: ${mark.length}ch`

/** Editor-style soft wrap: break a long line after `)(` (the `Effect.fn` call), else after its
 * last "(" or space within the limit. */
const WRAP = 62

function softWrap(text: string): readonly [string, ...string[]] {
  if (text.length <= WRAP) return [text]
  const head = text.slice(0, WRAP)
  const call = head.lastIndexOf(")(")
  const at = call === -1 ? Math.max(head.lastIndexOf("("), head.lastIndexOf(" ")) + 1 : call + 2
  return [text.slice(0, at), ...softWrap(`  ${text.slice(at)}`)]
}

/** The code of one file, with an optional focused line, highlighted spans and squiggles. */
function codeView(source: Source, options: { focus?: number; marks?: ReadonlyArray<Mark>; squiggles?: ReadonlyArray<Mark> } = {}): HTMLElement {
  const { focus, marks = [], squiggles = [] } = options
  return el(
    "div",
    { class: "lsp-code" },
    source.code.split("\n").flatMap((text, index) => {
      const line = source.firstLine + index
      const [first, ...rest] = softWrap(text)
      return [
        el("div", { class: `lsp-line${line === focus ? " is-focus" : ""}` }, [
          el("span", { class: "lsp-gutter", text: String(line) }),
          el("span", { class: "lsp-text" }, [
            ...marks.filter((m) => m.line === line).map((m) => el("span", { class: "lsp-hovered", style: markStyle(m) })),
            el("code", { html: highlightLine(first) }),
            ...squiggles.filter((d) => d.line === line).map((d) => el("span", { class: "lsp-squiggle", style: markStyle(d) })),
          ]),
        ]),
        ...rest.map((part) => el("div", { class: "lsp-line is-wrapped" }, [el("span", { class: "lsp-gutter" }), el("span", { class: "lsp-text" }, [el("code", { html: highlightLine(part) })])])),
      ]
    }),
  )
}

function panel(source: Source, body: HTMLElement): HTMLElement {
  return el("figure", { class: "code-panel lsp-editor" }, [
    el("figcaption", { class: "code-bar" }, [
      el("span", { class: "dots", "aria-hidden": "true" }, [el("i"), el("i"), el("i")]),
      el("span", { class: "code-file", text: source.file }),
    ]),
    body,
  ])
}

function problem(d: CapturedDiagnostic): HTMLElement {
  return el("ul", { class: "lsp-problem-list" }, [
    el("li", {}, [el("span", { class: "lsp-error", text: "error" }), el("span", { class: "lsp-problem-text" }, rich(d.message)), el("span", { class: "lsp-problem-at", text: `[${d.line}, ${d.column}]` })]),
  ])
}

/** One compiler's answer for one line. */
function answer(server: string, tone: "plain" | "effect", sub: string, body: ReadonlyArray<HTMLElement>): HTMLElement {
  return el("section", { class: `lsp-answer is-${tone}` }, [el("p", { class: "lsp-answer-head", text: server }), el("p", { class: "lsp-answer-sub", text: sub }), ...body])
}

const none = (text: string) => el("p", { class: "lsp-answer-none", text })

const TSC = "tsc 7.0.2"
const TSGO = "@effect/tsgo 0.73.2"

interface Build {
  readonly label: string
  readonly tone: StepTone
  readonly code: HTMLElement
  /** tsc's and @effect/tsgo's answers, or null for the code alone. */
  readonly answers: HTMLElement | null
}

function typesBuild(label: string, types: CapturedTypes): Build {
  const at = `Effect types · [${types.line}, ${types.column}]`
  return {
    label,
    tone: "fix",
    code: codeView(packages, { focus: types.line, marks: [{ line: types.line, column: types.column, length: 6 }] }),
    answers: el("div", { class: "lsp-pair" }, [
      answer(TSC, "plain", at, [none("none")]),
      answer(TSGO, "effect", at, [el("pre", { class: "lsp-tooltip-block", html: highlightBlock(types.parameters) })]),
    ]),
  }
}

function problemBuild(label: string, diagnostic: CapturedDiagnostic): Build {
  return {
    label,
    tone: "fix",
    code: codeView(packages, { focus: diagnostic.line, squiggles: [diagnostic] }),
    answers: el("div", { class: "lsp-pair" }, [
      answer(TSC, "plain", "Problems", [none("0 problems · exit 0")]),
      answer(TSGO, "effect", "Problems", [problem(diagnostic), el("p", { class: "lsp-answer-exit", text: "exit 1" })]),
    ]),
  }
}

/** The code, then one line per build: tsc's answer and @effect/tsgo's. The code panel and the
 * answers' space stay put; the code swaps its focus in place and the answers fade in. */
export function languageServiceSlide(): Slide {
  const [upstream, tryPromise, decode] = effectTypes
  const [floating, missingStar] = effectDiagnostics
  const builds: ReadonlyArray<Build> = [
    { label: "Code", tone: "before", code: codeView(packages), answers: null },
    typesBuild("Service", upstream),
    typesBuild("Promise", tryPromise),
    typesBuild("Decode", decode),
    ...(floating === undefined ? [] : [problemBuild("Floating", floating)]),
    ...(missingStar === undefined ? [] : [problemBuild("Missing star", missingStar)]),
  ]
  const answers = builds.flatMap(({ answers }) => (answers === null ? [] : [answers]))
  const stage = el("div", { class: "lsp-compare" }, [
    panel(packages, el("div", { class: "lsp-stack" }, builds.map(({ code }) => code))),
    el("div", { class: "lsp-stack lsp-answers" }, answers),
  ])
  const chipRow = chips(builds.map(({ label, tone }) => ({ label, tone })))
  const result = slide(
    {
      slug: "language-service",
      title: "The Effect language service is a must",
      group: G.guardrails,
      kind: "code lsp",
      topic: "Guardrail 1 · Editor",
      steps: builds.length - 1,
      headRight: chipRow.node,
      quiet: true,
      onStep(index, animated) {
        chipRow.show(index)
        const current = builds[index]
        for (const { code } of builds) code.classList.toggle("is-reserved", code !== current?.code)
        for (const node of answers) {
          const on = node === current?.answers
          const appears = on && node.classList.contains("is-reserved")
          node.classList.toggle("is-reserved", !on)
          clearInline(node)
          if (!animated || !appears) continue
          // The code swaps in place; its marks and the answers fade in.
          const targets = [node, ...(current?.code.querySelectorAll<HTMLElement>(".lsp-hovered, .lsp-squiggle") ?? [])]
          for (const target of targets) {
            target.style.opacity = "0"
            motionFor(result.panel).add(animate(target, { opacity: [0, 1], duration: 240, ease: "outQuad", onComplete: () => clearInline(target) }))
          }
        }
      },
    },
    [h1("The Effect language service is a must"), rise(el("div", { class: "stage-area" }, [stage]))],
  )
  result.setStep(0, false)
  return result
}
