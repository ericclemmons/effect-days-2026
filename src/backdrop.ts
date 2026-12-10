// The backdrop: one WebGL canvas behind the slides, drawn with three.js.
//
// Ported from Maximo Guk's slide deck. It shows a dim
// lattice: repos as dots, teams as small rings joined to the repos they own. Each group of slides
// tints the lattice with its colour and lights the part the group is about:
//
//   none    the cover: nothing lit
//   spread  How it starts: one champion node, and the nodes it spread to, each ring dimmer
//   pipe    Where it shines: a straight run of nodes, one step piped into the next
//   broken  Gotchas: the same run with one link dark and a ring where it broke
//   fence   What we're doing: one node fenced in by the rules around it
//   crowd   Adoption: many nodes lit across the lattice
//
// It is a picture, not a scene in motion. Nothing is drawn while a slide is shown: there is no
// render loop, and the pointer changes nothing. A frame is drawn when the deck moves to another
// slide, for as long as that takes (`BACKDROP_MS`), and when the viewport changes size. The
// lattice drifts sideways by `driftFor()` pixels at most, the tint goes from one group's colour
// to the next, and the lit part hands over. Nothing rotates and nothing zooms.

import { animate, type JSAnimation } from "animejs"
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LineSegments,
  NormalBlending,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three"

export type Lit = "none" | "spread" | "pipe" | "broken" | "fence" | "crowd"

export interface BackdropGroup {
  color: string
  lit: Lit
}

export interface Backdrop {
  resize(width: number, height: number): void
  show(group: number, options: { direction: number; animate: boolean; quiet: boolean }): void
}

/** How long the backdrop takes to go from one slide's picture to the next, in milliseconds. */
export const BACKDROP_MS = 460

/** How far the lattice drifts for one change of slide: 2% of the viewport's width, 26 pixels at most. */
export function driftFor(viewportWidth: number): number {
  return Math.min(26, viewportWidth * 0.02)
}

const SPACING = 118
const HALF_WIDTH = 2400
const HALF_HEIGHT = 1400
const CAMERA_REACH = 560
const FIELD_OF_VIEW = 40
/** Links kept free for the fence and the pipe, whose ends are chosen when they are lit. */
const FENCE = 6
const EXTRA = 8

const KIND = { workspace: 0, account: 1, ring: 2 }

const POINT_VERTEX = `
attribute float aSize;
attribute float aKind;
attribute float aBase;
attribute float aGlow;
uniform float uPixelRatio;
varying float vKind;
varying float vBase;
varying float vGlow;
void main() {
  vKind = aKind;
  vBase = aBase;
  vGlow = aGlow;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio * (1.0 + 1.8 * aGlow * step(aKind, 1.5));
}`

const POINT_FRAGMENT = `
uniform vec3 uColor;
varying float vKind;
varying float vBase;
varying float vGlow;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p) * 2.0;
  float r = 1.0 / (1.0 + 1.8 * vGlow);
  float halo = vGlow * 0.5 * pow(max(0.0, 1.0 - d), 2.0);
  float shape;
  if (vKind < 0.5) {
    shape = max(1.0 - smoothstep(r * 0.72, r, d), halo);
  } else if (vKind < 1.5) {
    shape = max(smoothstep(r * 0.46, r * 0.6, d) * (1.0 - smoothstep(r * 0.84, r, d)), halo);
  } else {
    shape = smoothstep(0.8, 0.86, d) * (1.0 - smoothstep(0.93, 1.0, d));
  }
  float alpha = shape * mix(vBase, 1.0, vGlow);
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.32 * vGlow), alpha);
}`

const LINE_VERTEX = `
attribute float aBase;
attribute float aGlow;
varying float vBase;
varying float vGlow;
void main() {
  vBase = aBase;
  vGlow = aGlow;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const LINE_FRAGMENT = `
