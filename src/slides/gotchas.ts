// Gotchas, each with its fix on the same slide. Errors: a ported try/catch keeps its catch-all
// (first), then `ten-ways` (the error type each shape leaves), then an entrypoint whose inferred
// error type grows. Every type and outcome shown is verified against effect 4.1.4; provenance
// is in NOTES.md.

import "../css/gotchas.css"
import { highlightBlock } from "../highlight.ts"
import { G, rise, slide, type Slide } from "../kit.ts"
import { stepSlide } from "../step-slide.ts"
import { el, rich } from "../ui.ts"

const tryCatch = `async function profile(id: string) {
  try {
    return toProfile(await getUser(id));
  } catch (error) {
    console.error("Profile not found", error);
    return guestProfile;
  }
}`

const exits = (rows: ReadonlyArray<string>) => ["", "// getUser fails with → profile exits with", ...rows].join("\n")
const guest = (tag: string, mark: string) => `// ${tag.padEnd(18)} → Exit.succeed(guestProfile) ${mark}`
const failed = (tag: string) => `// ${tag.padEnd(18)} → Exit.fail(${tag}) ✅`

const port = (handler: string, rows: ReadonlyArray<string>) => `const profile = Effect.fn("profile")(function* (id: string) {
  return yield* getUser(id).pipe(
    Effect.map(toProfile),
${handler}
  );
});
${exits(rows)}`

const catchAll = `    Effect.catch((error) => {
      console.error("Profile not found", error);
      return Effect.succeed(guestProfile);
    }),`

export const catchAllSlide = stepSlide({
  slug: "catch-all-to-null",
  title: "Porting try/catch ports its bugs",
  group: G.gotchas,
  topic: "Error handling",
  heading: "Porting try/catch ports its bugs",
  anchor: "// Show the signed-in user's profile, or a guest profile",
  file: "profile.ts",
  steps: [
    {
      kind: "code",
      label: "try/catch",
      tone: "before",
      title: "Before · try/catch",
      code: tryCatch,
      warn: [4],
    },
    {
      kind: "code",
      label: "Effect port",
      tone: "gotcha",
      title: "Effect port",
      code: port(catchAll, [guest("NotFound", "✅")]),
      swap: true,
      warn: [4],
    },
    {
      kind: "code",
      label: "Unauthorized",
      tone: "gotcha",
      title: "Effect port",
      code: port(catchAll, [guest("NotFound", "✅"), guest("Unauthorized", "❌")]),
      diff: true,
      settled: true,
      warn: [4],
      fail: [13],
    },
    {
      kind: "code",
      label: "Timeout",
      tone: "gotcha",
      title: "Effect port",
      code: port(catchAll, [guest("NotFound", "✅"), guest("Unauthorized", "❌"), guest("Timeout", "❌")]),
      diff: true,
      settled: true,
      warn: [4],
      fail: [13, 14],
      note: "~60% of our Effect projects use a catch-all.",
    },
    {
      kind: "code",
      label: "Fix",
      tone: "fix",
      title: "Fix",
      code: port(`    Effect.catchTags({
      NotFound: (error) => {
        console.error("Profile not found", error);
        return Effect.succeed(guestProfile);
      },
    }),`, [guest("NotFound", "✅"), failed("Unauthorized"), failed("Timeout")]),
      diff: true,
    },
  ],
})

// The goal and the five shapes, each written as we found it, except that rows 3–5 carry a slip
// (illustrative). The error type each leaves is checked exactly with tsc (NOTES.md, `ten-ways`).
const david = "David Wirth, Cloudflare Dashboard"
const fiveWays: ReadonlyArray<{ code: string; left: string; ok: boolean }> = [
  { code: `getUser(id).pipe(Effect.catchTag("NotFound", () => Effect.succeed(null)))`, left: "Unauthorized | Timeout", ok: true },
  { code: `getUser(id).pipe(Effect.catchTags({ NotFound: () => Effect.succeed(null) }))`, left: "Unauthorized | Timeout", ok: true },
  { code: `getUser(id).pipe(Effect.catch((e) => e._tag === "NotFound" ? Effect.succeed(null) : Effect.die(e)))`, left: "never", ok: false },
  { code: `getUser(id).pipe(Effect.catchIf((e) => e._tag !== "Unauthorized", () => Effect.succeed(null)))`, left: "Unauthorized", ok: false },
  {
    code: `Effect.gen(function* () {
  const result = yield* Effect.result(getUser(id))
  if (Result.isSuccess(result)) return result.success
  if (result.failure._tag === "NotFound") return null
  return yield* Effect.fail(new Error("getUser failed"))
})`,
    left: "Error",
    ok: false,
  },
]

