import { physics as rom } from './data.ts'
import { world } from './track.ts'
import type { Equipment, Input, State, World } from './types.ts'

export function stock(): Equipment {
  return { shocks: 0, tires: 0, acceleration: 0, topSpeed: 0 }
}

const wrap = (value: number) => (value + 192) % 192
const angle = (heading: number) => (rom.angle[wrap(heading) >> 3] + 0xc0) & 0xf8

/** Unit vector for the original stepped heading. Heading 0 is west, 96 east. */
export function direction(heading: number) {
  const a = angle(heading) * Math.PI / 128
  return { x: -Math.cos(a), y: Math.sin(a) }
}

export function createState(course: World = world, equipment = stock(), nitros = 25): State {
  const { x, y, heading } = course.spawn
  const ground = course.sample(x, y).height
  return {
    x, y, ground, z: ground, facing: heading, travel: heading, speed: 0,
    equipment: { ...equipment }, nitros, boost: 0, nitroHeld: false, hits: 0, tick: 0, slip: 0,
    drifting: false, stun: 0, airborne: false, vz: 0, gravity: 0, hang: 0,
    slope: 8, priorSlope: 8,
  }
}

// $EF27 can overshoot the requested speed. A boost clears on the *next*
// update, with a smaller increment once the high bit of speed is set.
function boost(s: State) {
  if (s.speed >= s.boost || s.speed >= 192) s.boost = 0
  else s.speed += s.speed < 128 ? 40 : 16
}

function engine(s: State, input: Input, pace?: number) {
  if (!s.airborne) {
    if (s.boost) boost(s)
    else {
      const target = input.throttle ? pace ?? rom.topSpeed[s.equipment.topSpeed] : 0
      const acceleration = rom.acceleration[s.equipment.acceleration]
      const drag = s.speed < 96 ? 2 : 1 - (s.tick & 1)
      s.speed = s.speed <= target ? Math.min(target, s.speed + acceleration)
        : Math.max(target, s.speed - drag)
    }
  }
  if (input.nitro && !s.nitroHeld && s.nitros > 0) {
    s.nitros--
    if (s.stun) {
      // $D9DA can underflow one remaining stun tick to 255 when boosting.
      // Keep the hit response but spare the player a four-second lockout.
      if (s.stun >= 2) s.travel = s.facing
      s.stun = 0
    } else {
      s.boost = s.boost || s.speed >= 0x43 ? (s.speed >= 160 ? 191 : 160)
        : (s.speed < 10 ? 88 : 112)
      if (s.drifting) s.slip >>= 1
    }
  }
  s.nitroHeld = input.nitro
}

// $D690: a change in the slope state can either send the truck up a lip
// or let the road drop away underneath it. A flat cell alone is not a ramp.
function launch(s: State, terrain: number): 'ground' | 'hold' | 'air' {
  if (!(s.tick & 1)) {
    s.priorSlope = s.slope
    s.slope = rom.transitions[9 * s.slope + terrain]
  }
  const prev = s.priorSlope
  if (prev === s.slope) return 'ground'
  const dir = rom.approach[s.travel >> 3]
  const crest = prev === 8 || prev + 4 === s.slope
  if (prev === 8) {
    if (!rom.launch[(s.slope | 4) + dir]) return 'ground'
  } else if (crest) {
    // $D73C and the speed gate exit via $D78F without resampling Z.
    // The next launch can start from this retained height.
    if (rom.launch[s.slope + dir + 2]) return 'hold'
  } else if (!rom.launch[prev + dir + (prev >= 4 ? -2 : 2)]) return 'ground'
  if (s.speed < 48) return 'hold'
  const level = s.equipment.shocks
  let high = rom.launchHigh[level], low = rom.launchLow[level]
  // $D6D4 decrements the high byte and replaces only the fraction.
  if (prev >= 4 && prev < 8 && s.speed >= 112) {
    high--
    low = 255
  }
  s.vz = crest ? 0 : (65536 - (high * 256 + low)) / 256
  s.hang = crest ? (s.speed >> 4) & 3 : s.speed >> 6
  if (s.speed >= 112) s.hang *= 2
  s.gravity = crest ? 1 : 0
  s.z = Math.floor(s.z) + 1 + 240 / 256
  s.airborne = true
  return 'air'
}

function suspension(s: State, course: World) {
  const { height, terrain } = course.sample(s.x, s.y)
  s.ground = height
  if (!s.airborne) {
    if (launch(s, terrain) === 'ground') s.z = height
    return
  }
  if (s.boost) boost(s)
  if (Math.floor(s.z) <= Math.floor(height)) {
    s.airborne = false
    s.z = height
    s.vz = s.gravity = s.hang = 0
    s.slope = s.priorSlope = 8
    if (s.speed >= 96) s.speed = (s.speed >> 1) + 38
    return
  }
  s.z += s.vz
  if (s.hang) s.hang--
  else {
    // $D62D uses the low byte of *downward* velocity to vary gravity.
    s.vz = Math.max(-511 / 256, s.vz - s.gravity / 256)
    const low = (-256 * s.vz) & 255
    s.gravity = Math.min(224, s.gravity + (low >= 8 ? 11 : low >= 4 ? 3 : 0))
  }
}

