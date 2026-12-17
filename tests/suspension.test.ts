import assert from 'node:assert/strict'
import test from 'node:test'
import { createState } from '../src/physics.ts'
import { createSuspension, terrainRelief, visibleLift } from '../src/suspension.ts'
import { washboard } from '../src/terrainPaint.ts'

const flat = [0, 0, 0, 0]

test('a boosted back-straight jump stays below the HUD without clipping its apex flat', () => {
  // About 15 units of headroom at Y 112 on the upper deck in landscape.
  assert.equal(visibleLift(0, 15), 0)
  assert.equal(visibleLift(7.5, 15), 7.5)
  assert.equal(visibleLift(25, 130), 25)
  assert.ok(visibleLift(24, 15) < visibleLift(25, 15))
  assert.ok(visibleLift(25, 15) < 15)
})

test('painted rocks, hollows and washboard ridges move the tires only at their footprints', () => {
  assert.ok(terrainRelief(112, 106) > 0)
  assert.ok(terrainRelief(152, 118) < 0)
  assert.equal(terrainRelief(140, 220), 0)
  const { x, y, offsets, shear } = washboard
  for (const dx of offsets) {
    const peak = x + dx + 6 * shear
    assert.equal(terrainRelief(peak, y + 6), 1)
    assert.equal(terrainRelief(peak + 4, y + 6), 0)
  }
})

test('a hard landing compresses more than a short hop, rebounds and settles', () => {
  function land(height: number, vz: number) {
    const ride = createSuspension()
    const s = createState()
    ride({ ...s, z: s.z + height, airborne: true }, 0, s.ground, 0, flat)
    ride({ ...s, tick: 1, vz, airborne: true }, 1 / 60, s.ground, 0, flat)
    return (tick: number, dt: number) => ride({ ...s, tick }, dt, s.ground, 0, flat)
  }
  const jump = land(8, -2)
  const hard = jump(3, 1 / 30), soft = land(.5, 1)(3, 1 / 30)
  assert.ok(hard.impact > soft.impact && soft.impact > 0)
  assert.ok(hard.height < soft.height && soft.height < 0)
  const next = jump(11, 8 / 60)
  assert.equal(next.impact, 0)
  assert.ok(next.height > 0)
  const split = land(8, -2)
  for (let i = 2; i <= 10; i++) split(i, 1 / 60)
  assert.ok(Math.abs(split(11, 1 / 60).height - next.height) < 1e-8)
  assert.ok(Math.abs(jump(31, 20 / 60).height) < .01)
})

test('uneven contact, cornering, nitro and reset affect only the visual pose', () => {
  const ride = createSuspension()
  const start = Object.freeze(createState())
  const still = ride(start, 0, start.ground, 0, flat)
  const fast = Object.freeze({ ...start, speed: 55, tick: 2 })
  const rock = ride(fast, 1 / 30, fast.ground, 0, [.6, 0, 0, 0])
  assert.ok(rock.roll > 0 && rock.pitch < 0 && rock.height > 0)
  const nitro = ride({ ...fast, tick: 6, nitros: 24 }, 4 / 60, fast.ground, .3, flat)
  assert.ok(nitro.boosting && nitro.pitch < 0 && nitro.roll < 0)
  assert.deepEqual(ride(start, 0, start.ground, 0, flat), still)
})
