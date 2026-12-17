import type { Point } from './boundaries.ts'

type Drivable = (x: number, y: number) => boolean

// Two-unit navigation lattice, with a blocked border around the course.
// Estimate wall clearance using two passes over the truck-center mask.
const width = 132, rows = 140
const count = width * rows
const xAt = (i: number) => 2 * (i % width - 2)
const yAt = (i: number) => 2 * (Math.floor(i / width) - 2)
const index = (x: number, y: number) => (Math.round(y / 2) + 2) * width + Math.round(x / 2) + 2

function hasRoom(road: Drivable, x: number, y: number) {
  return road(x - 1.5, y) && road(x + 1.5, y) && road(x, y - 1.5) && road(x, y + 1.5)
}

function clearance(isDrivable: Drivable) {
  const gap = new Uint8Array(count)
  for (let i = width; i < count - width; i++) {
    if (i % width === 0 || i % width === width - 1 || !isDrivable(xAt(i), yAt(i))) continue
    gap[i] = Math.min(12, gap[i - 1] + 2, gap[i - width] + 2, gap[i - width - 1] + 3, gap[i - width + 1] + 3)
  }
  for (let i = count - width - 1; i >= width; i--) {
    if (gap[i]) gap[i] = Math.min(gap[i], gap[i + 1] + 2, gap[i + width] + 2, gap[i + width - 1] + 3, gap[i + width + 1] + 3)
  }
  // Cuttoff Pass has a lane just two cells wide. Resolve which cell
  // is closer to the wall when both have a blocked neighbor.
  for (let i = 0; i < count; i++) {
    if (gap[i] === 2 && !hasRoom(isDrivable, xAt(i), yAt(i))) gap[i] = 1
  }
  return gap
}

// Zone centers from the cartridge can lie on a wall, especially at the
// entrance to a bend. Prefer a nearby point with enough room to steer.
function anchor({ x, y }: Point, gap: Uint8Array) {
  const center = index(x, y)
  let best = Infinity, cell = -1
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const i = center + dy * width + dx
    if (!gap[i]) continue
    const score = (xAt(i) - x) ** 2 + (yAt(i) - y) ** 2 + 2 * Math.max(0, 8 - gap[i]) ** 2
    if (score < best) {
      best = score
      cell = i
    }
  }
  if (cell < 0) throw new Error(`No drivable road near waypoint (${x}, ${y})`)
  return cell
}

// A* between successive zones in race order. On a figure eight, routing
// each leg separately preserves both passes through the crossing.
const moves = [-1, 1, -width, width, -width - 1, -width + 1, width - 1, width + 1]
function search(gap: Uint8Array) {
  const cost = new Float64Array(count), estimate = new Float64Array(count)
  const previous = new Int32Array(count)
  return (from: number, to: number) => {
    const x = xAt(from), y = yAt(from)
    const open = [to]
    cost.fill(Infinity)
    cost[to] = 0
    while (open.length) {
      let best = 0
      for (let i = 1; i < open.length; i++) if (estimate[open[i]] < estimate[open[best]]) best = i
      const at = open[best]
      open[best] = open[open.length - 1]
      open.pop()
      if (at === from) {
        const path: Point[] = []
        for (let i = from; i !== to; i = previous[i]) path.push({ x: xAt(i), y: yAt(i) })
        return path
      }
      for (const delta of moves) {
        const i = at + delta
        if (!gap[i]) continue
        const diagonal = Math.abs(delta) !== 1 && Math.abs(delta) !== width
        const step = diagonal ? Math.SQRT2 : 1
        const score = cost[at] + step * (1 + .05 * Math.max(0, 9 - gap[i]) ** 2)
        if (score >= cost[i]) continue
        if (cost[i] === Infinity) open.push(i)
        cost[i] = score
        previous[i] = at
        estimate[i] = score + .5 * Math.hypot(xAt(i) - x, yAt(i) - y)
      }
    }
    throw new Error(`No driving line from (${x}, ${y}) to (${xAt(to)}, ${yAt(to)})`)
  }
}

/** Construct once per course. Output starts on the stripe and wraps to it. */
export function makeLine(route: readonly Point[], isDrivable: Drivable): Point[] {
  const gap = clearance(isDrivable)
  const path = search(gap)
  const cells = route.map(p => anchor(p, gap))
  let line = cells.flatMap((start, i) => path(start, cells[(i + 1) % cells.length]))
  const n = line.length
  if (!n) throw new Error('Empty racing line')
  // On the narrowest passages (e.g. NES Blaster) the middle of the
  // lane can fall between two grid columns. Shift half a cell inwards.
  for (const p of line) {
    if (gap[index(p.x, p.y)] !== 1) continue
    const x = p.x + Number(isDrivable(p.x + 1, p.y)) - Number(isDrivable(p.x - 1, p.y))
    const y = p.y + Number(isDrivable(p.x, p.y + 1)) - Number(isDrivable(p.x, p.y - 1))
    if (isDrivable(x, y)) {
      p.x = x
      p.y = y
    }
  }
  // Ease into an off-center finish instead of steering at the stripe for
  // just one tick and immediately turning back to the center of the road.
  const finish = route[0], start = line[0], span = Math.min(8, Math.floor(n / 2))
  if (isDrivable(finish.x, finish.y)) {
    for (let offset = 1 - span; offset < span; offset++) {
      const p = line[(n + offset) % n]
      const amount = .5 + .5 * Math.cos(offset * Math.PI / span)
      const x = p.x + (finish.x - start.x) * amount, y = p.y + (finish.y - start.y) * amount
      if (isDrivable(x, y)) line[(n + offset) % n] = { x, y }
    }
  }
  // Smooth grid steps into turn arcs. Preserve the stripe and don't pull
  // the line towards a wall on the inside of a hairpin.
  for (let pass = 0; pass < 12; pass++) {
    line = line.map((p, i) => {
      if (i === 0) return p
      const a = line[i - 1], b = line[(i + 1) % n]
      const x = (a.x + 2 * p.x + b.x) / 4
      const y = (a.y + 2 * p.y + b.y) / 4
      const room = gap[index(x, y)]
      if (room < Math.min(5, gap[index(p.x, p.y)])) return p
      return room >= 5 || hasRoom(isDrivable, x, y) ? { x, y } : p
    })
  }
  return line.filter((p, i) => {
    if (!(i % 2)) return true
    const a = line[i - 1], b = line[(i + 1) % n]
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
    return Math.hypot(p.x - x, p.y - y) > .18 || !isDrivable(x, y)
  })
}
