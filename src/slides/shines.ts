// Where it shines: each win as steps in one code panel. Provenance is in NOTES.md. The Before and
// the final After of each slide are real code (adapted) and type-check against effect 4.1.4 (see
// NOTES.md); the steps between change one slice at a time and are not meant to compile.
// A trailing `⟦n⟧` tags a line for the compare slide's build n. Beside the code: ✅/❌ marks, no prose.

import { G, type Slide } from "../kit.ts"
import { compareSlide, markList } from "../compare-slide.ts"
import { stepSlide } from "../step-slide.ts"

/** Put each step's ✅/❌ marks beside the panel, in that step's view. */
function withMarks(slide: Slide, marks: ReadonlyArray<ReadonlyArray<string>>): Slide {
  slide.panel.querySelectorAll(".step-aside-view").forEach((view, i) => {
    const list = marks[i]
    if (list !== undefined && list.length > 0) view.append(markList(list))
  })
  return slide
}

const teamsBefore = `import { Result } from 'better-result';

export async function getTeams(env: Env) {
  return Result.gen(async function* () {
    const value = yield* Result.await(kvRead(env.CONFIG, KEY, 'json'));
    const parsed = teamsSchema.safeParse(value);
    if (!parsed.success) {
      return Result.err(new KVError({ key: KEY, message: 'invalid' }));
    }

    return Result.ok(parsed.data);
  });
}`

// Build 1 rewraps the function; its body still speaks better-result until build 2.
const teamsWrapped = `import { Result } from 'better-result';

export const getTeams = Effect.fn('getTeams')(function* (env: Env) {
  const value = yield* Result.await(kvRead(env.CONFIG, KEY, 'json'));
  const parsed = teamsSchema.safeParse(value);
  if (!parsed.success) {
    return Result.err(new KVError({ key: KEY, message: 'invalid' }));
  }

  return Result.ok(parsed.data);
});`

const teamsFn = teamsWrapped
  .replace("yield* Result.await(kvRead(env.CONFIG, KEY, 'json'));", "yield* kvRead(env.CONFIG, KEY, 'json');")
  .replace("return Result.err(new KVError({ key: KEY, message: 'invalid' }));", "return yield* new KVError({ key: KEY, message: 'invalid' });")
  .replace("return Result.ok(parsed.data);", "return parsed.data;")

const teamsAfter = teamsFn.replace("import { Result } from 'better-result';", "import { Effect } from 'effect';")

const teamsMarks = ["✅ `Result.gen` reads like `Effect.gen`", "✅ Errors are already tagged"]
const spanMark = "✅ Spans via `Effect.fn`"
const kvMark = "✅ The KV read is an Effect, so no `Result.await`"

export const effectFnSlide = withMarks(
  stepSlide({
    slug: "consistent-errors",
    title: "better-result made Effect easy to adopt",
    group: G.shines,
    topic: "Dependencies",
    heading: "`better-result` made Effect easy to adopt",
    anchor: "// Load the team list from KV and validate it",
    file: "teams.ts",
    steps: [
      { kind: "code", label: "Before", tone: "before", title: "Before · better-result", code: teamsBefore },
      { kind: "code", label: "Effect.fn", tone: "after", title: "Effect.fn", code: teamsWrapped, diff: true },
      { kind: "code", label: "Yield", tone: "after", title: "Effect.fn", code: teamsFn, diff: true },
      { kind: "code", label: "Dependency", tone: "after", title: "After · Effect", code: teamsAfter, diff: true },
    ],
  }),
  [teamsMarks, [...teamsMarks, spanMark], [...teamsMarks, spanMark, kvMark], [...teamsMarks, spanMark, kvMark, "✅ `better-result` leaves `package.json`"]],
)

const retryBefore = `// Time out and retry a storage call
import pRetry from 'p-retry';
import pTimeout from 'p-timeout';

const withRetry = (fn) => ⟦3⟧
  pRetry(fn, { retries: 3, minTimeout: 100 }); ⟦3⟧
const withTimeout = (fn) => ⟦2⟧
  // ❌ on timeout, fn() keeps running ⟦2,bug⟧
  pTimeout(fn(), { milliseconds: TIMEOUT }); ⟦1,2,bug⟧
const withTimeoutAndRetry = (fn) => ⟦2,3⟧
  withRetry(() => withTimeout(fn)); ⟦2,3⟧

return withTimeoutAndRetry(operation); ⟦1⟧`

const retryAfter = `// Time out and retry a storage call
import { Effect, Schedule } from 'effect';

return operation.pipe( ⟦1⟧
  // ✅ on timeout, operation is interrupted ⟦2⟧
  Effect.timeout(TIMEOUT), ⟦2⟧
  Effect.retry({ ⟦3⟧
    times: 3, ⟦3⟧
    schedule: Schedule.exponential('100 millis'), ⟦3⟧
  }), ⟦3⟧
); ⟦1⟧`

export const scheduleSlide = compareSlide({
  slug: "retry-policies",
  title: "Locality of behavior",
  group: G.shines,
  topic: "Retries",
  heading: "Locality of behavior",
  before: { title: "Before · `p-retry`, `p-timeout`", file: "storage.ts", code: retryBefore },
  after: { title: "After · Effect", file: "storage.ts", code: retryAfter },
  builds: [
    { label: "Before", tone: "before", solo: true, lit: "bug", marks: ["❌ Trace through three wrappers to see the order", "❌ A timed-out attempt keeps running"] },
    { label: "Operation", tone: "after", lit: "1", check: "The operation" },
    { label: "Timeout", tone: "after", lit: "2", check: "The timeout" },
    { label: "Retry", tone: "after", lit: "3", check: "3 retries", marks: ["✅ Reads in the order it runs", "✅ A timeout interrupts the attempt"] },
  ],
})

