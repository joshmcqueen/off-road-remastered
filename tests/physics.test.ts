import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FixedClock } from '../src/controls.ts'
import { createState, direction, step } from '../src/physics.ts'
import { isDrivable, world } from '../src/track.ts'
import type { Input, State, World } from '../src/types.ts'

const coast: Input = { throttle: false, left: false, right: false, nitro: false }
const gas = { ...coast, throttle: true }
const spray = { ...gas, nitro: true }
const flat: World = {
  spawn: world.spawn,
  sample: () => ({ height: 42, terrain: 8 }),
  collide: () => null,
}

function run(s: State, ticks: number, input: Input, course = flat) {
  for (let i = 0; i < ticks; i++) step(s, input, course)
}

test('flat stock acceleration, packed displacement and coast match the cartridge tables', () => {
  const s = createState(flat)
  const check = (tick: number, speed: number, distance: number) => {
    assert.deepEqual([s.tick, s.speed, flat.spawn.x - s.x, s.y], [tick, speed, distance, flat.spawn.y])
  }
  run(s, 15, gas)
  check(15, 15, 0)
  run(s, 1, gas)
  check(16, 16, 0.25)
  run(s, 39, gas)
  check(55, 55, 18.75)
  run(s, 5, gas)
  check(60, 55, 22.65625)
  run(s, 28, coast)
  check(88, 0, 31.25)
  run(s, 100, coast)
  check(188, 0, 31.25)
})

test('24 stepped directions agree with fixed-point movement, including the duplicated west sector', () => {
  assert.deepEqual(direction(0), direction(8))
  for (let heading = 0; heading < 192; heading += 8) {
    const s = createState(flat)
    s.facing = s.travel = heading
    s.speed = 55
    step(s, gas, flat)
    const { x, y } = direction(heading)
    const dx = s.x - flat.spawn.x, dy = s.y - flat.spawn.y
    assert.ok(Math.abs(x * dy - y * dx) < 0.03 && x * dx + y * dy > 0.75)
    assert.ok(Number.isInteger(256 * dx) && Number.isInteger(256 * dy))
  }
})

test('steering wraps at 192, alternates one and two units and lets travel trail the nose', () => {
  const s = createState(flat)
  const right = { ...gas, right: true }
  const left = { ...gas, left: true }
  step(s, right, flat)
  assert.equal(s.facing, 191)
  step(s, right, flat)
  assert.equal(s.facing, 189)
  run(s, 2, left)
  assert.equal(s.facing, 0)
  run(s, 56, gas)
  step(s, left, flat)
  assert.deepEqual([s.facing, s.travel, s.slip], [1, 177, 7])
  run(s, 7, left)
  assert.deepEqual([s.facing, s.travel, s.slip], [12, 12, 0])
  run(s, 128, right)
  assert.equal(s.facing, 12)
})

test('nitro is edge-triggered, can overshoot the target, stacks and runs out', () => {
  const s = createState(flat)
  step(s, spray, flat)
  assert.deepEqual([s.nitros, s.boost, s.speed], [24, 88, 1])
  run(s, 3, spray)
  assert.deepEqual([s.nitros, s.boost, s.speed], [24, 88, 121])
  step(s, gas, flat)
  step(s, spray, flat)
  assert.deepEqual([s.nitros, s.boost], [23, 160])
  run(s, 2, gas)
  step(s, spray, flat)
  assert.deepEqual([s.nitros, s.boost], [22, 191])
  for (let i = 0; i < 22; i++) {
    step(s, gas, flat)
    step(s, spray, flat)
  }
  run(s, 300, gas)
  step(s, spray, flat)
  assert.deepEqual([s.nitros, s.boost, s.speed], [0, 0, 55])

  const reset = createState(flat)
  assert.deepEqual([reset.tick, reset.speed, reset.nitros, reset.boost, reset.nitroHeld], [0, 0, 25, 0, false])
  run(reset, 30, gas)
  step(reset, spray, flat)
  assert.equal(reset.boost, 112)
})

test('the first real downhill produces a separated airborne truck and a grounded landing', () => {
  const s = createState()
  let clearance = 0
  for (let t = 0; t < 150; t++) {
    const flying = s.airborne
    step(s, gas, world)
    clearance = Math.max(clearance, s.z - s.ground)
    if (flying && !s.airborne) {
      assert.ok(clearance > 3)
      assert.equal(s.z, s.ground)
      assert.equal(s.vz, 0)
      return
    }
  }
  assert.fail('No complete jump before the first bend')
})

