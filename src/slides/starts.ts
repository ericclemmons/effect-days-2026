// How it starts: how Effect arrives (61 projects), a champion brings it in and it spreads, and
// "Agents made Effect inevitable".

import { animate } from "animejs"
import { build, clearInline, G, h1, motionFor, rise, slide, type Slide } from "../kit.ts"
import "../css/starts.css"
import { el, prose, rich } from "../ui.ts"

const david = "David Wirth, Cloudflare Dashboard"

export function agentsSlide(): Slide {
  return slide({ slug: "agents-inevitable", title: "Agents made Effect inevitable", group: G.starts, kind: "quote agents", topic: "In their words" }, [
    rise(
      el("div", { class: "agents-view" }, [
        el("blockquote", { class: "quote-text" }, rich("“Agents made Effect inevitable, rather than a subjective syntax conversation.”")),
        el("p", { class: "quote-by", text: `— ${david}` }),
      ]),
    ),
  ])
}

/** How it starts: one champion brings Effect in. Then engineers share their solutions, and agents
 * discover them: two of them, each as a path from one team to many. */
export function spreadSlide(): Slide {
  const path = (name: string, stops: ReadonlyArray<string>) =>
    el("li", { class: "spread-path" }, [
      el("code", { class: "spread-name", text: name }),
      el("ol", { class: "spread-stops" }, stops.map((stop) => el("li", {}, rich(stop)))),
    ])
  return slide({ slug: "champions", title: "One champion brings it in, then it spreads", group: G.starts, topic: "Adoption and spread", steps: 1 }, [
    h1("One champion brings it in, then it spreads"),
    rise(
      el("div", { class: "spread-grid" }, [
        el("section", { class: "spread-card" }, [
          el("span", { class: "spread-kicker", text: "Adoption" }),
          el("h3", {}, rich("One engineer brings Effect in")),
          el("ul", {}, ["50 of 61 projects have a single Effect author.", "Most adopters in our survey chose Effect themselves."].map((line) => el("li", {}, prose(line)))),
        ]),
        build(
          el("section", { class: "spread-card" }, [
            el("span", { class: "spread-kicker", text: "Spread" }),
            el("h3", {}, rich("Engineers share their solutions. Agents discover them.")),
            el("ul", { class: "spread-paths" }, [
              path("cloudflare-effect-tracer", ["One team's need", "Open-sourced", "Picked up by other teams"]),
              path("anti-slop-effect", ["Dillon Mulroy tweets", "Agents install it", "In 9 of our repos"]),
            ]),
          ]),
          1,
        ),
      ]),
    ),
  ])
}

/** Cumulative projects importing Effect at the end of each month (usage/timeline.json; see NOTES.md). */
export const growth: ReadonlyArray<{ month: string; year?: string; projects: number; release?: string }> = [
  { month: "Nov", year: "2025", projects: 1 },
  { month: "Dec", projects: 4 },
  { month: "Jan", year: "2026", projects: 5 },
  { month: "Feb", projects: 7, release: "v4 beta" },
  { month: "Mar", projects: 10 },
  { month: "Apr", projects: 13 },
  { month: "May", projects: 17 },
  { month: "Jun", projects: 17 },
  { month: "Jul", projects: 24 },
  { month: "Aug", projects: 30, release: "v4 RC" },
  { month: "Sep", projects: 34 },
  { month: "Oct", projects: 55, release: "v4.0" },
  { month: "Nov", projects: 61 },
]

/** 61 projects import Effect, with the year it took as a bar per month and the Effect 4 releases
 * marked under it. Build 1 lights October's jump; build 2 is the punch line. */
export function projectsSlide(): Slide {
  const total = 61
  const max = Math.max(...growth.map(({ projects }) => projects))
  const jump = growth.findIndex(({ month }) => month === "Oct")
  const segments: HTMLElement[] = []
  const columns = growth.map(({ month, year, projects, release }, i) => {
    const added = projects - (growth[i - 1]?.projects ?? 0)
    const bar = el("span", { class: "growth-bar", style: `--h: ${((projects / max) * 100).toFixed(1)}%` })
    segments.push(bar)
    const isJump = i === jump
    return el("div", { class: `growth-col${isJump ? " is-jump" : ""}` }, [
      el("span", { class: "growth-added" }, [isJump ? el("span", { class: "growth-callout", text: "Effect 4.0 ships" }) : null, el("span", { text: `+${added}` })]),
      el("span", { class: "growth-n", text: String(projects) }),
      el("span", { class: "growth-track" }, bar),
      el("span", { class: "growth-month" }, [el("span", { text: month }), year === undefined ? null : el("small", { text: year })]),
      el("span", { class: "growth-release" }, release === undefined ? [] : [el("i"), el("span", { text: release })]),
    ])
  })
  const chart = el("figure", { class: "growth-card" }, [
    el("div", { class: "growth-chart", role: "img", "aria-label": "Projects importing Effect each month, Nov 2025 to Nov 2026, from 1 to 61, with the Effect 4 beta in February, the RC in August and 4.0 in October" }, columns),
  ])
  const value = el("b", { class: "hero-value", text: String(total) })
  const result = slide(
    {
      slug: "61-projects",
      title: "61 projects import Effect",
      group: G.starts,
      kind: "stat growth",
      topic: "Adoption",
      steps: 2,
      onStep(step) {
        chart.classList.toggle("is-jump-lit", step === 1)
      },
    },
    [
      rise(
        el("div", { class: "growth-grid" }, [
          el("div", { class: "growth-hero" }, [value, el("span", { class: "hero-label", text: "projects import Effect" }), build(el("p", { class: "punch", text: "Zero mandates." }), 2)]),
          chart,
        ]),
      ),
    ],
  )
  result.enter = (animated) => {
    value.textContent = String(total)
    if (!animated) return
    const motion = motionFor(result.panel)
    segments.forEach((bar, i) => {
      motion.add(animate(bar, { scaleY: [0, 1], duration: 520, delay: 120 + i * 45, ease: "outCubic", onComplete: () => clearInline(bar) }))
    })
    const tally = { n: 0 }
    value.textContent = "0"
    motion.add(
      animate(tally, {
        n: total,
        duration: 900,
        delay: 150,
        ease: "outExpo",
        onUpdate: () => {
          value.textContent = String(Math.round(tally.n))
        },
        onComplete: () => {
          value.textContent = String(total)
        },
      }),
    )
  }
  return result
}
