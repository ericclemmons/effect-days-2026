// Syntax colours for TypeScript, one line at a time, with Prism.

import Prism from "prismjs"
import "prismjs/components/prism-typescript"

const escape = (text: string): string => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;")

/** Whether each line starts inside a block comment, so a line can be coloured on its own. */
export function commentState(lines: ReadonlyArray<string>): ReadonlyArray<boolean> {
  let open = false
  return lines.map((line) => {
    const startsInside = open
    const opens = line.lastIndexOf("/*")
    const closes = line.lastIndexOf("*/")
    if (opens > closes) open = true
    else if (closes !== -1) open = false
    return startsInside
  })
}

/** One line of TypeScript as coloured HTML. A blank line keeps its height. */
export function highlightLine(text: string, insideComment = false): string {
  if (text.trim() === "") return "&#8203;"
  if (insideComment) return `<span class="token comment">${escape(text)}</span>`
  const grammar = Prism.languages.typescript
  return grammar === undefined ? escape(text) : Prism.highlight(text, grammar, "typescript")
}

/** A block of TypeScript as coloured HTML, line by line. */
export function highlightBlock(text: string): string {
  const lines = text.split("\n")
  const inside = commentState(lines)
  return lines.map((line, i) => highlightLine(line, inside[i] === true)).join("\n")
}
