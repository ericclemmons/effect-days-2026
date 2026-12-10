// Small DOM helpers: the deck is plain DOM, built in the browser.

export type ElChild = Node | string | null | undefined | false

type AttrValue = string | number | boolean | null | undefined | ((event: Event) => void)

/** Makes an element. `text` and `html` set its content, `class` its classes, `on…` a listener; any other key is an attribute. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Readonly<Record<string, AttrValue>> = {},
  children: ElChild | ReadonlyArray<ElChild> = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue
    if (typeof value === "function") node.addEventListener(key.slice(2), value)
    else if (key === "text") node.textContent = String(value)
    else if (key === "html") node.innerHTML = String(value)
    else if (key === "class") node.className = String(value)
    else node.setAttribute(key, value === true ? "" : String(value))
  }
  const list: ReadonlyArray<ElChild> = Array.isArray(children) ? children : [children as ElChild]
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue
    node.append(child)
  }
  return node
}

/** An inline SVG icon drawn with strokes, from its paths. */
export function icon(paths: string): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`
}

/**
 * Text with three marks: `backticks` for code, [[double brackets]] for the group's colour, and
 * [label](https://…) for a link.
 * Everything else is plain text.
 */
export function rich(text: string): Array<string | Node> {
  const out: Array<string | Node> = []
  const pattern = /\[([^\]]+)\]\((https:[^)\s]+)\)|`([^`]+)`|\[\[([^\]]+)\]\]/gu
  let last = 0
  for (const match of text.matchAll(pattern)) {
    const at = match.index
    if (at > last) out.push(text.slice(last, at))
    const [, label, href, code, accent] = match
    if (label !== undefined && href !== undefined) out.push(el("a", { href, target: "_blank", rel: "noopener" }, rich(label)))
    else if (code !== undefined) out.push(el("code", { text: code }))
    else if (accent !== undefined) out.push(el("em", {}, rich(accent)))
    last = at + match[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Prose beside code: like `rich`, with a line break after each sentence. */
export function prose(text: string): Array<string | Node> {
  const sentences = text.split(/(?<=[.!?…”])\s+(?=[A-Z0-9`“"(])/u)
  return sentences.flatMap((sentence, i) => (i === 0 ? rich(sentence) : [document.createElement("br"), ...rich(sentence)]))
}
