// The opener: a peek behind the curtain at how code evolves. Plain Promise code, then one bug at a
// time: a ❌ comment names it above the line at fault, and the next build is the hand-written fix.
// Then Effect replaces each fix, one per build, and the slide ends on clean Effect code. Every
// Effect build is type-checked against effect 4.1.4 (repros/domain-error/promise-tax-steps.ts).

import { G, type Slide } from "../kit.ts"
import { stepSlide } from "../step-slide.ts"

const limiter = (warn = false) => `let active = 0; ⟦1⟧
const queue: Array<() => void> = []; ⟦1⟧
const withLimit = async <T>(fn: () => Promise<T>): Promise<T> => { ⟦1⟧${warn ? "\n  // ⚠️ queued saves never see the signal ⟦4⟧" : ""}
  if (active === 5) await new Promise<void>((go) => queue.push(go)); ⟦1⟧
  else active++; ⟦1⟧
  try { return await fn(); } ⟦1⟧
  finally { const next = queue.shift(); next ? next() : active--; } ⟦1⟧
}; ⟦1⟧`

const plain = `async function saveAll(files: File[]): Promise<void> {
  await Promise.all(files.map((file) => save(file)));
}`

const bugCap = `async function saveAll(files: File[]): Promise<void> {
  // ❌ 10,000 files hit storage at once ⟦1⟧
  await Promise.all(files.map((file) => save(file)));
}`

const capped = (bug = "") => `${limiter()}

async function saveAll(files: File[]): Promise<void> {${bug}
  await Promise.all(files.map((file) => withLimit(() => save(file)))); ⟦1⟧
}`

const timed = (bug = "") => `import pTimeout from 'p-timeout'; ⟦2⟧

${limiter()}

async function saveAll(files: File[]): Promise<void> {${bug}
  const timed = (file: File) => ⟦2⟧
    pTimeout(save(file), { milliseconds: 5_000 }); ⟦2⟧
  await Promise.all(files.map((file) => withLimit(() => timed(file)))); ⟦1⟧
}`

const retried = (bug = "") => `import pRetry from 'p-retry'; ⟦3⟧
import pTimeout from 'p-timeout'; ⟦2⟧

${limiter()}

${bug}async function saveAll(files: File[]): Promise<void> {
  const timed = (file: File) => ⟦2⟧
    pTimeout(save(file), { milliseconds: 5_000 }); ⟦2⟧
  const retried = (file: File) => ⟦3⟧
    pRetry(() => timed(file), { retries: 3 }); ⟦3⟧
  await Promise.all(files.map((file) => withLimit(() => retried(file)))); ⟦1⟧
}`

const aborted = (warn = false) => `import pRetry from 'p-retry'; ⟦3⟧
import pTimeout from 'p-timeout'; ⟦2⟧

${limiter(warn)}

async function saveAll(files: File[], signal: AbortSignal): Promise<void> { ⟦4⟧
  const timed = (file: File) => ⟦2⟧
    pTimeout(save(file, signal), { milliseconds: 5_000, signal }); ⟦2,4⟧
  const retried = (file: File) => ⟦3⟧
    pRetry(() => timed(file), { retries: 3, signal }); ⟦3,4⟧
  await Promise.all(files.map((file) => withLimit(() => retried(file)))); ⟦1⟧
}`

// Effect replaces the fixes from the outside in, so each attempt keeps its own timeout.
const effectCap = `import { Effect } from 'effect';
import pRetry from 'p-retry'; ⟦3⟧
import pTimeout from 'p-timeout'; ⟦2⟧

function saveAll(files: File[], signal: AbortSignal) { ⟦4⟧
  const timed = (file: File) => ⟦2⟧
    pTimeout(save(file, signal), { milliseconds: 5_000, signal }); ⟦2,4⟧
  const retried = (file: File) => ⟦3⟧
    pRetry(() => timed(file), { retries: 3, signal }); ⟦3,4⟧
  const saveOne = (file: File) => Effect.tryPromise(() => retried(file)); ⟦1⟧
  return Effect.forEach(files, saveOne, { concurrency: 5 }); ⟦1⟧
}`

