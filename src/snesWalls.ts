import { boundaries, segments, type Point } from './boundaries.ts'
import { alignSnesLimits } from './snesLimits.ts'

// $00:974F tests one bit per triangle. In native (u,v) coordinates v grows
// north, so $20, $80, $08, $02 correspond to west, north, east, south.
// The other four bits indicate surface properties, not collision barriers.
const sides = [0x20, 0x80, 0x08, 0x02]
const stride = 89 // 44 cells on a half-cell lattice, including both endpoints
type Project = (u: number, v: number) => Point

// The SNES projects a skewed lattice past both ends of its 256-pixel
// playfield. Close those open sides at the edge of the visible dirt.
function crop(path: Point[], side: number) {
  const clipped: Point[] = []
  const inside = (x: number) => side === 0 ? x >= side : x <= side
  let a = path[path.length - 1]
  for (const b of path) {
    if (inside(a.x) !== inside(b.x) && a.x !== side && b.x !== side) {
      clipped.push({ x: side, y: a.y + (b.y - a.y) * (side - a.x) / (b.x - a.x) })
    }
    if (inside(b.x)) clipped.push(b)
    a = b
  }
  return clipped
}

function contours(flags: readonly number[], project: Project) {
  if (flags.length !== 44 * 44) throw new Error('Invalid SNES collision map')
  // Add directed edges of open triangles and cancel shared faces. Winding
  // keeps the road to the right of every front-facing rail on screen.
  const edges = new Set<number>()
  const size = stride * stride
  function edge(a: number, b: number) {
    if (!edges.delete(b * size + a)) edges.add(a * size + b)
  }
  for (let i = 0; i < flags.length; i++) {
    const origin = 2 * (i % 44 + Math.floor(i / 44) * stride)
    const center = origin + stride + 1
    const corners = [origin, origin + 2 * stride, origin + 2 * stride + 2, origin + 2]
    for (let k = 0; k < 4; k++) {
      if (flags[i] & sides[k]) continue
      const a = corners[k], b = corners[(k + 1) % 4]
      edge(a, b)
      edge(b, center)
      edge(center, a)
    }
  }
  const next = new Map<number, number>()
  for (const key of edges) next.set(Math.floor(key / size), key % size)
  if (next.size !== edges.size) throw new Error('Ambiguous SNES rail junction')
  const paths: Point[][] = []
  while (next.size) {
    const first = next.keys().next().value!
    const path: Point[] = []
    let key = first
    do {
      const target = next.get(key)
      if (target === undefined) throw new Error('Open SNES rail')
      path.push(project((key % stride) / 2, Math.floor(key / stride) / 2))
      next.delete(key)
      key = target
    } while (key !== first)
    // Sidewinder and Wipeout each have an isolated patch of empty padding
    // at the far edge of the table. Neither can fit a truck.
    if (path.length <= 4) continue
    const clipped = crop(crop(path, 0), 256)
    paths.push(clipped.filter((p, i) => {
      const a = clipped[(i + clipped.length - 1) % clipped.length], b = clipped[(i + 1) % clipped.length]
      return Math.abs((a.x - p.x) * (b.y - p.y) - (a.y - p.y) * (b.x - p.x)) > 1e-8
    }))
  }
  return paths
}

function crossing(path: Point[], other = path) {
  const first = segments(path), second = other === path ? first : segments(other)
  // Resolve local corners before wider crossings around a short rail.
  const same = first === second
  const limit = same ? Math.floor(first.length / 2) : second.length - 1
  for (let k = same ? 2 : 0; k <= limit; k++) {
    for (let i = 0; i < first.length; i++) {
      const j = same ? (i + k) % first.length : k
      const a = first[i], b = second[j]
      const cross = a.dx * b.dy - a.dy * b.dx
      if (Math.abs(cross) < 1e-8) continue
      const dx = b.a.x - a.a.x, dy = b.a.y - a.a.y
      const t = (dx * b.dy - dy * b.dx) / cross
      const u = (dx * a.dy - dy * a.dx) / cross
      if (t < 0 || u < 0 || t > 1 || u > 1) continue
      return { i, j, p: { x: a.a.x + a.dx * t, y: a.a.y + a.dy * t } }
    }
  }
}

// A short notch narrower than a truck disappears when the walls move in.
// Trim the folded tip at the intersection of the two neighboring spans.
function trimNotches(path: Point[]): Point[] {
  const hit = crossing(path)
  if (!hit) return path
  const { i, j, p } = hit
  return trimNotches(j < i ? [p, ...path.slice(j + 1, i + 1)]
    : [...path.slice(0, i + 1), p, ...path.slice(j + 1)])
}

function inset(path: Point[]) {
  const clearance = 4.5
  const lines = segments(path)
  const corners = lines.flatMap((b, i) => {
    const a = lines[(i + lines.length - 1) % lines.length], p = b.a
    const cross = a.nx * b.ny - a.ny * b.nx, dot = a.nx * b.nx + a.ny * b.ny
    if (cross >= 0) {
      // Keep both offset spans intact until trimming. A very short
      // span can disappear altogether under the adjacent rounded tip.
      return [
        { x: p.x + a.nx * clearance, y: p.y + a.ny * clearance },
        p,
        { x: p.x + b.nx * clearance, y: p.y + b.ny * clearance },
      ]
    }
    // Sweep the truck's radius around the tips of dividers and obstacles.
    const angle = Math.atan2(a.ny, a.nx), span = Math.atan2(cross, dot)
    const count = Math.ceil(Math.abs(span) * 5)
    return Array.from({ length: count + 1 }, (_, n) => {
      const theta = angle + span * n / count
      return { x: p.x + clearance * Math.cos(theta), y: p.y + clearance * Math.sin(theta) }
    })
  })
  const outline = trimNotches(corners)
  return outline.filter((a, i) => {
    const b = outline[(i + 1) % outline.length]
    return Math.hypot(a.x - b.x, a.y - b.y) > 1e-6
  })
}

export function snesBoundaries(flags: readonly number[], project: Project, course = '') {
  const rails = contours(flags, project)
  if (course) alignSnesLimits(course, rails)
  const contactPaths: Point[][] = []
  for (const rail of rails) {
    let path = inset(rail)
    // On Boulder Hill a pair of barriers are only 8.75 pixels apart.
    // Join their overlapping outlines so the overlap stays impassable.
    for (let k = contactPaths.length - 1; k >= 0; k--) {
      const other = contactPaths[k]
      const hit = crossing(path, other)
      if (!hit) continue
      const { i, j, p } = hit
      path = trimNotches([
        ...path.slice(0, i + 1), p, ...other.slice(j + 1), ...other.slice(0, j + 1), p, ...path.slice(i + 1),
      ])
      contactPaths.splice(k, 1)
    }
    contactPaths.push(path)
  }
  return { rails, ...boundaries(contactPaths) }
}