uniform vec3 uColor;
varying float vBase;
varying float vGlow;
void main() {
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.2 * vGlow), mix(vBase, 0.85, vGlow));
}`

/** A seeded generator, so the lattice is the same picture on every load. */
function seeded(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

interface Point {
  x: number
  y: number
}

interface Lattice {
  points: Point[]
  workspaces: number
  accounts: number
  links: [number, number][]
  linksOf: number[][]
  ring: number
  firstFence: number
}

function buildLattice(): Lattice {
  const random = seeded(2026)
  const rowHeight = SPACING * 0.866
  const columns = Math.ceil((HALF_WIDTH * 2) / SPACING) + 1
  const rows = Math.ceil((HALF_HEIGHT * 2) / rowHeight) + 1
  const points: Point[] = []
  const at = (row: number, column: number) => row * columns + column
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      points.push({
        x: -HALF_WIDTH + (column + (row % 2) * 0.5) * SPACING + (random() - 0.5) * SPACING * 0.42,
        y: -HALF_HEIGHT + row * rowHeight + (random() - 0.5) * SPACING * 0.42,
      })
    }
  }
  const workspaces = points.length
  const links: [number, number][] = []
  const corners: [number, number, number][] = []
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const here = at(row, column)
      if (column + 1 < columns && random() < 0.5) links.push([here, at(row, column + 1)])
      if (row + 1 >= rows) continue
      const left = column + (row % 2) - 1
      const right = left + 1
      if (left >= 0 && random() < 0.5) links.push([here, at(row + 1, left)])
      if (right < columns && random() < 0.5) links.push([here, at(row + 1, right)])
      if (left >= 0 && right < columns) corners.push([here, at(row + 1, left), at(row + 1, right)])
    }
  }
  let accounts = 0
  for (const [a, b, c] of corners) {
    if (random() >= 0.11) continue
    const account = points.length
    const [pa, pb, pc] = [points[a], points[b], points[c]]
    if (pa === undefined || pb === undefined || pc === undefined) continue
    points.push({ x: (pa.x + pb.x + pc.x) / 3, y: (pa.y + pb.y + pc.y) / 3 })
    links.push([account, a], [account, b], [account, c])
    accounts++
  }
  const ring = points.length
  points.push({ x: 0, y: 0 })
  const linksOf: number[][] = points.map(() => [])
  links.forEach(([a, b], i) => {
    linksOf[a]?.push(i)
    linksOf[b]?.push(i)
  })
  const firstFence = links.length
  for (let i = 0; i < EXTRA; i++) links.push([ring, ring])
  return { points, workspaces, accounts, links, linksOf, ring, firstFence }
}

interface Light {
  point: Float32Array
  line: Float32Array
}

/** The backdrop in `host`, or undefined where there is no WebGL 2: the stylesheet's tint stands in. */
export function createBackdrop(host: HTMLElement, groups: ReadonlyArray<BackdropGroup>): Backdrop | undefined {
  if (!document.createElement("canvas").getContext("webgl2")) return undefined
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power", preserveDrawingBuffer: true })
  } catch {
    return undefined
  }
  renderer.setClearColor(0x000000, 0)
  const canvas = renderer.domElement
  canvas.className = "backdrop"
  canvas.setAttribute("aria-hidden", "true")
  host.prepend(canvas)

  const lattice = buildLattice()
  const { points, links } = lattice
  const colors = groups.map((group) => new Color(group.color))
  const at = (i: number): Point => points[i] ?? { x: 0, y: 0 }

  const pointPositions = new BufferAttribute(new Float32Array(points.length * 3), 3)
  const pointSizes = new Float32Array(points.length)
  const pointKinds = new Float32Array(points.length)
  const pointBases = new Float32Array(points.length)
  const pointGlow = new BufferAttribute(new Float32Array(points.length), 1)
  points.forEach((_, i) => {
    if (i < lattice.workspaces) [pointSizes[i], pointKinds[i], pointBases[i]] = [5, KIND.workspace, 0.34]
    else if (i < lattice.workspaces + lattice.accounts) [pointSizes[i], pointKinds[i], pointBases[i]] = [9, KIND.account, 0.3]
    else [pointSizes[i], pointKinds[i], pointBases[i]] = [58, KIND.ring, 0]
  })
  const linePositions = new BufferAttribute(new Float32Array(links.length * 6), 3)
  const lineBases = new Float32Array(links.length * 2)
  const lineGlow = new BufferAttribute(new Float32Array(links.length * 2), 1)
  links.forEach((_, i) => {
    const base = i >= lattice.firstFence ? 0 : 0.11
    lineBases[i * 2] = lineBases[i * 2 + 1] = base
  })

  function place(): void {
    const pointArray = pointPositions.array as Float32Array
    const lineArray = linePositions.array as Float32Array
    points.forEach((point, i) => {
      pointArray[i * 3] = point.x
      pointArray[i * 3 + 1] = point.y
    })
    links.forEach(([a, b], i) => {
      lineArray[i * 6] = at(a).x
      lineArray[i * 6 + 1] = at(a).y
      lineArray[i * 6 + 3] = at(b).x
      lineArray[i * 6 + 4] = at(b).y
    })
    pointPositions.needsUpdate = linePositions.needsUpdate = true
  }
  place()

  const firstColor = groups[0]?.color ?? "#f6821f"
  const pointColor = new Color(firstColor)
  const lineColor = new Color(firstColor)
  const pointMaterial = new ShaderMaterial({
    uniforms: { uColor: { value: pointColor }, uPixelRatio: { value: 1 } },
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: NormalBlending,
  })
  const lineMaterial = new ShaderMaterial({
    uniforms: { uColor: { value: lineColor } },
    vertexShader: LINE_VERTEX,
    fragmentShader: LINE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: NormalBlending,
  })
  const pointGeometry = new BufferGeometry()
    .setAttribute("position", pointPositions)
    .setAttribute("aSize", new BufferAttribute(pointSizes, 1))
    .setAttribute("aKind", new BufferAttribute(pointKinds, 1))
    .setAttribute("aBase", new BufferAttribute(pointBases, 1))
    .setAttribute("aGlow", pointGlow)
  const lineGeometry = new BufferGeometry()
    .setAttribute("position", linePositions)
    .setAttribute("aBase", new BufferAttribute(lineBases, 1))
    .setAttribute("aGlow", lineGlow)
  const scene = new Scene()
  const lines = new LineSegments(lineGeometry, lineMaterial)
  const dots = new Points(pointGeometry, pointMaterial)
  lines.frustumCulled = dots.frustumCulled = false
  scene.add(lines, dots)
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 10000)

  let width = 0
  let height = 0
  let group = 0
  let quiet = false
  let lit: Light | undefined
  let cameraX = 0
  let frames = 0
  let running: JSAnimation | undefined

  function draw(): void {
    camera.position.x = cameraX
    renderer.render(scene, camera)
    canvas.dataset.frames = String(++frames)
    canvas.dataset.cameraX = cameraX.toFixed(2)
  }

  function nearest(x: number, y: number, from: number, to: number): number {
    let best = from
    let bestDistance = Infinity
    for (let i = from; i < to; i++) {
      const distance = (at(i).x - x) ** 2 + (at(i).y - y) ** 2
      if (distance < bestDistance) [best, bestDistance] = [i, distance]
    }
    return best
  }

  const other = (link: number, point: number): number => {
    const [a, b] = links[link] ?? [point, point]
    return a === point ? b : a
  }
  const linksOf = (point: number): number[] => lattice.linksOf[point] ?? []

  /** A straight run of `count` nodes heading right from a place, each joined to the next by a link of its own. */
  function run(x: number, y: number, count: number): { nodes: number[]; joins: number[] } {
    const nodes: number[] = []
    for (let k = 0; nodes.length < count && k < count * 2; k++) {
      const node = nearest(x + k * SPACING, y - k * SPACING * 0.12, 0, lattice.workspaces)
      if (!nodes.includes(node)) nodes.push(node)
    }
    const joins = nodes.slice(1).map((node, i) => {
      const link = lattice.firstFence + i
      links[link] = [nodes[i] ?? node, node]
      return link
    })
    return { nodes, joins }
  }

  function lightFor(kind: Lit, x: number): Light {
    const point = new Float32Array(points.length)
    const line = new Float32Array(links.length * 2)
    const anchorX = x + width * 0.34
    const anchorY = height * 0.3
    const lightLink = (link: number, glow: number) => {
      line[link * 2] = line[link * 2 + 1] = Math.max(line[link * 2] ?? 0, glow)
    }
    const lightPoint = (i: number, glow: number) => {
      point[i] = Math.max(point[i] ?? 0, glow)
    }
    if (kind === "spread") {
      // The champion, and a branching tree of the nodes it reached, each ring dimmer.
      const champion = nearest(anchorX, anchorY, 0, lattice.workspaces)
      lightPoint(champion, 1)
      let edge = [champion]
      const reached = new Set(edge)
      for (const glow of [0.78, 0.52, 0.32]) {
        const next: number[] = []
        for (const from of edge) {
          const onward = linksOf(from)
            .map((link) => ({ link, to: other(link, from) }))
            .filter(({ to }) => !reached.has(to) && to < lattice.workspaces + lattice.accounts)
            .slice(0, 2)
          for (const { link, to } of onward) {
            reached.add(to)
            lightLink(link, glow * 0.85)
            lightPoint(to, glow)
            next.push(to)
          }
        }
        edge = next
      }
    } else if (kind === "pipe" || kind === "broken") {
      const { nodes, joins } = run(anchorX - Math.min(width * 0.26, 340), anchorY, 5)
      const breakAt = kind === "broken" ? Math.min(2, joins.length - 1) : -1
      nodes.forEach((node, i) => lightPoint(node, breakAt >= 0 && i > breakAt ? 0.55 : 1))
      joins.forEach((link, i) => {
        if (i !== breakAt) lightLink(link, breakAt >= 0 && i > breakAt ? 0.5 : 0.9)
      })
      if (breakAt >= 0) {
        const broken = nodes[breakAt] ?? nodes[0] ?? 0
        points[lattice.ring] = { ...at(broken) }
        lightPoint(lattice.ring, 1)
      }
      place()
    } else if (kind === "fence") {
      // One node, and a ring of its six nearest neighbours joined into a fence round it.
      const middle = nearest(anchorX, anchorY, 0, lattice.workspaces)
      lightPoint(middle, 1)
      const centre = at(middle)
      const distance = (i: number) => (at(i).x - centre.x) ** 2 + (at(i).y - centre.y) ** 2
      const angle = (i: number) => Math.atan2(at(i).y - centre.y, at(i).x - centre.x)
      const around = Array.from({ length: lattice.workspaces }, (_, i) => i)
        .filter((i) => i !== middle)
        .sort((a, b) => distance(a) - distance(b))
        .slice(0, FENCE)
        .sort((a, b) => angle(a) - angle(b))
      around.forEach((node, i) => {
        const link = lattice.firstFence + i
        links[link] = [node, around[(i + 1) % around.length] ?? node]
        lightLink(link, 0.8)
        lightPoint(node, 0.7)
      })
      for (const link of linksOf(middle)) lightLink(link, 0.3)
      place()
    } else if (kind === "crowd") {
      // Many nodes across the view, lit at different strengths.
      const random = seeded(13)
      for (let i = 0; i < lattice.workspaces + lattice.accounts; i++) {
        const p = at(i)
        if (Math.abs(p.x - x) > width * 0.6 || Math.abs(p.y) > height * 0.6) continue
        if (random() < 0.2) lightPoint(i, 0.65 + random() * 0.35)
      }
      links.forEach(([a, b], i) => {
        if ((point[a] ?? 0) > 0 && (point[b] ?? 0) > 0) lightLink(i, 0.55)
      })
    }
    return { point, line }
  }

  function dimmed(light: Light, isQuiet: boolean): Light {
    return isQuiet ? { point: light.point.map((glow) => glow * 0.33), line: light.line.map((glow) => glow * 0.33) } : light
  }

  function apply(color: Color, light: Light): void {
    pointColor.copy(color)
    lineColor.copy(color)
    ;(pointGlow.array as Float32Array).set(light.point)
    ;(lineGlow.array as Float32Array).set(light.line)
    pointGlow.needsUpdate = lineGlow.needsUpdate = true
  }

  const colorOf = (i: number): Color => colors[i] ?? new Color(firstColor)
  const litOf = (i: number): Lit => groups[i]?.lit ?? "none"

  return {
    resize(nextWidth, nextHeight) {
      if (nextWidth === width && nextHeight === height) return
      ;[width, height] = [nextWidth, nextHeight]
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height, false)
      const ratioUniform = pointMaterial.uniforms.uPixelRatio
      if (ratioUniform !== undefined) ratioUniform.value = ratio
      camera.aspect = width / height
      camera.position.z = height / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360)
      camera.far = camera.position.z * 2
      camera.updateProjectionMatrix()
      running?.cancel()
      running = undefined
      lit = lightFor(litOf(group), cameraX)
      apply(colorOf(group), dimmed(lit, quiet))
      draw()
    },

    show(next, { direction, animate: animated, quiet: nextQuiet }) {
      running?.cancel()
      running = undefined
      const fromX = cameraX
      const toX = Math.max(-CAMERA_REACH, Math.min(CAMERA_REACH, cameraX + Math.sign(direction) * driftFor(width)))
      const fromColor = pointColor.clone()
      const fromPoint = (pointGlow.array as Float32Array).slice()
      const fromLine = (lineGlow.array as Float32Array).slice()
      if (next !== group || lit === undefined) lit = lightFor(litOf(next), toX)
      group = next
      quiet = nextQuiet
      const light = dimmed(lit, quiet)
      if (!animated || width === 0) {
        cameraX = toX
        apply(colorOf(next), light)
        if (width !== 0) draw()
        return
      }
      const progress = { t: 0 }
      const target = colorOf(next)
      const frame = () => {
        const { t } = progress
        cameraX = fromX + (toX - fromX) * t
        pointColor.lerpColors(fromColor, target, t)
        lineColor.copy(pointColor)
        const glowPoints = pointGlow.array as Float32Array
        const glowLines = lineGlow.array as Float32Array
        for (let i = 0; i < fromPoint.length; i++) glowPoints[i] = (fromPoint[i] ?? 0) + ((light.point[i] ?? 0) - (fromPoint[i] ?? 0)) * t
        for (let i = 0; i < fromLine.length; i++) glowLines[i] = (fromLine[i] ?? 0) + ((light.line[i] ?? 0) - (fromLine[i] ?? 0)) * t
        pointGlow.needsUpdate = lineGlow.needsUpdate = true
        draw()
      }
      running = animate(progress, {
        t: 1,
        duration: BACKDROP_MS,
        ease: "inOutQuad",
        onUpdate: frame,
        onComplete: () => {
          progress.t = 1
          frame()
          running = undefined
        },
      })
    },
  }
}
