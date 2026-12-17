import { track } from './data.ts'
import type { World, Wall } from './types.ts'

const { heights, terrain, interpolation, horizontal, oblique, falling, rising, vertical } = track
const origin = track.origin[0]
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v))

function delta(a: number, b: number, phase: number) {
  const offset = ((Math.abs(b - a) << 3) | (phase & 7)) & 255
  return b < a ? -interpolation[offset] : interpolation[offset]
}

// Bank 2 $8A40. Row addressing subtracts the course origin, but the interpolation
// phase still uses the low bits of *absolute* y. Preserve both ADC carry bits.
function sample(x: number, y: number) {
  x = Math.floor(clamp(x, 255))
  y = Math.floor(clamp(y - origin, 143)) + origin
  const i = ((y - origin) >> 3) * 32 + (x >> 3)
  const a = heights[i]
  const dx = delta(a, heights[i + ((i & 31) === 31 ? 0 : 1)], x)
  const dy = delta(a, heights[i + 32], y)
  const sum = (dx & 255) + (dy & 255)
  const z = (((sum + (sum >> 8) + 64) & 255) >> 1) - 32
  return {
    height: a + z + Number(z >= 0),
    terrain: (terrain[i >> 1] >> (i & 1 ? 0 : 4)) & 15
  }
}

// Interpolate the same grid continuously for the ground mesh.
export function sampleHeight(x: number, y: number) {
  const u = clamp(x / 8, 31)
  const v = clamp((y - origin) / 8, 18)
  const col = Math.min(30, Math.floor(u))
  const row = Math.min(17, Math.floor(v))
  const i = row * 32 + col
  const a = heights[i] + (heights[i + 1] - heights[i]) * (u - col)
  const b = heights[i + 32] + (heights[i + 33] - heights[i + 32]) * (u - col)
  return 1 + a + (b - a) * (v - row)
}

// A band tests c <= ax+by < c+width (mod 256) inside its finite range.
// Each line below selects the exposed side of that band. Multiples of 256
// unwrap the particular on-course section, e.g. x + y/2 = 44 + 256.
function decode(table: number[], a: number, b: number, width: number, stride = 3) {
  return Array.from({ length: table.length / stride }, (_, i) => {
    const at = i * stride
    return { a, b, c: table[at], min: table[at + 1], max: table[at + 2], width }
  })
}
const h = decode(horizontal, 0, 1, 17)
const d = decode(oblique, 1, 0.5, 17)
const m = decode(falling, 1, -1, 17)
// The fourth byte controls push direction in $E1F9. The hit test is always < 9.
const p = decode(rising, 1, 1, 9, 4)
const bands = [...h, ...d, ...m, ...p, ...decode(vertical, 1, 0, 8)]

function edge(source: typeof bands[number], high = false, wrap = 0) {
  const { a, b, c, width } = source
  const scale = (high ? 1 : -1) / Math.hypot(a, b)
  return { nx: a * scale, ny: b * scale, distance: (c + wrap * 256 + (high ? width : 0)) * scale, source }
}

// Fandango topology. Both rings are clockwise, with normals into the road.
const outer = [
  edge(h[0], true), edge(d[1], false, 1), edge(h[3]), edge(d[6]),
  edge(m[7], false, -1), edge(h[4], true), edge(d[2], false, 1), edge(h[7]),
  edge(m[4], true, -1), edge(d[3], true), edge(h[2], true), edge(p[5], true, 1),
  edge(m[0], true, -1), edge(h[1]), edge(d[0], true),
]
const inner = [
  edge(h[5]), edge(m[3], true), edge(p[4], true, 1), edge(h[5], true),
  edge(p[0], true, 1), edge(d[5], true), edge(h[6]), edge(m[1], true, -1),
  edge(p[1], true, 1), edge(h[6], true), edge(m[5], false, -1), edge(p[2]),
  edge(h[6]), edge(d[4]), edge(m[6], false, -1), edge(h[5], true),
  edge(m[2], false, -1), edge(p[3]),
]
const edges = [...outer, ...inner]

