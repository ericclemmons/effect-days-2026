// Copied verbatim from a re-run LSP capture (round 14, positions widened in round 15): repros/lsp-demo/capture.mjs → capture.json
// (see NOTES.md, the language service slide). tsc 7.0.2 --lsp vs effect-tsgo tsc --lsp
// (@effect/tsgo 0.73.2), effect 4.1.4.

export const packagesSource = `export const getPackument = Effect.fn("getPackument")(function* (name: string) {
  const upstream = yield* Upstream
  const url = \`\${upstream.baseUrl}/\${name}\`
  const json = yield* Effect.tryPromise({
    try: () => upstream.fetch(url).then((res) => res.json()),
    catch: (cause) => UpstreamError.make({ url, cause }),
  })
  return yield* Schema.decodeUnknownEffect(Packument)(json)
})

export const warmCache = Effect.fn("warmCache")(function* (names: ReadonlyArray<string>) {
  for (const name of names) {
    getPackument(name)
  }
  yield Effect.logInfo("warmed", names.length)
})`

/** src/packages.ts starts this excerpt at line 18. */
export const packagesFirstLine = 18

export interface CapturedTypes {
  /** 1-based position of the request, as an editor shows it. */
  readonly line: number
  readonly column: number
  /** The two markdown code blocks of @effect/tsgo's answer. tsc 7.0.2 returns null at each position. */
  readonly signature: string
  readonly parameters: string
}

/** @effect/tsgo 0.73.2, textDocument/hover on the three `yield*`s of src/packages.ts. */
export const effectTypes: readonly [CapturedTypes, CapturedTypes, CapturedTypes] = [
  {
    line: 19,
    column: 20,
    signature: "(yield*) typeof Upstream",
    parameters: `/* Effect Type Parameters */
type Success = { readonly baseUrl: string; readonly fetch: (url: string) => Promise<Response>; }
type Failure = never
type Requirements = Upstream`,
  },
  {
    line: 21,
    column: 16,
    signature: "(yield*) Effect<any, UpstreamError, never>",
    parameters: `/* Effect Type Parameters */
type Success = any
type Failure = UpstreamError
type Requirements = never`,
  },
  {
    line: 25,
    column: 10,
    signature: `(yield*) Effect<{ readonly name: string; readonly "dist-tags": { readonly [x: string]: string; }; }, SchemaError, never>`,
    parameters: `/* Effect Type Parameters */
type Success = { readonly name: string; readonly "dist-tags": { readonly [x: string]: string; }; }
type Failure = SchemaError
type Requirements = never`,
  },
]

export interface CapturedDiagnostic {
  /** 1-based line and column, as an editor shows them. */
  readonly line: number
  readonly column: number
  readonly length: number
  readonly code: number
  readonly message: string
}

/** @effect/tsgo 0.73.2, textDocument/diagnostic on src/packages.ts. Both severity 1 (error).
 * tsc 7.0.2 returns no items. */
export const effectDiagnostics: ReadonlyArray<CapturedDiagnostic> = [
  {
    line: 30,
    column: 5,
    length: 18,
    code: 377001,
    message: "This Effect value is neither yielded nor used in an assignment. effect(floatingEffect)",
  },
  {
    line: 32,
    column: 3,
    length: 5,
    code: 377008,
    message: "This uses `yield` for an `Effect` value. `yield*` is the Effect-aware form in this context. effect(missingStarInYieldEffectGen)",
  },
]