test('the same ramp launches at speed 48 and stays grounded at 47', () => {
  const ramp: World = { ...flat, sample: () => ({ height: 42, terrain: 3 }) }
  for (const speed of [47, 48]) {
    const s = createState(ramp)
    s.speed = speed
    step(s, gas, ramp)
    assert.equal(s.airborne, speed === 48)
  }
})

test('a rejected 3-to-7 crest keeps the previous height for the next launch', () => {
  const s = createState(flat)
  s.slope = 3
  s.speed = 55
  s.facing = s.travel = 111
  step(s, gas, { ...flat, sample: () => ({ height: 43, terrain: 7 }) })
  assert.deepEqual([s.slope, s.ground, s.z, s.airborne], [7, 43, 42, false])
})

test('a fast impact deflects travel, stuns for three ticks and reduces speed', () => {
  const s = createState(flat)
  run(s, 60, gas)
  step(s, spray, flat)
  run(s, 2, gas)
  const before = s.speed
  step(s, gas, {
    ...flat,
    collide: (x, y) => ({ x, y, nx: 1, ny: 0, wall: 0 }),
  })
  assert.equal(s.hits, 1)
  assert.equal(s.stun, 3)
  assert.ok(direction(s.travel).x > 0)
  const boosted = { ...s }
  step(boosted, gas, flat)
  step(boosted, spray, flat)
  assert.equal(boosted.stun, 0)
  assert.equal(boosted.nitros, 23)
  run(s, 3, gas)
  assert.equal(s.stun, 0)
  assert.equal(s.travel, s.facing)
  assert.ok(s.speed < before)
})

test('the truck can steer out of the first corner after driving straight into the fence', () => {
  const s = createState()
  run(s, 280, gas, world)
  assert.ok(s.hits > 0 && isDrivable(s.x, s.y))
  const corner = { x: s.x, y: s.y }
  run(s, 80, { ...gas, right: true }, world)
  run(s, 50, gas, world)
  assert.ok(isDrivable(s.x, s.y))
  assert.ok(Math.hypot(s.x - corner.x, s.y - corner.y) > 10)
})

test('stock throttle keeps moving past the inside shoulders and divider ends', () => {
  // Approaches that previously pinned the truck for 7–37 consecutive ticks.
  for (const [x, y, heading, steer, ticks] of [
    [224, 202, 64, 0, 24], [111, 167, 152, 0, 24], [159, 164, 56, 0, 24],
    [211, 193, 96, 22, 55], [54, 148, 0, 46, 55], [110.25, 167.6875, 155, 0, 42],
  ]) {
    const s = createState({ ...world, spawn: { x, y, heading } })
    s.speed = 55
    for (let i = 0; i < ticks; i++) {
      const prevX = s.x, prevY = s.y
      step(s, { ...gas, right: i < steer }, world)
      assert.ok(isDrivable(s.x, s.y))
      assert.ok(Math.hypot(s.x - prevX, s.y - prevY) > .1, `stuck from (${x}, ${y}) at tick ${i}`)
    }
  }
})

test('the same inputs produce identical full state at 30, 60, 120 and 144 Hz', () => {
  function replay(hz: number) {
    const clock = new FixedClock()
    const s = createState()
    for (let frame = 0; frame < 12 * hz; frame++) {
      clock.advance(1000 / hz, () => {
        step(s, {
          throttle: s.tick % 190 < 155,
          left: s.tick % 240 < 42,
          right: s.tick % 240 > 170,
          nitro: s.tick % 169 === 84,
        }, world)
      })
    }
    assert.equal(s.tick, 720)
    assert.ok(isDrivable(s.x, s.y))
    return s
  }
  const baseline = replay(60)
  for (const hz of [30, 120, 144]) assert.deepEqual(replay(hz), baseline)
})

test('each equipment level changes the intended engine, drift and launch tables', () => {
  for (let level = 0; level <= 6; level++) {
    const s = createState(flat, { shocks: level, tires: level, topSpeed: level, acceleration: level })
    step(s, gas, flat)
    assert.equal(s.speed, [1,2,4,7,11,16,22][level])
    run(s, 60, gas)
    assert.equal(s.speed, [55,59,62,64,66,67,68][level])
    s.slip = 60
    step(s, { ...gas, left: true }, flat)
    assert.equal(s.slip, 60 - [1,10,19,27,35,44,52][level])
    const ramp: World = { ...flat, sample: () => ({ height: 42, terrain: 3 }) }
    const jumper = createState(ramp, s.equipment)
    jumper.speed = 55
    jumper.slope = 4
    step(jumper, gas, ramp)
    assert.ok(jumper.airborne)
    assert.equal(jumper.vz * 256, 280 - level * 15)
  }
})
