import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceLap } from '../src/laps.ts'
import { createState, step } from '../src/physics.ts'
import { createRace, stepRace } from '../src/race.ts'
import { isDrivable, pickupSites, world } from '../src/track.ts'
import { updatePickups } from '../src/pickups.ts'
import { Session } from '../src/session.ts'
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

test('each projected pickup is reachable, survives a high jump and pays only once', () => {
  assert.equal(pickupSites.length, 8)
  for (const site of pickupSites) {
    const { x, y } = site
    assert.ok(isDrivable(x,y))
    const race = createRace()
    const { height } = world.sample(x,y)
    race.pickups.active = { site, amount: 10000, kind: 'cash' }
    for (const t of race.trucks) Object.assign(t, { x, y, ground: height, z: height + 8 })
    updatePickups(race)
    assert.ok(race.pickups.active)
    for (const t of race.trucks) t.z = height
    updatePickups(race)
    assert.equal(race.pickups.active, null)
    assert.deepEqual(race.cash, [10000,0,0,0])
    for (race.ticks = 1; race.ticks < 100; race.ticks++) updatePickups(race)
    assert.deepEqual(race.cash, [10000,0,0,0])
    race.trucks[0].z += 10
    race.trucks[1].nitros = 96
    race.pickups.active = { site, kind: 'nitro', amount: 8 }
    updatePickups(race)
    assert.equal(race.trucks[1].nitros, 99)
    assert.equal(race.pickups.collected?.driver, 1)
  }
})

test('spawn cadence, increasing prizes, later frequency and persistent unclaimed items', () => {
  function spawns(number: number, free = false) {
    const session = new Session()
    session.number = number
    if (free) session.selectCourse(session.course)
    const race = createRace(session)
    const found: Record<string, number[]> = { cash: [], nitro: [] }
    for (race.ticks = 1; race.ticks < 6000; race.ticks++) {
      updatePickups(race)
      const p = race.pickups.active
      if (!p) continue
      assert.equal(race.ticks % 8, 0)
      found[p.kind].push(p.amount)
      race.pickups.active = null
    }
    return found
  }
  const early = spawns(1), late = spawns(10)
  assert.deepEqual(spawns(10, true), early)
  assert.ok(early.cash.length < late.cash.length && early.nitro.length < late.nitro.length)
  assert.deepEqual(late.cash.slice(0,6), [10000,20000,30000,40000,50000,50000])
  assert.deepEqual(late.nitro.slice(0,10), [1,2,3,4,5,6,7,8,9,9])
  const race = createRace(undefined, 158)
  for (let i = 0; i < 690; i++) stepRace(race, idle)
  assert.equal(race.pickups.active?.kind, 'cash')
  const item = race.pickups.active
  for (let i = 0; i < 200; i++) updatePickups(race)
  assert.equal(race.pickups.active, item)
})

test('Level Select keeps first-race rival pace after a long winning streak', () => {
  const s = new Session()
  s.selectCourse(s.course)
  for (let i = 0; i < 14; i++) {
    const win = createRace(s)
    win.order = [0,1,2,3]
    s.settle(win)
    s.selectCourse(s.course)
  }
  const free = createRace(s)
  assert.equal(free.number, 15)
  const first = createRace()
  for (const race of [free, first]) {
    race.grid = 0
    for (let tick = 0; tick < 8; tick++) stepRace(race, idle)
  }
  assert.equal(free.catchUp, first.catchUp)
  assert.deepEqual(free.pace, first.pace)
})

test('the selected course determines the final lap', () => {
  const s = new Session()
  s.selectCourse({ ...s.course, laps: 1 })
  const r = createRace(s)
  r.grid = 0
  r.gates[0] = 12
  r.trucks[0].x = 122
  r.trucks[0].speed = 55
  stepRace(r, idle)
  assert.equal(r.order?.[0], 0)
})

test('fourth stripe freezes the field and resolves a tie by slot, then gate progress', () => {
  const r = createRace()
  r.grid = 0
  r.laps = [4,4,4,4]
  r.gates = [12,2,12,6]
  for (const i of [0,2]) {
    const t = r.trucks[i]
    t.x = 119 - (t.y - 227) * .4 + .25
    t.speed = 55
  }
  stepRace(r, idle)
  assert.deepEqual(r.order, [0,2,3,1])
  assert.equal(Math.max(...r.laps),4)
  const copy = structuredClone(r)
  stepRace(r, idle)
  assert.deepEqual(r, copy)
})