// $D8F6 performs a byte subtraction *before* reducing the result to a
// heading. Across the seam, e.g. 0 - 191, this produces 65 instead of 1.
function separation(a: number, b: number) {
  const byte = (a - b) & 255
  return byte >= 192 ? byte - 64 : byte
}

function steer(s: State, input: Input) {
  if (s.travel >> 3 === s.facing >> 3) s.drifting = false
  if (s.stun) {
    s.boost = 0
    s.speed = Math.max(0, s.speed - 3)
    if (--s.stun === 0) {
      s.speed >>= 1
      s.travel = s.facing
    }
  }
  if (input.right || input.left) {
    s.facing = wrap(s.facing + (input.right ? -1 : 1) * (1 + (s.tick & 1)))
    s.drifting = true
  }
  if (!s.drifting) return
  // $D8C6: the nose moves first. While waiting for grip to return, compare
  // the clockwise and counterclockwise distances around the 192-unit ring.
  if (!s.slip) s.slip = rom.traction[s.speed >> 4]
  s.slip = Math.max(0, s.slip - rom.grip[s.equipment.tires])
  if (!s.slip) s.travel = s.facing
  else {
    const diff = separation(s.facing, s.travel) - separation(s.travel, s.facing)
    const sign = diff > 0 ? 1 : -1
    s.travel = wrap(Math.abs(diff) >= 16 ? s.facing + 16 * sign : s.travel + 2 * sign)
  }
}

function unpack(packed: number) {
  return (packed & 7) + (packed & 0xf8) / 256
}

// $DF85: no movement at all until the high nibble of speed becomes nonzero.
// The second component indexes backwards, including the last byte of a row.
function displacement(speed: number, travel: number) {
  const a = angle(travel)
  const j = (a >> 2) & 15
  const row = (speed & 0xf0) - 17
  const u = j === 0 ? 0 : unpack(rom.motion[row + j])
  const v = unpack(rom.motion[row + 16 - j])
  switch (a >> 6) {
    case 0: return [-v, u]
    case 1: return [u, v]
    case 2: return [v, -u]
    default: return [-u, -v]
  }
}

// Choose the ROM response family from the normal so split wall segments and
// the rounded ends can share the same collision geometry as the rendered track.
function hitWall(s: State, nx: number, ny: number, steering: boolean) {
  s.hits++
  const ax = Math.abs(nx), ay = Math.abs(ny)
  const family = ax < ay * 0.25 ? 0 : ay < ax * 0.25 ? 4 :
    nx * ny < 0 ? 2 : ay < ax * 0.75 ? 1 : 3
  const threshold = family === 0 ? 56 : family === 4 ? 64 : 66
  const nudge = (turn: number) => {
    s.facing = wrap(s.facing + turn)
    s.travel = wrap(s.travel + turn)
  }
  if (family === 1 || family === 2) {
    nudge(rom.scrape[12 + (family - 1) * 24 + (s.travel >> 3)] ? 1 : -1)
  }
  const bounce = s.speed >= threshold
  if (bounce) {
    const heading = family === 4 ? s.facing : s.travel
    s.travel = rom.ricochet[family * 24 + (heading >> 3)]
    s.stun = 3
  }
  if (steering) return
  // The horizontal and vertical handlers turn the truck a second time
  // after a fast hit, potentially entering another direction sector.
  const axis = family === 0 || family === 4
  for (let i = 0; i < Number(axis) + Number(bounce); i++) {
    const sector = s.travel >> 3
    if (family <= 1) {
      const side = rom.scrape[sector % 12]
      nudge(side === 128 ? 0 : side ? 2 : -2)
    } else if (family === 4) {
      const side = rom.scrape[84 + sector]
      nudge(side === 255 ? 0 : side ? -2 : 2)
    } else {
      const turn = rom.scrape[60 + sector] ? 2 : -2
      nudge(family === 2 ? turn : -turn)
    }
  }
}

/** Mutate a truck by one fixed logic tick. No wall-clock time or randomness. */
export function step(s: State, input: Input, course: World = world, pace?: number) {
  const facing = s.facing
  suspension(s, course)
  steer(s, input)
  engine(s, input, pace)
  if (s.speed >= 16) {
    const [dx, dy] = displacement(s.speed, s.travel)
    const hit = course.collide(s.x, s.y, s.x + dx, s.y + dy)
    if (hit) {
      s.x = hit.x
      s.y = hit.y
      hitWall(s, hit.nx, hit.ny, input.left || input.right)
    } else {
      s.x += dx
      s.y += dy
    }
  }
  if (s.z - s.ground >= 4) s.facing = facing
  s.tick++
}
