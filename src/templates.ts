// The text slides: cover, section, stat, stat cards, points and quote.

import { animate } from "animejs"
import { build, h1, motionFor, rise, slide, type Slide } from "./kit.ts"
import { el, prose, rich } from "./ui.ts"

interface Base {
  readonly slug: string
  readonly title: string
  readonly group: number
}

export function coverSlide(spec: Base & { kicker: string; heading: string; subtitle?: string; byline: string }): Slide {
  return slide({ slug: spec.slug, title: spec.title, group: spec.group, kind: "title cover" }, [
    rise(el("div", { class: "kicker", text: spec.kicker })),
    rise(el("h1", { text: spec.heading })),
    spec.subtitle === undefined ? null : rise(el("p", { class: "statement", text: spec.subtitle })),
    rise(el("p", { class: "byline", text: spec.byline })),
  ])
}

/** A section opener. It may carry one short quote under the heading, with a generic attribution. */
export function sectionSlide(spec: Base & { kicker?: string; heading: string; subtitle?: string; quote?: string; by?: string }): Slide {
  return slide({ slug: spec.slug, title: spec.title, group: spec.group, kind: "title section" }, [
    spec.kicker === undefined ? null : rise(el("div", { class: "kicker", text: spec.kicker })),
    rise(el("h1", { text: spec.heading })),
    spec.subtitle === undefined ? null : rise(el("p", { class: "statement" }, rich(spec.subtitle))),
    spec.quote === undefined ? null : rise(el("blockquote", { class: "section-quote" }, rich(`“${spec.quote}”`))),
    spec.by === undefined ? null : rise(el("p", { class: "quote-by", text: `— ${spec.by}` })),
  ])
}

export function statSlide(spec: Base & { topic: string; value: string; label: string; punch: string; detail: string }): Slide {
  const value = el("b", { class: "hero-value", text: spec.value })
  const target = Number(spec.value)
  const result = slide({ slug: spec.slug, title: spec.title, group: spec.group, kind: "stat", topic: spec.topic, steps: 1 }, [
    rise(el("div", { class: "hero" }, [value, el("span", { class: "hero-label", text: spec.label })])),
    rise(el("p", { class: "hero-detail" }, prose(spec.detail))),
    build(el("p", { class: "punch", text: spec.punch }), 1),
  ])
  // On arriving, the number counts up once. Text only: nothing moves.
  result.enter = (animated) => {
    value.textContent = spec.value
    if (!animated || !Number.isFinite(target)) return
    const tally = { n: 0 }
    value.textContent = "0"
    motionFor(result.panel).add(
      animate(tally, {
        n: target,
        duration: 700,
        delay: 150,
        ease: "outExpo",
        onUpdate: () => {
          value.textContent = String(Math.round(tally.n))
        },
        onComplete: () => {
          value.textContent = spec.value
        },
      }),
    )
  }
  return result
}

export interface StatCard {
  readonly value: string
  readonly label: string
  readonly detail?: string
}

/** A headline and two or three stat cards, one build each. */
export function statsSlide(spec: Base & { topic: string; heading: string; stats: ReadonlyArray<StatCard> }): Slide {
  return slide({ slug: spec.slug, title: spec.title, group: spec.group, topic: spec.topic, steps: spec.stats.length - 1 }, [
    h1(spec.heading),
    rise(
      el(
        "div",
        { class: "stat-cards", style: `--cols: ${spec.stats.length}` },
        spec.stats.map((stat, i) =>
          build(
            el("div", { class: "stat-card" }, [
              el("b", { text: stat.value }),
              el("span", { class: "stat-label", text: stat.label }),
              stat.detail === undefined ? null : el("p", {}, prose(stat.detail)),
            ]),
            i,
          ),
        ),
      ),
    ),
  ])
}

export interface Point {
  readonly text: string
  /** A short second line under the point, in a softer colour. */
  readonly sub?: string
}

/** A headline and at most three short points, each one large. */
export function pointsSlide(spec: Base & { topic: string; heading: string; points: ReadonlyArray<Point>; builds?: boolean }): Slide {
  const builds = spec.builds === true
  return slide({ slug: spec.slug, title: spec.title, group: spec.group, kind: "points", topic: spec.topic, steps: builds ? spec.points.length - 1 : 0 }, [
    h1(spec.heading),
    rise(
      el(
        "ul",
        { class: "point-list" },
        spec.points.map((point, i) =>
          build(el("li", {}, [el("span", { class: "point-text" }, rich(point.text)), point.sub === undefined ? null : el("span", { class: "point-sub" }, rich(point.sub))]), builds ? i : 0),
        ),
      ),
    ),
  ])
}

/** One real quote, big, with a generic attribution and at most two supporting lines. */
export function quoteSlide(spec: Base & { topic: string; quote: string; by: string; lines?: ReadonlyArray<string> }): Slide {
  return slide({ slug: spec.slug, title: spec.title, group: spec.group, kind: "quote", topic: spec.topic }, [
    rise(el("blockquote", { class: "quote-text" }, rich(`“${spec.quote}”`))),
    rise(el("p", { class: "quote-by", text: `— ${spec.by}` })),
    spec.lines === undefined ? null : rise(el("ul", { class: "quote-lines" }, spec.lines.map((line) => el("li", {}, prose(line))))),
  ])
}
