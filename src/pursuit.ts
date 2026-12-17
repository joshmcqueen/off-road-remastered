import { direction } from './physics.ts'
import type { Race } from './race.ts'
import type { Input } from './types.ts'

interface Point { x: number, y: number }
type RoadTest = (x: number, y: number) => boolean

// Cache geometry only. Reconstruct every driver's aim from the same pre-tick
// snapshot, so restarting or pausing never leaves a stale steering target.
const paths = new WeakMap<Point[], ReturnType<typeof trace>>()
export const sectors = Array.from({ length: 24 }, (_, i) => direction(i * 8))

/** Project a truck onto the course, then measure ahead along the curve. */
export function trace(line: Point[], checkpoints: Point[] = []) {
  let total = 0
  const segments = line.map(({ x, y }, i) => {
    const next = line[(i + 1) % line.length]
    const dx = next.x - x, dy = next.y - y, length = Math.hypot(dx, dy)
    const start = total
    total += length
    return { x, y, dx: dx / length, dy: dy / length, length, start }
  }).filter(s => s.length > 0)

  // A hairpin can put another part of the course within a truck's width.
  // Prefer the section between the previous and next scoring gates, but
  // allow the driver to recover from being pushed off that part of the line.
  function closest(p: Point, gate?: number) {
    let score = Infinity, at = 0, along = 0
    const from = gate === undefined ? 0 : crossings[(gate + crossings.length - 1) % crossings.length]
    const span = gate === undefined ? total : (crossings[gate] - from + total) % total
    for (let i = 0; i < segments.length; i++) {
      const { x, y, dx, dy, length, start } = segments[i]
      const px = p.x - x, py = p.y - y
      const t = Math.max(0, Math.min(length, px * dx + py * dy))
      let cost = (px - t * dx) ** 2 + (py - t * dy) ** 2
      if (cost >= score) continue
      if (gate !== undefined) {
        const traveled = (start + t - from + total) % total
        const outside = Math.min(traveled - span, total - traveled)
        if (outside > 6) cost += Math.min(400, (outside - 6) ** 2)
      }
      if (cost < score) {
        score = cost
        at = i
        along = t
      }
    }
    return { at, along }
  }
  const crossings: number[] = checkpoints.map(gate => {
    const { at, along } = closest(gate)
    return segments[at].start + along
  })
  function ahead(pos: ReturnType<typeof closest>, look: number) {
    let i = pos.at, t = pos.along + look
    while (t > segments[i].length) {
      t -= segments[i].length
      i = (i + 1) % segments.length
    }
    const { x, y, dx, dy } = segments[i]
    return { x: x + t * dx, y: y + t * dy, dx, dy }
  }
  return { closest, ahead }
}

function clear(road: RoadTest, p: Point, dx: number, dy: number) {
  const steps = Math.ceil(Math.hypot(dx, dy) / 2)
  for (let i = 1; i <= steps; i++) {
    if (!road(p.x + dx * i / steps, p.y + dy * i / steps)) return false
  }
  return true
}

// Move out of a slower driver's wake. Keep room to turn back onto the
// racing line if the wall leaves less space than a full passing lane.
function offset(i: number, race: Race, aim: Point & { dx: number, dy: number }) {
  const s = race.trucks[i]
  let lane = (i - 2) * 2, nearest = 33
  for (const truck of race.trucks) {
    if (s === truck || (truck.speed >= s.speed && truck.speed >= 24)) continue
    const gap = (truck.x - s.x) * aim.dx + (truck.y - s.y) * aim.dy
    const side = (truck.y - aim.y) * aim.dx - (truck.x - aim.x) * aim.dy
    if (gap < -2 || gap > nearest || Math.abs(side) > 10) continue
    nearest = gap
    lane = side < 0 ? 9 : -9
  }
  while (lane) {
    const x = aim.x - aim.dy * lane, y = aim.y + aim.dx * lane
    if (clear(race.circuit.isDrivable, s, x - s.x, y - s.y)) {
      aim.x = x
      aim.y = y
      return
    }
    lane -= Math.sign(lane)
  }
}

export function pursue(i: number, race: Race): Input {
  // Where the course forks, rotate who takes the alternate each lap.
  const { alternate, line, isDrivable: road } = race.circuit
  const route = alternate.length && (race.laps[i] - i) % 3 === 0 ? alternate : line
  let path = paths.get(route)
  if (!path) {
    path = trace(route, race.checkpoints)
    paths.set(route, path)
  }
  const s = race.trucks[i], nose = sectors[s.facing >> 3]
  const pos = path.closest(s, race.gates[i])
  const here = path.ahead(pos, 0)
  // Shorten sight distance as the inside rail occludes the road. This
  // prevents a truck inside a tight elbow aiming through the divider.
  let look = 15 + i
  let aim = path.ahead(pos, look)
  while (look > 3 && !clear(road, s, aim.x - s.x, aim.y - s.y)) {
    look *= .7
    aim = path.ahead(pos, look)
  }
  const turn = here.dx * aim.dx + here.dy * aim.dy
  if (look > 12 && turn > .94) offset(i, race, aim)
  const dx = aim.x - s.x, dy = aim.y - s.y
  const error = Math.atan2(nose.y * dx - nose.x * dy, nose.x * dx + nose.y * dy)
  const angle = Math.abs(error)
  const blocked = !clear(road, s, 5 * nose.x, 5 * nose.y)
  const tight = blocked || look < 11 || angle > .43 || turn < .5
  // A nitro may carry the truck a hundred units before it can turn safely,
  // particularly if a jump holds its speed. Check the road after the landing.
  const straight = !tight && turn > .99 && angle < .08 && s.speed >= 48 && s.speed < 60
  const boost = straight && race.ticks > 60 && clear(road, s, 120 * nose.x, 120 * nose.y)
    && [60, 115].every(d => {
      const p = path.ahead(pos, d)
      return Math.hypot(p.x - s.x - d * nose.x, p.y - s.y - d * nose.y) < 9
    })
  return {
    left: error > .14, right: error < -.14,
    throttle: !tight || (angle < 1.4 && s.speed < 19),
    nitro: boost,
  }
}
