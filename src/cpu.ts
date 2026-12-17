import type { Race } from './race.ts'
import { direction } from './physics.ts'
import { isDrivable, route } from './track.ts'
import type { Input, State } from './types.ts'

// Follow the course zones in order. Offset the apex of each tight turn
// and insert extra guide points around the hairpins and narrow chutes.
function zone(i: number, dx = 0, dy = 0) {
  return [route[i].x + dx, route[i].y + dy]
}

const points = [
  zone(0, 0, 6), [45, 226], [32, 223], zone(1), [24, 205], [31, 194], [44, 188],
  zone(2), [86, 188], [99, 182], zone(3, 4), [115, 161], [115, 154], [109, 147],
  [98, 146], zone(4, 0, 1), [42, 146], [30, 144], zone(5), [28, 126], [35, 116], [49, 112],
  zone(6), [218, 112], [228, 115], zone(7), [232, 130], [226, 140], [216, 146],
  zone(8, 0, 1), [175, 146], [162, 151], zone(9), [149, 176], [151, 183], [158, 188],
  zone(10), [215, 189], [228, 191], [233, 196], zone(11, 4), [226, 215], [216, 224], [206, 226],
]
const line = points.map(([x, y], i) => {
  const [x2, y2] = points[(i + 1) % points.length]
  const dx = x2 - x, dy = y2 - y
  const length = Math.hypot(dx, dy)
  return { x, y, dx: dx / length, dy: dy / length, length }
})

// Reacquire the nearest part of the circuit each tick so a collision
// can't leave a driver chasing a waypoint behind them.
function ahead(s: State, look: number) {
  let best = Infinity, segment = 0, distance = 0
  for (let i = 0; i < line.length; i++) {
    const { x, y, dx, dy, length } = line[i]
    const t = Math.max(0, Math.min(length, (s.x - x) * dx + (s.y - y) * dy))
    const d = (s.x - x - t * dx) ** 2 + (s.y - y - t * dy) ** 2
    if (d < best) {
      best = d
      segment = i
      distance = t + look
    }
  }
  while (distance > line[segment].length) {
    distance -= line[segment].length
    segment = (segment + 1) % line.length
  }
  const { x, y, dx, dy } = line[segment]
  return { x: x + dx * distance, y: y + dy * distance, dx, dy }
}

// The center limits are rasterized. When pinned against a staircase in
// that mask, steer into the closest clear sector instead of sawing at the wall.
const sectors = Array.from({ length: 24 }, (_, i) => direction(i * 8))

function escape(s: State, dx: number, dy: number) {
  let score = -Infinity, best = { x: dx, y: dy }
  for (const v of sectors) {
    const dot = v.x * dx + v.y * dy
    if (dot > score && [.5, 1, 2, 3].every(d => isDrivable(s.x + v.x * d, s.y + v.y * d))) {
      score = dot
      best = v
    }
  }
  return best
}

// Look for passing space on the broad straights. Adjust the target to the
// opposite side of the lane, taking a sharper angle if the gap is closing.
function pass(s: State, trucks: readonly State[], aim: ReturnType<typeof ahead>, lane: number) {
  if (aim.dy !== 0 || Math.abs(aim.y - s.y) > 10) return
  let near = 45
  for (const other of trucks) {
    const gap = (other.x - s.x) * aim.dx
    if (other === s || gap < -5 || gap >= near) continue
    if (Math.abs(other.y - aim.y) > 12 || Math.abs(other.y - s.y) > 12) continue
    if (gap > 15 && other.speed > 0 && other.speed >= s.speed - 8) continue
    near = gap
    lane = other.y > aim.y ? -8 : 8
  }
  while (lane && !isDrivable(aim.x, aim.y + lane + Math.sign(lane))) lane -= Math.sign(lane)
  aim.y += lane
  if (Math.abs(aim.y - s.y) > 8) aim.x = s.x + 10 * aim.dx
}

// Distance to look ahead, preferred lane offset, angle to lift off the
// throttle (radians), and earliest X to boost along the back straight.
const drivers = [
  { look: 23, lane: -1, corner: .35, boost: 56 },
  { look: 22, lane: 2, corner: .35, boost: 81 },
  { look: 21, lane: 1, corner: .45, boost: 70 },
]

export function cpuInput(i: number, trucks: readonly State[]): Input {
  const s = trucks[i], driver = drivers[i - 1]
  const nose = sectors[s.facing >> 3], drift = sectors[s.travel >> 3]
  const blocked = !isDrivable(s.x + nose.x, s.y + nose.y) ||
    !isDrivable(s.x + drift.x, s.y + drift.y) || !isDrivable(s.x + 4 * nose.x, s.y + 4 * nose.y)

  // Hold the grid lanes off the line. If the player hasn't started, #2
  // leaves time for the other pair to clear before pulling around them.
  const start = s.tick < 60 && s.y >= 217 && s.x > 60
  const queued = start && i === 1 && s.tick > 0 && trucks[0].speed === 0
  const aim = ahead(s, blocked ? 7 : driver.look)
  if (!blocked) {
    if (start && !queued) aim.y = s.y
    else pass(s, trucks, aim, driver.lane)
  }
  const dx = aim.x - s.x, dy = aim.y - s.y
  const goal = blocked ? escape(s, dx, dy) : { x: dx, y: dy }
  const error = Math.atan2(nose.y * goal.x - nose.x * goal.y, nose.x * goal.x + nose.y * goal.y)
  const brake = Math.abs(error) > driver.corner || (blocked && s.speed >= 30)
  const straight = s.y < 122 && s.x > driver.boost && s.x < 100 && s.speed >= 48 && s.speed <= 84
  return {
    throttle: (!queued || s.tick >= 36) && (!brake || s.speed < 22),
    left: error > .13,
    right: error < -.13,
    nitro: straight && nose.x === 1 && drift.x === 1 && !s.drifting,
  }
}

// $EDAA updates one driver every other tick. Feed the NES pace into the
// engine as a target so the remaster's driver can still brake for a corner.
export function adjustPace(race: Race) {
  if (race.ticks & 1) return
  const i = (race.ticks >> 1) & 3
  if (!i) return
  const { trucks, laps, gates, catchUp, difficulty } = race
  const behind = laps[i] < laps[0] || (laps[i] === laps[0] && gates[i] < gates[0])
  const close = catchUp >= 60 && laps[i] === laps[0] && gates[i] <= gates[0] + 2
  // $07E2 starts at 32, grows every other race then every race from 10.
  const increases = Math.floor(Math.min(difficulty, 10) / 2) + Math.max(0, difficulty - 10)
  const front = Math.min(68, 32 + 2 * increases)
  const target = trucks[0].speed + catchUp - (3 - i) * 28
  race.pace[i] = behind || close ? Math.max(48, Math.min(84, target)) : front
}

// $EDC9 periodically restores the base speed and $D848 brings it back to
// at least 48. Split that cycle evenly to keep the opening field near 75s
// with our driving lines, while retaining full speed for jumps and boosts.
export function rivalTarget(race: Race, i: number) {
  const phase = (race.ticks - i * 2) & 7
  return phase >= 1 && phase <= 4 ? race.pace[i] : Math.max(48, race.pace[i])
}
