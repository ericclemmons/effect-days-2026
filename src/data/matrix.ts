// Reach by layer for every app or package with Effect in a team repo, from the research data
// (see NOTES.md, slide 5). One row per app, sorted by overall reached %, highest first. No names.
// Each cell is the rounded share of that layer's code files that Effect reaches; `null` means
// the app has no code in that layer.

export type LayerKey = "iac" | "tooling" | "backend" | "tests" | "ui"

export const layerKeys: ReadonlyArray<LayerKey> = ["iac", "tooling", "backend", "tests", "ui"]

/** Reached % per layer, in `layerKeys` order. */
export const reachByApp: ReadonlyArray<readonly [number | null, number | null, number | null, number | null, number | null]> = [
  [null, 100, null, null, null],
  [null, 50, 100, 100, null],
  [null, 0, 100, 100, null],
  [null, 20, 100, 90, null],
  [null, 0, 96, 100, null],
  [100, 0, 92, 94, null],
  [null, 100, 91, null, null],
  [null, 100, 78, 100, null],
  [null, 0, 90, 91, null],
  [null, 100, 94, 14, null],
  [null, 0, 98, 63, null],
  [null, 0, 89, 54, null],
  [null, 0, 95, 48, null],
  [null, 67, 100, 60, null],
  [null, 33, 85, 62, 68],
  [null, 0, 84, 73, null],
  [67, null, null, null, null],
  [null, 0, 100, 100, null],
  [null, 69, 80, 33, null],
  [null, 70, 89, 37, 0],
  [null, 0, 86, 33, null],
  [null, 77, null, 22, null],
  [null, 33, 71, 25, null],
  [100, 0, 71, 100, 14],
  [null, 0, 71, 25, null],
  [null, 75, 50, 0, null],
  [null, 0, 77, 18, 0],
  [null, 7, 93, 16, null],
  [null, 0, 75, 17, null],
  [null, 0, 86, 0, 8],
  [null, 0, 21, 0, 0],
  [100, null, 0, 0, null],
  [null, 5, null, 0, null],
  [null, 0, 7, 0, 0],
]

/** Reached % pooled over every file of every app above. */
export const pooledReach: Readonly<Record<LayerKey, number>> = { iac: 86, tooling: 36, backend: 75, tests: 36, ui: 10 }
