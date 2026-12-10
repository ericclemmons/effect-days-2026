// The 22 slides, in six groups, in the order they are shown (a hero's journey; NOTES.md maps
// each beat). Each gotcha shows its fix on the
// same slide. Speaker notes, timings and sources are in NOTES.md. Cut for time and
// kept in the source: `interruption-frees-permit` and `race-all` (gotchas.ts), and `smells`
// and `reach-by-app` (visuals.ts).

import { G, GROUPS, type Slide } from "../kit.ts"
import { languageServiceSlide } from "../lsp-slide.ts"
import { coverSlide, sectionSlide } from "../templates.ts"
import { adoptersSlide, nonUsersSlide, pitSlide, thanksSlide } from "./adoption.ts"
import { cancellationSlide } from "./cancellation.ts"
import { catchAllSlide, errorContractSlide, tenWaysSlide } from "./gotchas.ts"
import { lintRulesSlide } from "./guardrails.ts"
import { effectFnSlide, retryLogSlide, scheduleSlide, semaphoreSlide } from "./shines.ts"
import { agentsSlide, projectsSlide, spreadSlide } from "./starts.ts"
import { openerSlide } from "./opener.ts"
import { tracingSlide } from "./tracing.ts"

export const slides: ReadonlyArray<Slide> = [
  coverSlide({
    slug: "cover",
    title: "Effect at Cloudflare",
    group: G.opening,
    kicker: "Effect Days",
    heading: "Effect at Cloudflare",
    byline: "Eric Clemmons · Principal Systems Engineer",
  }),

  // How it starts: slow adoption, then a jump. Why: how code evolves, a champion, then agents.
  projectsSlide(),
  openerSlide(),
  spreadSlide(),
  agentsSlide(),

  // Gotchas: each one and its fix
  sectionSlide({ slug: "gotchas", group: G.gotchas, title: "Gotchas", kicker: "Thinking in Effect", heading: "Gotchas" }),
  catchAllSlide,
  tenWaysSlide(),
  errorContractSlide,

  // Where it shines
  effectFnSlide,
  scheduleSlide,
  semaphoreSlide,
  cancellationSlide(),
  tracingSlide(),
  retryLogSlide,

  // Guardrails: the language service in the editor, then lint rules as errors in CI
  sectionSlide({
    slug: "guardrails",
    group: G.guardrails,
    title: "Guardrails",
    heading: "Guardrails",
    quote: "Generators still feel foreign to me. I don't have the innate sense for yielding like I do for promises.",
    by: "James Delorey, Cloudflare Workflows",
  }),
  languageServiceSlide(),
  lintRulesSlide(),

  // Adoption: the survey, and what to do
  adoptersSlide(),
  nonUsersSlide(),
  pitSlide(),
  thanksSlide(),
]

// Each header says where its slide stands in its group, as "Where it shines · 2 of 4". Section
// title cards don't count.
const isSection = (slide: Slide): boolean => slide.panel.classList.contains("section")
for (const slide of slides) {
  const members = slides.filter((other) => other.group === slide.group && !isSection(other))
  const name = GROUPS[slide.group]?.name ?? ""
  const label = slide.panel.querySelector(".group-name")
  const at = members.indexOf(slide)
  if (label !== null) label.textContent = at !== -1 && members.length > 1 ? `${name} · ${at + 1} of ${members.length}` : name
}
