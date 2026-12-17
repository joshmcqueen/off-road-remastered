import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceLap } from '../src/laps.ts'
import { createState, step } from '../src/physics.ts'
import { createRace, stepRace } from '../src/race.ts'
import { moneyBag, world } from '../src/track.ts'
import drive from './drive.json' with { type: 'json' }

const idle = { throttle: false, left: false, right: false, nitro: false }

test('four trucks wait 90 ticks on their own terrain, then the clock and throttle start together', () => {
  const race = createRace()
  assert.deepEqual(race.laps, [1, 1, 1, 1])
  assert.deepEqual(race.cash, [0, 0, 0, 0])
  assert.equal(race.grid, 90)
  const positions = [[140, 220], [157, 220], [135, 233], [152, 233]]
  assert.deepEqual(race.trucks.map(s => [s.x, s.y]), positions)
  for (let i = 0; i < 90; i++) {
    stepRace(race, { ...idle, throttle: true, nitro: true, right: true })
    assert.equal(race.grid, 89 - i)
    assert.equal(race.ticks, 0)
    for (const [car, s] of race.trucks.entries()) {
      const [x, y] = positions[car]
      const { height } = world.sample(x, y)
      assert.deepEqual([s.x, s.y, s.z, s.ground, s.facing, s.travel, s.speed, s.tick, s.nitros],
        [x, y, height, height, 0, 0, 0, 0, 25])
    }
  }

  // A boost held through the starter's signal must be released before it can fire.
  const held = { ...idle, throttle: true, nitro: true }
  const player = race.trucks[0]
  stepRace(race, held)
  assert.equal(race.ticks, 1)
  assert.deepEqual(race.trucks.map(s => s.tick), [1, 1, 1, 1])
  assert.deepEqual([player.speed, player.nitros], [1, 25])
  stepRace(race, { ...held, nitro: false })
  stepRace(race, held)
  assert.equal(player.nitros, 24)
})

test('the recorded drive scores three ordered laps on the painted stripe, excluding the opening pass', () => {
  const truck = createState()
  const finishes: number[] = []
  let gate = 0
  for (const [ticks, keys] of drive) {
    assert.ok(typeof ticks === 'number' && typeof keys === 'string')
    const input = {
      throttle: keys.includes('W'), left: keys.includes('A'),
      right: keys.includes('D'), nitro: keys.includes(' '),
    }
    for (let i = 0; i < ticks; i++) {
      const from = { x: truck.x, y: truck.y }
      step(truck, input)
      const next = advanceLap(gate, from, truck)
      if (next === gate) continue
      assert.equal(advanceLap(gate, truck, from), gate, 'reverse crossing credited')
      assert.equal(next, (gate + 1) % 13, 'skipped a checkpoint')
      if (next === 0) {
        assert.equal(advanceLap(0, from, truck), 0, 'stripe credited out of order')
        finishes.push(truck.tick)
      }
      gate = next
    }
  }
  // The raked stripe is a few units before the independent X=115 replay gate.
  assert.deepEqual(finishes, [1197, 2340, 3482])
})

test('parallel lanes and the other chute cannot advance a missing gate', () => {
  // Westbound at X=71 on the bottom straight instead of the upper left lane.
  assert.equal(advanceLap(3, { x: 71.5, y: 220 }, { x: 71, y: 220 }), 3)
  // Northbound through Y=171 in the right chute instead of the left.
  assert.equal(advanceLap(2, { x: 152, y: 171.5 }, { x: 152, y: 171 }), 2)
  // Across the extension of the stripe on the back straight.
  assert.equal(advanceLap(12, { x: 165.5, y: 112 }, { x: 164.5, y: 112 }), 12)
})

test('the bag appears ten seconds after release, survives a high jump and pays once', () => {
  const race = createRace()
  for (let i = 0; i < 90 + 599; i++) stepRace(race, idle)
  assert.equal(race.bag, false)
  const player = race.trucks[0]
  const { x, y } = moneyBag
  const { height } = world.sample(x, y)
  Object.assign(player, { x, y, ground: height, z: height + 8, airborne: true })
  stepRace(race, idle)
  assert.equal(race.bag, true)
  assert.equal(race.cash[0], 0)
  player.z = height
  stepRace(race, idle)
  assert.equal(race.bag, false)
  assert.ok(moneyBag.amount > 0)
  assert.deepEqual(race.cash, [moneyBag.amount, 0, 0, 0])
  for (let i = 0; i < 600; i++) stepRace(race, idle)
  assert.equal(race.bag, false)
  assert.deepEqual(race.cash, [moneyBag.amount, 0, 0, 0])
})
