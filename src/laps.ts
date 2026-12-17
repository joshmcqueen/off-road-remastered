import { route, stripe } from './track.ts'

interface Point { x: number, y: number }

// Use the dominant axis of each zone's heading. Start with the bottom-left
// bend so that driving across the stripe off the grid cannot earn a lap.
const gates = [...route.slice(1), route[0]].map(({ x, y, heading }) => ({
  x, y,
  dx: heading === 0 ? -1 : heading === 96 ? 1 : 0,
  dy: heading === 144 ? -1 : heading === 48 ? 1 : 0,
}))
gates.push({ x: stripe.x, y: stripe.y, dx: -1, dy: stripe.rake })

/** Index of the next expected crossing. Only a completed lap wraps to zero. */
export function advanceLap(gate: number, from: Point, to: Point) {
  const { x, y, dx, dy } = gates[gate]
  const before = (from.x - x) * dx + (from.y - y) * dy
  const after = (to.x - x) * dx + (to.y - y) * dy
  if (before >= 0 || after < 0) return gate

  // Intersect the tick's path with the gate. A 20-unit half span covers
  // every drivable lane at these points without reaching adjoining straights.
  const t = before / (before - after)
  const cx = from.x + t * (to.x - from.x)
  const cy = from.y + t * (to.y - from.y)
  return Math.hypot(cx - x, cy - y) <= 20 ? (gate + 1) % gates.length : gate
}

export function distanceToGate(gate: number, truck: Point) {
  const { x, y } = gates[gate]
  return Math.hypot(truck.x - x, truck.y - y)
}
