import { boulders, divots, washboard } from './terrainPaint.ts'
import type { State } from './types.ts'

// Distance from the truck's center to the axles and to each tire.
export const axle = 3.97, tread = 3.16

// The fastest nitro jumps on the back straight can project through the HUD.
// Above half the available space, roll off the displayed lift smoothly.
// At the join both the height and its derivative match the unscaled arc.
export function visibleLift(air: number, room: number) {
  if (room <= 0) return 0
  if (air <= room / 2) return air
  return room - room * room / (4 * air)
}

// Signed wheel and dust response to painted features, including those on a
// flat patch of the height grid. Never add this to the simulation's ground.
export function terrainRelief(x: number, y: number) {
  for (const [cx, cy, rx, ry] of boulders) {
    const r = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
    if (r < 1) return (1 - r) * Math.min(1, rx / 5)
  }
  for (const [cx, cy, rx, ry] of divots) {
    const r = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
    if (r < 1) return r - 1
  }
  const dy = y - washboard.y
  if (dy >= -15 && dy <= 20) {
    const u = x - washboard.x - dy * washboard.shear
    for (const dx of washboard.offsets) {
      if (Math.abs(u - dx) < 3) return .5 + .5 * Math.cos((u - dx) * Math.PI / 3)
    }
  }
  return 0
}

// Exact underdamped spring over one paint interval. One small rebound after
// compression, with the same decay at 30, 60 or 120 Hz.
function spring() {
  let value = 0, velocity = 0
  return (target: number, impulse: number, dt: number, reset: boolean) => {
    if (reset) {
      velocity = 0
      value = target
    }
    const rate = 26, damping = 11, decay = Math.exp(-damping * dt)
    const c = Math.cos(rate * dt), s = Math.sin(rate * dt) / rate
    const offset = value - target
    velocity += impulse
    value = target + decay * ((c + damping * s) * offset + s * velocity)
    velocity = decay * ((c - damping * s) * velocity - (rate ** 2 + damping ** 2) * s * offset)
    return value
  }
}

export function createSuspension() {
  const lift = spring(), rock = spring(), lean = spring()
  let lastTick = -1, lastGround = 0, lastVz = 0, peak = 0, wasAir = false
  let nitros = 0, boostTime = 0
  return (s: Readonly<State>, dt: number, ground: number, turn: number, travel: readonly number[]) => {
    const reset = lastTick < 0 || s.tick < lastTick
    // Touchdown zeroes vz in physics. Use the last airborne velocity relative
    // to the rising/falling road and peak clearance to distinguish tiny hops.
    const descent = (ground - lastGround) / Math.max(1, s.tick - lastTick) - lastVz
    const impact = wasAir && !s.airborne && !reset
      ? Math.min(1, .1 + Math.max(0, descent) * .26 + peak * .047) : 0
    peak = s.airborne ? Math.max(reset ? 0 : peak, s.z - ground) : 0
    lastTick = s.tick
    lastGround = ground
    lastVz = s.vz
    wasAir = s.airborne
    boostTime = reset ? 0 : s.nitros < nitros ? .42 : Math.max(0, boostTime - dt)
    nitros = s.nitros

    // Local -X is forward and -Z is right. The loaded side rises first
    // when landing across a slope. Wheels stay independent of body motion.
    const [fr, fl, rr, rl] = travel
    const side = (fr + rr - fl - rl) / (4 * tread)
    const lengthwise = (rr + rl - fr - fl) / (4 * axle)
    const corner = s.airborne ? 0 : turn * Math.min(1, s.speed / 55)
    const roll = lean(side * .5 - corner * .31, side * impact * 20, dt, reset)
    const pitch = rock(lengthwise * .5 - boostTime * .21, impact * 1.65, dt, reset)
    const bounce = lift((fr + fl + rr + rl) * .15, -26 * impact, dt, reset)
    // Reserve clearance at the lowest corner of the body under full load.
    const height = Math.max(bounce, 6 * Math.abs(pitch) + 3 * Math.abs(roll) - .9)
    return { height, pitch, roll, impact, boosting: boostTime > 0 }
  }
}