const limiterBefore = `async function send(url: string, init: RequestInit) {
  const start = Date.now();
  await acquireSlot(init.signal);
  for (let wait = cooldownMs(url); wait > 0; wait = cooldownMs(url)) {
    releaseSlot();
    const waited = Date.now() - start; // ❌ counts time queued for a slot
    if (waited + wait > BUDGET) throw new RateLimited();
    await sleep(wait); // ❌ an abort is ignored here
    await acquireSlot(init.signal);
  }
  try { return await fetch(url, init); } finally { releaseSlot(); }
}
function releaseSlot() { const next = waiters.shift(); next ? next() : active--; }
async function acquireSlot(signal?: AbortSignal) {
  if (active < MAX) { active++; return; }
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const cancel = () => {
    const i = waiters.indexOf(resolve);
    if (i !== -1) { waiters.splice(i, 1); reject(signal?.reason); }
  };
  waiters.push(resolve);
  signal?.addEventListener("abort", cancel, { once: true });
  try { await promise; } finally { signal?.removeEventListener("abort", cancel); }
}`

const limiterAfter = `const semaphore = Semaphore.makeUnsafe(MAX);

const fetchOnce = Effect.fn(function* (url: string, init: RequestInit) {
  const wait = cooldownMs(url);
  if (wait > 0) return yield* new Cooldown({ wait });
  return yield* Effect.promise(() => fetch(url, init));
});

const send = (url: string, init: RequestInit) =>
  semaphore.withPermit(fetchOnce(url, init)).pipe(
    Effect.retry(
      Schedule.during(BUDGET).pipe(
        Schedule.modifyDelay(({ input }: { input: Cooldown }) => Effect.succeed(input.wait)),
      ),
    ),
  );`

const abortBug = "❌ An abort during a cooldown is ignored"
const budgetBug = "❌ Time queued for a slot counts against the budget"

export const semaphoreSlide = withMarks(
  stepSlide({
    slug: "concurrency-limits",
    title: "Effect removes whole classes of bugs",
    group: G.shines,
    topic: "Concurrency",
    heading: "Effect removes whole classes of bugs",
    anchor: "// Cap the requests in flight to a rate-limited API",
    file: "rate-limit.ts",
    steps: [
      { kind: "code", label: "Abort", tone: "gotcha", title: "Before · hand-rolled slots · 23 lines", code: limiterBefore, fail: [8] },
      { kind: "code", label: "Budget", tone: "gotcha", title: "Before · hand-rolled slots · 23 lines", code: limiterBefore, fail: [6] },
      { kind: "code", label: "Semaphore", tone: "after", title: "After · Semaphore · 16 lines", code: limiterAfter, swap: true, mark: [11, 12, 13, 14, 15] },
    ],
  }),
  [[abortBug], [abortBug, budgetBug], ["✅ An abort interrupts the cooldown", "✅ The budget starts at the first cooldown"]],
)

const retryLogs = `const getOrder = (id: string) =>
  fetchOrder(id).pipe(
    Effect.tapError(() => Effect.logWarning("fetchOrder timed out")),
    Effect.retry(
      Schedule.exponential("10 millis").pipe(Schedule.upTo({ times: 3 })),
    ),
    Effect.catchTag("TimeoutError", () => Effect.fail(new OrderUnavailable())),
  );

// In the request handler: the kind of error picks the log level
const order = yield* getOrder(id).pipe(
  Effect.tapErrorTag("OrderUnavailable", () =>
    Effect.logWarning("Order unavailable")),
  Effect.tapDefect(() => Effect.logError("Internal error")),
);`

const timedOut = { level: "warn" as const, text: "fetchOrder timed out" }

export const retryLogSlide = stepSlide({
  slug: "warn-on-retries",
  title: "Each layer logs at its own level",
  group: G.shines,
  topic: "Logging",
  heading: "Each layer logs at its own level",
  anchor: "// Fetch an order, retrying when it times out",
  file: "orders.ts",
  logs: [
    { from: 1, request: "GET /orders/42 → 200", lines: [timedOut, timedOut] },
    { from: 2, request: "GET /orders/13 → 503", lines: [timedOut, timedOut, timedOut, timedOut, { level: "warn", text: "Order unavailable" }] },
    { from: 3, request: "GET /orders/7 → 500", lines: [{ level: "error", text: "Internal error" }] },
  ],
  steps: [
    { kind: "code", label: "Data layer", tone: "after", title: "Retry with logs", code: retryLogs, mark: [1, 2, 3, 4, 5, 6, 7, 8] },
    { kind: "code", label: "Recovers", tone: "after", title: "Retry with logs", code: retryLogs, warn: [3] },
    { kind: "code", label: "Gives up", tone: "after", title: "Retry with logs", code: retryLogs, mark: [7, 12, 13] },
    { kind: "code", label: "Bug", tone: "gotcha", title: "Retry with logs", code: retryLogs, fail: [14] },
  ],
})
