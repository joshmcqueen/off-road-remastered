import assert from 'node:assert/strict'
import test from 'node:test'
import drive from './drive.json' with { type: 'json' }
import { Controls } from '../src/controls.ts'
import { createState, step } from '../src/physics.ts'
import { isDrivable, world } from '../src/track.ts'

// Test-only gates in unprojected course coordinates. The opening pass from the
// grid to the stripe does not count. Each loop must cross every gate in order.
const gates = [
  ['x', 60, -1, 210, 236],  // bottom straight, west
  ['y', 205, -1, 1, 35],    // bottom left
  ['x', 65, 1, 160, 200],   // lower left, east
  ['y', 156, -1, 96, 123],  // up through the left chute
  ['x', 65, -1, 122, 153],  // upper left, west
  ['y', 122, -1, 9, 43],    // top left
  ['x', 140, 1, 86, 122],   // back straight, east
  ['y', 123, 1, 217, 253],  // top right
  ['x', 190, -1, 122, 153], // upper right, west
  ['y', 159, 1, 134, 166],  // down through the right chute
  ['x', 190, 1, 160, 200],  // lower right, east
  ['y', 205, 1, 217, 243],  // bottom right
  ['x', 115, -1, 200, 236], // past the stripe
] as const

test('stock truck completes three consecutive Fandango circuits on recorded keys', t => {
  const controls = new Controls()
  const s = createState()
  let passed = 0
  let jumps = 0
  const finishes: number[] = []
  // Each pair holds the listed keys for that many 60 Hz logic ticks.
  for (const [ticks, keys] of drive) {
    assert.ok(typeof ticks === 'number' && Number.isInteger(ticks) && ticks > 0)
    assert.ok(typeof keys === 'string' && /^[WAD ]*$/.test(keys))
    for (const key of 'WAD ') controls.change(key === ' ' ? 'Space' : 'Key' + key, keys.includes(key))
    for (let i = 0; i < ticks; i++) {
      const [axis, line, sign, min, max] = gates[passed % gates.length]
      const prev = s[axis]
      const flying = s.airborne
      step(s, controls.read(), world)
      assert.ok(isDrivable(s.x, s.y), `left the course at tick ${s.tick}`)
      if (!flying && s.airborne) jumps++
      const across = axis === 'x' ? s.y : s.x
      if ((prev - line) * sign < 0 && (s[axis] - line) * sign >= 0 && across >= min && across <= max) {
        passed++
        if (passed % gates.length === 0) finishes.push(s.tick)
      }
    }
  }
  assert.equal(passed, 3 * gates.length, `passed ${passed} gates, ended at (${s.x}, ${s.y})`)
  assert.equal(s.hits, 0)
  assert.ok(jumps >= 3)
  t.diagnostic(`Finish ticks ${finishes.join(', ')}. Jumps ${jumps}. Wall contacts ${s.hits}.`)
})