/** David's quote over five shapes of one error handler. Build 1 shows the error type each leaves
 * and picks `catchTags`. */
export function tenWaysSlide(): Slide {
  const cell = (text: string, kind: string) => el("span", { class: `gap-cell ${kind}`, text })
  const view = el("div", { class: "agents-view gap-view" }, [
    el("blockquote", { class: "gap-quote" }, rich("“10 different ways to do the exact same thing.”")),
    el("p", { class: "quote-by", text: `— ${david}` }),
    el("pre", { class: "gap-goal" }, [el("code", { html: highlightBlock("// getUser(id): Effect<User, NotFound | Unauthorized | Timeout>\n// Goal: NotFound → null. Unauthorized and Timeout still fail.") })]),
    el("div", { class: "gap-ways" }, [
      el("div", { class: "gap-head" }, [cell("Typo caught", ""), cell("Errors left", "gap-type")]),
      ...fiveWays.map(({ code, left, ok }, i) =>
        el("pre", { class: `gap-way${i === 1 ? " is-pick" : ""}${ok ? "" : " is-wrong"}` }, [
          el("code", { html: highlightBlock(code) }),
          el("span", { class: "gap-checks" }, [cell("✅", "is-yes"), cell(`${left} ${ok ? "✅" : "❌"}`, `gap-type ${ok ? "is-yes" : "is-no"}`)]),
        ]),
      ),
    ]),
  ])
  return slide(
    {
      slug: "ten-ways",
      title: "10 different ways to do the exact same thing",
      group: G.gotchas,
      kind: "quote agents",
      topic: "In their words",
      steps: 1,
      onStep(index) {
        view.classList.toggle("is-picked", index === 1)
      },
    },
    [rise(view)],
  )
}

const handler = (signature: string, inferred: string, cases: ReadonlyArray<string>) => `const reply = (status: number, error: string) =>
  Effect.succeed(Response.json({ error }, { status }));

// handler(req): ${inferred}
const handler = (req: Request)${signature} =>
  getUser(req).pipe(
    Effect.map((user) => Response.json(user)),${
      cases.length === 0
        ? ""
        : `
    Effect.catchTags({
${cases.map((line) => `      ${line}`).join("\n")}
    }),`
    }
  );`

const notFound = `NotFound: () => reply(404, "Not found"),`
const grownType = "Effect<Response, Unauthorized | Timeout> ⚠️"
const unhandled = handler("", "Effect<Response, NotFound> ⚠️", [])
const v1 = handler("", "Effect<Response, never> ✅", [notFound])
const grown = handler("", grownType, [notFound])
const annotated = handler(": Effect.Effect<Response, never>", grownType, [notFound])
const handled = handler(": Effect.Effect<Response, never>", "Effect<Response, never> ✅", [notFound, `Unauthorized: () => reply(401, "Unauthorized"),`, `Timeout: () => reply(504, "Timeout"),`])

