// What every slide is made of: its group, its header, the blocks that rise in when the deck
// arrives, and the builds that an arrow key steps through before it leaves the slide.
//
// The shell follows Maximo Guk's slide deck: `slide()`, `rise()`,
// `strip()` and a group header that names the group and where the slide stands in it.

import { animate, type JSAnimation } from "animejs"
import type { Lit } from "./backdrop.ts"
import { el, type ElChild, rich } from "./ui.ts"

export interface Group {
  /** Its name in a slide's header and on the map. */
  name: string
  /** Its name over its segment of the timeline. */
  short: string
  color: string
  lit: Lit
}

export const GROUPS: ReadonlyArray<Group> = [
  { name: "Opening", short: "Opening", color: "#f6821f", lit: "none" },
  { name: "How it starts", short: "How it starts", color: "#ffc857", lit: "spread" },
  { name: "Gotchas", short: "Gotchas", color: "#ff6b81", lit: "broken" },
  { name: "Where it shines", short: "Where it shines", color: "#5ce1ff", lit: "pipe" },
  { name: "Guardrails", short: "Guardrails", color: "#5df2a6", lit: "fence" },
  { name: "Adoption", short: "Adoption", color: "#b69cff", lit: "crowd" },
]

export const G = { opening: 0, starts: 1, gotchas: 2, shines: 3, guardrails: 4, adoption: 5 } as const

export interface Slide {
  slug: string
  title: string
  group: number
  panel: HTMLElement
  /** How many builds follow the first view: a slide with N steps has N + 1 views. */
  steps: number
  step: number
  /** Dense slides dim the backdrop's lit part. */
  quiet: boolean
  setStep(step: number, animate: boolean): void
  /** The deck has arrived on the slide: start what it plays by itself. */
  enter?: (animate: boolean) => void
}

export interface SlideOptions {
  slug: string
  title: string
  group: number
  /** Classes on the slide: `title`, `section`, `code`, `dense`… */
  kind?: string
  /** What the slide is about within its group, beside the group's name in the header. */
  topic?: string
  /** Who the slide's visual is adapted from, shown after the topic. */
  credit?: string
  steps?: number
  /** Something to put at the right of the header, such as the build chips. */
  headRight?: HTMLElement
  /** Called whenever the step changes, after the `data-build` blocks are shown or hidden. */
  onStep?: (step: number, animate: boolean, cancelled: () => boolean) => void
  quiet?: boolean
}

/** Marks a block as one that comes on when the deck moves to its slide. */
export function rise<T extends HTMLElement>(node: T): T {
  node.setAttribute("data-rise", "")
  return node
}

/** Marks a block as shown from build `n` on. */
export function build<T extends HTMLElement>(node: T, n: number): T {
  node.setAttribute("data-build", String(n))
  return node
}

/** The running animations a slide's builds started: cancelled when the step changes again. */
export class Motion {
  #running: JSAnimation[] = []
  #timers: number[] = []
  #generation = 0

  get generation(): number {
    return this.#generation
  }

  add(animation: JSAnimation): void {
    this.#running.push(animation)
  }

  later(ms: number, run: () => void): void {
    this.#timers.push(window.setTimeout(run, ms))
  }

  cancel(): void {
    this.#generation++
    for (const animation of this.#running.splice(0)) animation.cancel()
    for (const timer of this.#timers.splice(0)) clearTimeout(timer)
  }
}

export const motionOf = new WeakMap<HTMLElement, Motion>()

/** Clears what an animation wrote, so the stylesheet alone lays the node out. */
export function clearInline(node: HTMLElement): void {
  node.style.opacity = ""
  node.style.transform = ""
}

/** Shows a block: it rises 10 pixels and fades in. */
export function reveal(node: HTMLElement, animated: boolean, motion: Motion, delay = 0): void {
  node.classList.remove("is-hidden")
  if (!animated) return
  node.style.opacity = "0"
  motion.add(animate(node, { opacity: [0, 1], translateY: [10, 0], duration: 280, delay, ease: "outCubic", onComplete: () => clearInline(node) }))
}

/** Hides a block: it fades out, and keeps its room. */
export function conceal(node: HTMLElement, animated: boolean, motion: Motion): void {
  if (!animated) {
    node.classList.add("is-hidden")
    return
  }
  motion.add(animate(node, { opacity: [1, 0], duration: 160, ease: "inQuad", onComplete: () => { node.classList.add("is-hidden"); clearInline(node) } }))
}

export function slide(options: SlideOptions, children: ReadonlyArray<ElChild>): Slide {
  const { slug, title, group, kind = "", topic, credit, steps = 0, headRight, onStep, quiet = false } = options
  const color = GROUPS[group]?.color ?? "#f6821f"
  const panel = el("section", { class: `slide ${kind}`, style: `--accent: ${color}`, "aria-label": title, "data-slide": slug }, [
    el("header", { class: "slide-head" }, [
      el("span", { class: "group-name" }),
      topic === undefined ? null : el("span", { class: "head-topic", text: topic }),
      credit === undefined ? null : el("span", { class: "head-credit", text: credit }),
      el("span", { class: "head-gap" }),
      headRight ?? null,
    ]),
    el("div", { class: "slide-body" }, el("div", { class: "slide-inner" }, children)),
  ])
  const motion = new Motion()
  motionOf.set(panel, motion)
  const builds = [...panel.querySelectorAll<HTMLElement>("[data-build]")]
  const result: Slide = {
    slug,
    title,
    group,
    panel,
    steps,
    step: 0,
    quiet,
    setStep(next, animated) {
      const before = result.step
      result.step = Math.max(0, Math.min(steps, next))
      motion.cancel()
      const generation = motion.generation
      for (const node of builds) {
        const wanted = Number(node.dataset.build) <= result.step
        const was = Number(node.dataset.build) <= before
        clearInline(node)
        node.classList.toggle("is-hidden", !was)
        if (wanted === was) continue
        if (wanted) reveal(node, animated, motion)
        else conceal(node, animated, motion)
      }
      onStep?.(result.step, animated, () => motion.generation !== generation)
    },
  }
  for (const node of builds) node.classList.toggle("is-hidden", Number(node.dataset.build) > 0)
  return result
}

/** The motion helper of a slide's panel, for visuals that animate their own parts. */
export function motionFor(panel: HTMLElement): Motion {
  const found = motionOf.get(panel)
  if (found === undefined) throw new Error("A slide's motion was asked for before the slide was made")
  return found
}

// ── Blocks the slides share ─────────────────────────────────────────────────────────────

export const h1 = (text: string) => rise(el("h1", {}, rich(text)))

export const lede = (text: string) => rise(el("p", { class: "lede" }, rich(text)))


export type StepTone = "before" | "after" | "gotcha" | "fix" | "prompt"

/** The step chips at the right of a slide's header. */
export function chips(labels: ReadonlyArray<{ label: string; tone: StepTone }>): { node: HTMLElement; show(step: number): void } {
  const items = labels.map(({ label, tone }) => el("li", { class: `chip tone-${tone}` }, [el("i"), el("span", { text: label })]))
  const node = el("ol", { class: "chips", "aria-label": "Builds" }, items)
  return {
    node,
    show(step) {
      items.forEach((item, i) => {
        item.classList.toggle("is-current", i === step)
        item.classList.toggle("is-past", i < step)
      })
    },
  }
}
