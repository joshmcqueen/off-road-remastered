import assert from 'node:assert/strict'
import test from 'node:test'
import { FixedClock } from '../src/controls.ts'
import { originalCourses } from '../src/courses.ts'
import { createState } from '../src/physics.ts'
import { createRace, stepRace } from '../src/race.ts'
import { Session } from '../src/session.ts'
import { isDrivable, world } from '../src/track.ts'

const idle = { throttle: false, left: false, right: false, nitro: false }

test('each rival can lap a parked player repeatedly using jumps and nitros', t => {
  const race = createRace()
  const flew = new Set<number>()
  for (let tick = 0; tick < 90 + 60 * 60; tick++) {
    const before = [...race.laps]
    stepRace(race, idle)
    for (const [i, truck] of race.trucks.entries()) {
      assert.equal(truck.tick, race.ticks)
      assert.ok(isDrivable(truck.x, truck.y), `truck ${i + 1} left the road at tick ${tick}`)
      if (truck.airborne) flew.add(i)
      if (race.laps[i] !== before[i]) {
        assert.equal(race.laps[i], before[i] + 1)
        assert.ok(truck.y >= 217 && Math.abs(truck.x - 119) < 10, 'credited away from the stripe')
      }
    }
  }
  assert.equal(race.laps[0], 1)
  for (const i of [1, 2, 3]) {
    assert.ok(race.laps[i] >= 3, `truck ${i + 1} stuck on lap ${race.laps[i]}`)
    assert.ok(flew.has(i))
    assert.ok(race.trucks[i].nitros < 25)
  }
  t.diagnostic(`Laps after one minute: ${race.laps.join(', ')}`)
})

test('rivals recover from pointing backwards and running into a wall', () => {
  const race = createRace()
  for (let i = 0; i < 90; i++) stepRace(race, idle)
  // Point #2 east along the inside wall and #3 south into the outside wall.
  for (const [car, x, y, heading] of [[1, 100, 217, 96], [2, 95, 235, 64]]) {
    race.trucks[car] = createState({ ...world, spawn: { x, y, heading } })
    race.trucks[car].speed = 55
  }
  for (let i = 0; i < 40 * 60; i++) stepRace(race, idle)
  assert.ok(race.trucks[2].hits > 0)
  for (const i of [1, 2, 3]) assert.ok(race.laps[i] >= 2, `truck ${i + 1} failed to recover`)
})

test('a stopped player across the narrow left chute cannot pin the field', () => {
  const race = createRace()
  race.trucks[0] = createState({ ...world, spawn: { x: 113, y: 166, heading: 0 } })
  for (let i = 0; i < 90 + 40 * 60; i++) stepRace(race, idle)
  for (const i of [1, 2, 3]) assert.ok(race.laps[i] >= 2, `truck ${i + 1} blocked`)
})

test('the same driving inputs reproduce every truck and race counter across frame rates', () => {
  function run(hz: number) {
    const clock = new FixedClock()
    const race = createRace()
    for (let frame = 0; frame < hz * 30; frame++) {
      clock.advance(1000 / hz, () => stepRace(race, {
        throttle: true,
        right: race.ticks % 300 > 160,
        left: race.ticks % 300 < 20,
        nitro: race.ticks % 250 === 85,
      }))
    }
    assert.equal(race.ticks, 30 * 60 - 90)
    return race
  }
  assert.deepEqual(run(30), run(144))
})

test('the classic field finishes four laps and adjusts pace when the player leads', () => {
  const race = createRace()
  while (!race.order && race.ticks <= 6000) stepRace(race, idle)
  assert.equal(race.order?.length, 4)
  assert.equal(race.order?.[3], 0)
  assert.ok(race.ticks > 60*68 && race.ticks < 60*85)
  assert.equal(race.laps[race.order![0]], 4)
  const next = createRace()
  next.grid = 0
  next.laps[0] = 2
  next.trucks[0].speed = 55
  for (let i = 0; i < 8; i++) stepRace(next, { ...idle, throttle: true })
  assert.deepEqual(next.pace.slice(1), [48,67,84])
  next.catchUp += 8
  for (let i = 0; i < 8; i++) stepRace(next, { ...idle, throttle: true })
  assert.deepEqual(next.pace.slice(1), [48,75,84])
})

test('the field can finish every selectable course with a parked player', () => {
  for (const course of originalCourses) {
    const session = new Session()
    session.selectCourse(course)
    const race = createRace(session)
    while (!race.order && race.ticks < 6000) {
      stepRace(race, idle)
      for (const truck of race.trucks) {
        assert.ok(race.circuit.isDrivable(truck.x, truck.y), `${course.id} off the road at tick ${race.ticks}`)
      }
    }
    assert.equal(race.order?.length, 4, `${course.id} timed out`)
    assert.equal(race.order?.[3], 0, course.id)
    for (const i of [1, 2, 3]) {
      assert.equal(race.laps[i], course.laps, `${course.id} truck ${i + 1} fell behind`)
    }
  }
})

test('rivals take both roads on each split course', () => {
  // Points well inside each branch, away from the fork and rejoin.
  const forks = [
    { id: 'snes-cuttoff-pass', main: [16, 126], alternate: [78, 149] },
    { id: 'snes-shortcut', main: [24, 118], alternate: [130, 145] },
  ]
  for (const { id, main, alternate } of forks) {
    const session = new Session()
    session.selectCourse(originalCourses.find(course => course.id === id)!)
    const race = createRace(session)
    const routes = [main, alternate].map(([x, y]) => ({ x, y, drivers: new Set<number>() }))
    while (!race.order && race.ticks < 6000) {
      stepRace(race, idle)
      for (const { x, y, drivers } of routes) {
        for (const i of [1, 2, 3]) {
          const truck = race.trucks[i]
          if (Math.hypot(truck.x - x, truck.y - y) < 12) drivers.add(i)
        }
      }
    }
    for (const { drivers } of routes) assert.equal(drivers.size, 3, id)
  }
})
