// The slide that ends each little section: what to do on Monday. A few short items, and the
// file to copy (an AGENTS.md section or a config), each with a Copy button.

import { h1, rise, slide, type Slide } from "./kit.ts"
import { highlightBlock } from "./highlight.ts"
import { el, prose, rich } from "./ui.ts"

export interface ActionFile {
  /** The file name, such as "AGENTS.md" or "tsconfig.json". */
  readonly name: string
  readonly text: string
  /** Markdown is shown as text; anything else is highlighted as code. */
  readonly markdown?: boolean
}

function copyButton(text: string): HTMLElement {
  const button = el("button", { class: "copy", type: "button", text: "Copy" })
  button.addEventListener("click", () => {
    void navigator.clipboard?.writeText(text).then(() => {
      button.textContent = "Copied"
    })
  })
  return button
}

function fileCard(file: ActionFile): HTMLElement {
  const body =
    file.markdown === true
      ? el(
          "div",
          { class: "file-body" },
          file.text
            .split("\n")
            .filter((line) => line !== "")
            .map((line) => el("div", { class: `file-line${/^#+\s/u.test(line) ? " is-heading" : ""}` }, rich(line))),
        )
      : el("pre", { class: "file-code", html: highlightBlock(file.text) })
  return el("div", { class: "file-card" }, [el("div", { class: "file-head" }, [el("span", { class: "file-name", text: file.name }), el("span", { class: "head-gap" }), copyButton(file.text)]), body])
}

export function actionSlide(spec: { slug: string; title: string; group: number; topic: string; heading: string; items: ReadonlyArray<string>; files: ReadonlyArray<ActionFile> }): Slide {
  return slide({ slug: spec.slug, title: spec.title, group: spec.group, kind: "action", topic: spec.topic }, [
    h1(spec.heading),
    rise(
      el("div", { class: "action-grid" }, [
        el("ul", { class: "action-items" }, spec.items.map((item) => el("li", {}, prose(item)))),
        el("div", { class: "action-files" }, spec.files.map(fileCard)),
      ]),
    ),
  ])
}
