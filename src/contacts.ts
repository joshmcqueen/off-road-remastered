import { direction } from './physics.ts'
import { world as fandango } from './track.ts'
import type { State, World } from './types.ts'

// Approximate the 13 × 9 truck footprint with rounded ends. The steering
// angle determines the contact radius, while travel determines the impulse.
function radius(s: State, nx: number, ny: number) {
  const nose = direction(s.facing)
  return 4.5 + 2 * Math.abs(nose.x * nx + nose.y * ny)
}

function push(s: State, dx: number, dy: number, world: World) {
  const x = Math.round((s.x + dx) * 256) / 256
  const y = Math.round((s.y + dy) * 256) / 256
  const wall = world.collide(s.x, s.y, x, y)
  s.x = wall?.x ?? x
  s.y = wall?.y ?? y
}

// Project an equal-mass impulse back onto each truck's direction of travel.
// Deflect a head-on or a direct hit on a stopped truck to avoid a deadlock.
function impact(a: State, b: State, nx: number, ny: number, world: World) {
  const u = direction(a.travel), v = direction(b.travel)
  const alongA = u.x * nx + u.y * ny
  const alongB = v.x * nx + v.y * ny
  const speedA = a.speed >= 16 ? a.speed : 0, speedB = b.speed >= 16 ? b.speed : 0
  const closing = speedA * alongA - speedB * alongB
  if (closing <= 0) return false
  const impulse = closing * 0.3
  const top = Math.max(a.speed, b.speed)
  a.speed = Math.min(top, Math.max(0, Math.round(a.speed - alongA * impulse)))
  b.speed = Math.min(top, Math.max(0, Math.round(b.speed + alongB * impulse)))
  // A speed below 16 produces no stock displacement. Carry a stopped
  // truck along with the bumper so it can't plug a one-truck hairpin.
  if (!speedA) push(a, v.x * 0.5, v.y * 0.5, world)
  if (!speedB) push(b, u.x * 0.5, u.y * 0.5, world)
  if ((!speedA || alongA > 0.5) && (!speedB || alongB < -0.5)) {
    const cross = speedA * (u.x * ny - u.y * nx) - speedB * (v.x * ny - v.y * nx)
    const side = cross < 0 ? -1 : 1
    push(a, ny * side, -nx * side, world)
    push(b, -ny * side, nx * side, world)
  }
  return closing >= 32
}

/** Run after all trucks step. Return a bit per truck in an audible impact. */
export function resolveContacts(trucks: State[], world: World = fandango): number {
  let contacts = 0
  // Revisit overlaps after wall slides or a third truck squeezing the pair.
  // Exchange speed only on the first pass, in stable grid order.
  for (let pass = 0; pass < 8; pass++) {
    let moved = false
    for (let i = 0; i < trucks.length; i++) {
      const a = trucks[i]
      for (let j = i + 1; j < trucks.length; j++) {
        const b = trucks[j]
        const dx = b.x - a.x, dy = b.y - a.y
        if (dx * dx + dy * dy >= 13 * 13) continue
        if ((a.airborne || b.airborne) && Math.abs(a.z - b.z) >= 5) continue
        const distance = Math.hypot(dx, dy)
        // An exact overlap is possible on landing. Use a fixed tie-breaker.
        const nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0
        const overlap = radius(a, nx, ny) + radius(b, nx, ny) - distance
        if (overlap <= 0) continue
        const shift = overlap / 2 + 1 / 256
        push(a, -shift * nx, -shift * ny, world)
        push(b, shift * nx, shift * ny, world)
        if (!pass && impact(a, b, nx, ny, world)) contacts |= (1 << i) | (1 << j)
        moved = true
      }
    }
    if (!moved) break
  }
  return contacts
}