const effectRetry = `import { Effect, Schedule } from 'effect';
import pTimeout from 'p-timeout'; ⟦2⟧

function saveAll(files: File[], signal: AbortSignal) { ⟦4⟧
  const timed = (file: File) => ⟦2⟧
    pTimeout(save(file, signal), { milliseconds: 5_000, signal }); ⟦2,4⟧
  const saveOne = (file: File) =>
    Effect.tryPromise(() => timed(file)).pipe(
      Effect.retry({ times: 3, schedule: Schedule.exponential('100 millis') }), ⟦3⟧
    );
  return Effect.forEach(files, saveOne, { concurrency: 5 }); ⟦1⟧
}`

const effectTimeout = `import { Effect, Schedule } from 'effect';

function saveAll(files: File[], signal: AbortSignal) { ⟦4⟧
  const saveOne = (file: File) =>
    Effect.tryPromise(() => save(file, signal)).pipe(
      Effect.timeout('5 seconds'), ⟦2⟧
      Effect.retry({ times: 3, schedule: Schedule.exponential('100 millis') }), ⟦3⟧
    );
  return Effect.forEach(files, saveOne, { concurrency: 5 }); ⟦1⟧
}`

const effectVersion = `import { Effect, Schedule } from 'effect';

const saveOne = (file: File) =>
  Effect.tryPromise((signal) => save(file, signal)).pipe( ⟦4⟧
    Effect.timeout('5 seconds'), ⟦2⟧
    Effect.retry({ times: 3, schedule: Schedule.exponential('100 millis') }), ⟦3⟧
  );

const saveAll = (files: File[]) =>
  Effect.forEach(files, saveOne, { concurrency: 5 }); ⟦1⟧`

export function openerSlide(): Slide {
  const step = (label: string, tone: "before" | "gotcha" | "after", title: string, code: string, done: number, active?: number, whole?: boolean) =>
    ({ kind: "code", label, tone, title, code, diff: true, settled: true, checklist: { done, ...(active === undefined ? {} : { active }), ...(whole === true ? { whole } : {}) } }) as const
  return stepSlide({
    slug: "promise-tax",
    title: "A peek behind the curtain",
    group: G.starts,
    topic: "How code evolves",
    credit: "Credit to Pedro Cattori",
    heading: "A peek behind the curtain",
    anchor: "// Save every file to storage",
    file: "save-all.ts",
    top: true,
    checks: [
      { title: "Concurrency cap", detail: "Don't flood storage all at once" },
      { title: "Timeout", detail: "A hung save can't stall the batch" },
      { title: "Retry", detail: "Ride out a transient failure" },
      // The limiter never sees the signal: queued saves can't be aborted. Effect's interruption
      // reaches the queue too, so the Effect builds tick it in full.
      { title: "Abort", detail: "Stop saving when the caller gives up", partial: "Stop saving… except queued saves" },
    ],
    chips: [
      { label: "Plain", tone: "before", from: 0 },
      { label: "Cap", tone: "gotcha", from: 1 },
      { label: "Timeout", tone: "gotcha", from: 3 },
      { label: "Retry", tone: "gotcha", from: 5 },
      { label: "Abort", tone: "gotcha", from: 7 },
      { label: "Effect", tone: "after", from: 10 },
    ],
    steps: [
      { kind: "code", label: "Plain", tone: "before", title: "Promise", code: plain, checklist: { done: 0 } },
      step("Cap", "gotcha", "Promise", bugCap, 0, 1),
      step("Cap", "gotcha", "Promise", capped(), 1, 1),
      step("Timeout", "gotcha", "Promise", capped("\n  // ❌ one hung save stalls the batch ⟦2⟧"), 1, 2),
      step("Timeout", "gotcha", "Promise", timed(), 2, 2),
      step("Retry", "gotcha", "Promise", timed("\n  // ❌ one flaky save fails the batch ⟦3⟧"), 2, 3),
      step("Retry", "gotcha", "Promise", retried(), 3, 3),
      step("Abort", "gotcha", "Promise", retried("// ❌ can't stop when the caller gives up ⟦4⟧\n"), 3, 4),
      step("Abort", "gotcha", "Promise", aborted(), 4, 4),
      step("Abort", "gotcha", "Promise", aborted(true), 4, 4),
      step("Effect", "after", "Promise + Effect", effectCap, 4, 1, true),
      step("Effect", "after", "Promise + Effect", effectRetry, 4, 3, true),
      step("Effect", "after", "Promise + Effect", effectTimeout, 4, 2, true),
      step("Effect", "after", "Effect", effectVersion, 4, 4, true),
      { kind: "code", label: "Effect", tone: "after", title: "Effect", code: effectVersion, checklist: { done: 4, whole: true } },
    ],
  })
}
