import type { World } from './types.ts'

export interface Point { x: number, y: number }

export function segments(path: Point[]) {
  return path.map((a, i) => {
    const b = path[(i + 1) % path.length]
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy)
    return { a, b, dx, dy, nx: -dy / length, ny: dx / length, length }
  })
}

// The road is on the right of each directed path in screen space. Index
// horizontal ray crossings for fast steering and navigation queries.
export function boundaries(contactPaths: Point[][]) {
  const walls = contactPaths.flatMap(segments)
  const rows = new Map<number, typeof walls>()
  for (const w of walls) {
    const end = Math.max(w.a.y, w.b.y)
    for (let row = Math.floor(Math.min(w.a.y, w.b.y)); row < end; row++) {
      if (!rows.has(row)) rows.set(row, [])
      rows.get(row)!.push(w)
    }
  }
  function isDrivable(x: number, y: number) {
    const row = rows.get(Math.floor(y))
    if (!row) return false
    let inside = false
    for (const { a, b, dx, dy } of row) {
      if ((a.y > y) !== (b.y > y) && x < a.x + (y - a.y) * dx / dy) inside = !inside
    }
    return inside
  }
  function closest(x: number, y: number) {
    let best = Infinity, wall = 0, x0 = 0, y0 = 0
    for (let i = 0; i < walls.length; i++) {
      const { a, dx, dy, length } = walls[i]
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (length * length)))
      const px = a.x + t * dx, py = a.y + t * dy
      const d = (x - px) ** 2 + (y - py) ** 2
      if (d < best) {
        best = d
        wall = i
        x0 = px
        y0 = py
      }
    }
    return { wall, x: x0, y: y0, distance: Math.sqrt(best) }
  }
  function nearestWall(x: number, y: number) {
    const { wall, distance } = closest(x, y)
    const { nx, ny } = walls[wall]
    return { wall, distance, nx, ny }
  }
  const quantize = (v: number) => Math.round(v * 256) / 256
  const collide: World['collide'] = (x, y, tx, ty) => {
    if (isDrivable(tx, ty)) return null
    const hit = closest(tx, ty)
    const { wall } = hit
    const { nx, ny } = walls[wall]
    // Preserve motion along the wall. At a closed corner the incoming
    // direction is always a safe fallback for rounding the last subpixel.
    const px = quantize(hit.x + nx / 256), py = quantize(hit.y + ny / 256)
    if (isDrivable(px, py)) return { x: px, y: py, nx, ny, wall }
    return { x, y, nx, ny, wall }
  }
  return { contactPaths, isDrivable, nearestWall, collide }
}
