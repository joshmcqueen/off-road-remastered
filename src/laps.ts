import type { Circuit } from './circuit.ts'
import { route, stripe } from './track.ts'

interface Point { x: number, y: number }
interface Checkpoint extends Point { dx: number, dy: number, span: number }

// Preserve the original solo replay and the 12 NES Fandango directional gates.
// Every course puts its stripe last so the opening pass cannot earn a lap.
const classic: Checkpoint[] = [...route.slice(1), route[0]].map(({ x, y, heading }) => ({
  x, y, span: 20,
  dx: heading === 0 ? -1 : heading === 96 ? 1 : 0,
  dy: heading === 144 ? -1 : heading === 48 ? 1 : 0,
}))
classic.push({ x: stripe.x, y: stripe.y, dx: -1, dy: stripe.rake, span: 20 })

// SNES $86D2 skips the optional CPU guides. On Cuttoff Pass and Shortcut
// this lets either branch rejoin the same mandatory sequence. Use adjacent
// guides (even optional ones) to orient each gate in native, unsheared XY.
function snesGates(zones: NonNullable<Circuit['zones']>, rake: number): Checkpoint[] {
  const gates: Checkpoint[] = []
  for (let n = 1; n <= zones.length; n++) {
    const { x, y, halfWidth, halfHeight, optional } = zones[n % zones.length]
    if (optional) continue
    const a = zones[n - 1], b = zones[(n + 1) % zones.length]
    if (halfWidth < halfHeight) {
      const dx = Math.sign(b.x - a.x - rake * (b.y - a.y))
      gates.push({ x, y, dx, dy: -dx * rake, span: halfHeight * Math.hypot(1, rake) })
    } else {
      gates.push({ x, y, dx: 0, dy: Math.sign(b.y - a.y), span: halfWidth })
    }
  }
  return gates
}

// NES steering zones cover whole stretches of road, sometimes both sides
// of a divider. Use cross sections of the driving line for lap scoring.
function nesGates({ line, stripe }: Circuit): Checkpoint[] {
  const gates: Checkpoint[] = []
  const count = line.length, spacing = count / 8
  // Prefer straights close to each eighth of a lap. Move away from
  // intersections where the gate could be crossed on the other branch.
  for (let j = 1; j < 8; j++) {
    let best = Infinity, selected: Checkpoint | undefined
    for (let i = 0; i < count; i++) {
      const offset = Math.abs(i - j * spacing)
      if (offset > spacing / 3) continue
      const { x, y } = line[i]
      const a = line[(i + count - 4) % count], b = line[(i + 4) % count]
      const deviation = Math.hypot(x - (a.x + b.x) / 2, y - (a.y + b.y) / 2)
      const crossing = line.some((p, n) =>
        Math.abs(n - i) > spacing / 2 && Math.hypot(p.x - x, p.y - y) < 26)
      const score = offset + deviation + (crossing ? spacing / 2 : 0)
      if (score >= best) continue
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      selected = { x, y, dx: (b.x - a.x) / length, dy: (b.y - a.y) / length, span: 20 }
      best = score
    }
    if (selected) gates.push(selected)
  }
  gates.push({ x: stripe.x, y: stripe.y, dx: -1, dy: stripe.rake, span: 24 })
  return gates
}

export function checkpointsFor(circuit: Circuit): Checkpoint[] {
  if (circuit.classic) return classic
  if (circuit.zones?.length) return snesGates(circuit.zones, circuit.stripe.rake)
  return nesGates(circuit)
}

/** Index of the next expected crossing. Only a completed lap wraps to zero. */
export function advanceLap(gate: number, from: Point, to: Point, gates = classic) {
  const { x, y, dx, dy, span } = gates[gate]
  const before = (from.x - x) * dx + (from.y - y) * dy
  const after = (to.x - x) * dx + (to.y - y) * dy
  if (before >= 0 || after < 0) return gate

  // Intersect the tick's path with the gate, including high-speed crossings.
  const t = before / (before - after)
  const cx = from.x + t * (to.x - from.x)
  const cy = from.y + t * (to.y - from.y)
  return Math.hypot(cx - x, cy - y) <= span ? (gate + 1) % gates.length : gate
}

export function distanceToGate(gate: number, truck: Point, gates = classic) {
  const { x, y } = gates[gate]
  return Math.hypot(truck.x - x, truck.y - y)
}