function ring(lines: typeof edges, offset: number) {
  return lines.map((v, i) => {
    const u = lines[(i + lines.length - 1) % lines.length]
    const det = u.nx * v.ny - u.ny * v.nx
    const a = u.distance - offset
    const b = v.distance - offset
    return { x: (a * v.ny - b * u.ny) / det, y: (b * u.nx - a * v.nx) / det }
  })
}

// The contact bands already allow for the truck's width. Offset the visible
// retaining walls behind the contact edges so that the tires meet the wall.
export const limits = [ring(outer, 0), ring(inner, 0)]
export const loops = [ring(outer, 6), ring(inner, 6)]
export const walls: Wall[] = limits.flatMap(points => points.map(({ x, y }, i) => {
  const next = points[(i + 1) % points.length]
  return { x1: x, y1: y, x2: next.x, y2: next.y }
}))

// The paint and the simulation use the same start boxes and raked stripe.
const spawn = { x: track.spawn[0], y: track.spawn[1], heading: track.spawn[2] }
export const startingGrid = [
  { x: spawn.x, y: spawn.y }, { x: 157, y: 220 },
  { x: 135, y: 233 }, { x: 152, y: 233 },
]
export const stripe = { x: 119, y: 227, rake: -0.4 }
export const moneyBag = { x: 18, y: 220, tick: 600, amount: 10_000 }

// Representative points in the 12 directional zones at $FD19, in race order.
export const route = [
  [140, 220], [24, 215], [62, 188], [105, 171], [71, 145], [25, 136],
  [100, 112], [233, 123], [196, 145], [153, 163], [173, 189], [227, 205],
].map(([x, y], i) => ({ x, y, heading: track.gates[5 * i + 4] }))

// Rasterize the original integer comparisons. Keep only cells connected to
// the grid so other copies of a modulo-256 diagonal cannot open an escape.
const occupancy = new Int8Array(256 * 256)
for (let y = 0; y < 256; y++) {
  for (let x = 0; x < 256; x++) {
    occupancy[256 * y + x] = bands.findIndex(({ a, b, c, min, max, width }) => {
      const axis = a === 0 ? x : y
      return axis > min && axis <= max && ((a * x + Math.floor(b * y) - c) & 255) < width
    })
  }
}

const drive = -2
const queue = [spawn.x + spawn.y * 256]
while (queue.length) {
  const i = queue.pop()!
  if (occupancy[i] !== -1) continue
  occupancy[i] = drive
  queue.push(i - 1, i + 1, i - 256, i + 256)
}

function cell(x: number, y: number) {
  if (x < 0 || x >= 256 || y < 0 || y >= 256) return -1
  return occupancy[Math.floor(y) * 256 + Math.floor(x)]
}

export function isDrivable(x: number, y: number) {
  return cell(x, y) === drive
}

// A contact can prefer its originating band at a junction. Diagnostics
// omit that preference and show the geometric distance to the center limit.
export function nearestWall(x: number, y: number, source?: number) {
  let min = Infinity
  let gapSquared = Infinity
  let best = 0
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1
    const t = clamp(((x - w.x1) * dx + (y - w.y1) * dy) / (dx * dx + dy * dy), 1)
    const distance = (x - w.x1 - t * dx) ** 2 + (y - w.y1 - t * dy) ** 2
    const score = distance + (source === undefined || edges[i].source === bands[source] ? 0 : 4)
    if (score < min) {
      min = score
      gapSquared = distance
      best = i
    }
  }
  return { wall: best, distance: Math.sqrt(gapSquared) }
}

const quantize = (v: number) => Math.round(v * 256) / 256
function collide(x: number, y: number, tx: number, ty: number) {
  const source = cell(tx, ty)
  if (source === drive) return null
  const { wall } = nearestWall(tx, ty, source)
  const { nx, ny } = edges[wall]
  // Slide along the face. At a staircase in the integer mask, nudge towards
  // the road by at most one cell. At a closed corner, retain the last position.
  const normal = Math.min(0, (tx - x) * nx + (ty - y) * ny)
  for (let amount = 0; amount <= 1; amount += 0.125) {
    const px = quantize(tx + (amount - normal) * nx)
    const py = quantize(ty + (amount - normal) * ny)
    if (isDrivable(px, py)) return { x: px, y: py, nx, ny, wall }
  }
  return { x, y, nx, ny, wall }
}

export const world: World = { spawn, sample, collide }