export const errorContractSlide = stepSlide({
  slug: "error-contracts",
  title: "Handle every error at the entrypoint",
  group: G.gotchas,
  topic: "Error handling",
  heading: "Handle every error at the entrypoint",
  anchor: "// Answer an API request for a user, always with JSON",
  file: "users.ts",
  steps: [
    {
      kind: "code",
      label: "Effect<A, E, R>",
      tone: "before",
      title: "Entrypoint",
      code: unhandled,
      mark: [4],
      note: ["`Effect<A, E, R>`", "A: Success", "E: Error", "R: Requirements"],
    },
    {
      kind: "code",
      label: "Works",
      tone: "before",
      title: "Entrypoint",
      code: v1,
      diff: true,
      settled: true,
      note: "✅ `NotFound` → `404`",
    },
    {
      kind: "code",
      label: "getUser changes",
      tone: "gotcha",
      title: "Entrypoint",
      code: grown,
      diff: true,
      note: "⚠️ only `getUser` changed",
    },
    {
      kind: "code",
      label: "At runtime",
      tone: "gotcha",
      title: "Entrypoint",
      code: grown,
      runtime: "No token → `500 Internal Server Error`.",
      note: "❌ the client expected `401`",
    },
    {
      kind: "code",
      label: "Annotate",
      tone: "fix",
      title: "Entrypoint",
      code: annotated,
      diff: true,
      problem: "Type 'Unauthorized | Timeout' is not assignable to type 'never'.",
      note: "✅ nothing escapes the handler",
    },
    {
      kind: "code",
      label: "Handle all",
      tone: "fix",
      title: "Entrypoint",
      code: handled,
      diff: true,
      note: "✅ the next new error fails the build",
    },
  ],
})

// What the client got, from `curl -i` against the slide's code in a Worker (NOTES.md).
withResponse(errorContractSlide, 3, "fail", ["HTTP/1.1 500 Internal Server Error", "content-type: text/plain;charset=UTF-8", "", "Unauthorized", "    at async Object.fetch (…)"])
withResponse(errorContractSlide, 5, "ok", ["HTTP/1.1 401 Unauthorized", "content-type: application/json", "", `{"error":"Unauthorized"}`])

function withResponse(target: Slide, step: number, tone: "fail" | "ok", lines: ReadonlyArray<string>): void {
  const [status = "", ...rest] = lines
  target.panel.querySelectorAll(".step-aside-view")[step]?.append(
    el("div", { class: "http-response" }, [
      el("div", { class: "http-request", text: "No token" }),
      el("div", { class: `http-status is-${tone}`, text: status }),
      ...rest.map((line) => el("div", { class: "http-line", text: line === "" ? "\u200b" : line })),
    ]),
  )
}

/** Cut for time (see NOTES.md); kept so it can go back in. */
export const permitSlide = stepSlide({
  slug: "interruption-frees-permit",
  title: "Interruption frees the permit early",
  group: G.gotchas,
  topic: "Interruption",
  heading: "Interruption frees the permit early",
  anchor: "// Send one request while holding a permit",
  file: "rate-limit.ts",
  steps: [
    {
      kind: "code",
      label: "Mistake",
      tone: "gotcha",
      title: "Mistake",
      code: `const slot = yield* this.#semaphore.withPermits(1)(
  Effect.gen({ self: this }, function* (this: RateLimiter) {
    const now = this.#now();
    const waitMs = this.#requiredWaitMs(route, now);

    if (waitMs > 0) return { kind: "wait" as const, waitMs };

    this.#reserve(route, now);

    const response = yield* Effect.tryPromise({
      try: () => fetchOnce(url, init),
      catch: (cause) => new FetchError({ cause }),
    });

    return { kind: "sent" as const, response };
  }),
);`,
      warn: [10],
      note: "An aborted request returns the permit at once, but its fetch keeps running: 2 in flight in a pool of 1.",
    },
  ],
})

/** Cut for time (see NOTES.md); kept so it can go back in. */
export const raceAllSlide = stepSlide({
  slug: "race-all",
  title: "raceAll waits for the first success",
  group: G.gotchas,
  topic: "Semantics",
  heading: "`raceAll` waits for the first success",
  anchor: "// Fail as soon as any process exits",
  file: "local-stack.ts",
  steps: [
    {
      kind: "code",
      label: "Mistake",
      tone: "gotcha",
      title: "Mistake",
      code: `const failure = Effect.raceAll(
  processes.map((process) =>
    process.exited.pipe(
      Effect.orElseSucceed(() => -1),
      Effect.flatMap((code) =>
        Effect.fail(new StackError(\`\${process.name} exited: \${code}\`))),
    ),
  ),
);`,
      warn: [1],
      note: "`raceAll` is like `Promise.any`: it waits for a success, so one crash leaves it waiting.",
    },
  ],
})
