import { boundaries, type Point } from './boundaries.ts'
import { alignNesLimits } from './nesLimits.ts'

type Tables = Record<string, number[]>

// The band constant and the finite range are bytes. In each range the ROM
// blocks "width" consecutive centers along one axis, wrapping at 256.
// The range is open at the start and closed at the end ($DA53–$DD4A).
function connectedRoad(data: Tables) {
  const cells = new Uint8Array(256 * 256)
  function block(table: number[], alongX: boolean, slope: number, width: number, stride = 3) {
    for (let i = 0; i < table.length; i += stride) {
      for (let axis = table[i + 1] + 1; axis <= table[i + 2]; axis++) {
        const start = table[i] - Math.floor(axis * slope)
        for (let k = 0; k < width; k++) {
          const cross = (start + k) & 255
          cells[alongX ? cross * 256 + axis : axis * 256 + cross] = 1
        }
      }
    }
  }
  block(data.horizontal, true, 0, 17)
  block(data.oblique, false, .5, 17)
  block(data.narrow, false, -1, 6)
  block(data.falling, false, -1, 17)
  block(data.rising, false, 1, 9, 4)
  block(data.vertical, false, 0, 8)
  block(data.quarter, true, .25, 17)
  block(data.half, true, .5, 17)

  // Exclude the gaps outside the ring and between overlapping bands.
  const stack = [data.spawn[0] + data.spawn[1] * 256]
  while (stack.length) {
    const i = stack.pop()!
    if (cells[i] !== 0) continue
    cells[i] = 2
    if ((i & 255) !== 0) stack.push(i - 1)
    if ((i & 255) !== 255) stack.push(i + 1)
    stack.push(i - 256, i + 256)
  }
  return cells
}

// Smooth the pixel stairs before computing slide normals. A triangular
// window rounds short divider tips without shifting the long straight walls.
function rounded(ring: Point[], course: string, index: number) {
  const length = ring.length
  const radius = Math.min(8, Math.floor(length / 2))
  const points: Point[] = []
  for (let i = 0; i < length; i += 3) {
    let x = 0, y = 0
    for (let j = 1 - radius; j < radius; j++) {
      const p = ring[(i + j + length) % length], weight = radius - Math.abs(j)
      x += p.x * weight
      y += p.y * weight
    }
    points.push({ x: x / (radius * radius), y: y / (radius * radius) })
  }
  // Keep the regular sampling until the local corrections have been made.
  // A long straight in XY can cross several different heights in the art.
  const path = alignNesLimits(course, index, points)
  return path.filter((b, i) => {
    const a = path[(i + path.length - 1) % path.length]
    const c = path[(i + 1) % path.length]
    return (b.x - a.x) * (c.y - b.y) !== (b.y - a.y) * (c.x - b.x)
  })
}

// Follow exposed cell edges, with drivable space on the right in screen
// coordinates. This preserves separate islands, including Cliffhanger's posts.
function contours(cells: Uint8Array, course: string) {
  const next = new Map<number, number>()
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== 2) continue
    const x = i & 255, corner = i + (i >> 8) // 257 corners per row
    if (cells[i - 256] !== 2) next.set(corner, corner + 1)
    if (x === 255 || cells[i + 1] !== 2) next.set(corner + 1, corner + 258)
    if (cells[i + 256] !== 2) next.set(corner + 258, corner + 257)
    if (!x || cells[i - 1] !== 2) next.set(corner + 257, corner)
  }
  const paths: Point[][] = []
  for (const start of next.keys()) {
    let key = start
    const ring: Point[] = []
    do {
      ring.push({ x: key % 257 - .5, y: Math.floor(key / 257) - .5 })
      const end = next.get(key)
      if (end === undefined) throw new Error('Open NES track boundary')
      next.delete(key)
      key = end
    } while (key !== start)
    paths.push(rounded(ring, course, paths.length))
  }
  return paths
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n))

export function nesSurface(data: Tables) {
  const { heights, terrain, interpolation } = data
  const origin = data.origin[0], rows = heights.length / 32 - 1

  // Preserve the absolute interpolation phases and both byte carries from
  // bank 2 $8A40. The number of eight-unit rows varies between tracks.
  function delta(a: number, b: number, phase: number) {
    const offset = ((Math.abs(b - a) << 3) | (phase & 7)) & 255
    return b < a ? -interpolation[offset] : interpolation[offset]
  }
  function sample(x: number, y: number) {
    x = Math.floor(clamp(x, 255))
    y = Math.floor(clamp(y - origin, rows * 8 - 1)) + origin
    const i = ((y - origin) >> 3) * 32 + (x >> 3)
    const a = heights[i]
    const dx = delta(a, heights[i + ((i & 31) === 31 ? 0 : 1)], x)
    const dy = delta(a, heights[i + 32], y)
    const sum = (dx & 255) + (dy & 255)
    const z = (((sum + (sum >> 8) + 64) & 255) >> 1) - 32
    return { height: a + z + Number(z >= 0), terrain: (terrain[i >> 1] >> (i & 1 ? 0 : 4)) & 15 }
  }

  // Interpolate the same grid continuously for the ground mesh.
  function elevation(x: number, y: number) {
    const u = clamp(x / 8, 31), v = clamp((y - origin) / 8, rows)
    const col = Math.min(30, Math.floor(u)), row = Math.min(rows - 1, Math.floor(v))
    const i = row * 32 + col
    const a = heights[i] + (heights[i + 1] - heights[i]) * (u - col)
    const b = heights[i + 32] + (heights[i + 33] - heights[i + 32]) * (u - col)
    return 1 + a + (b - a) * (v - row)
  }

  return { sample, elevation }
}

// Without a course ID, expose the original rounded masks for cartridge checks.
export function nesGround(data: Tables, course = '') {
  return { ...nesSurface(data), ...boundaries(contours(connectedRoad(data), course)) }
}
