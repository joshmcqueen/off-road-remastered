import assert from 'node:assert/strict'
import test from 'node:test'
import { segments } from '../src/boundaries.ts'
import { getCircuit } from '../src/circuit.ts'
import { originalCourses } from '../src/courses.ts'
import { createState, step } from '../src/physics.ts'
import { createRace, stepRace } from '../src/race.ts'
import { Session } from '../src/session.ts'

const circuits = originalCourses.map(getCircuit).filter(c => !c.classic)
const throttle = { throttle: true, left: false, right: false, nitro: false }

test('trucks can take the visible shoulder but still stop at each divider or bank', () => {
  // World XY just inside the old exclusion band, followed by a blocked X
  // on the same row. Include the approach on both sides of Blaster's jump.
  const probes: [string, number, number, number][] = [
    ['snes-fandango', 22, 188, 25],
    ['snes-sidewinder', 111, 133, 114],
    ['snes-wipeout', 101, 121, 97],
    ['snes-big-dukes', 107, 191, 110],
    ['snes-blaster', 8, 207, 4],
    ['snes-cliffhanger', 36, 96, 38],
    ['snes-cliffhanger', 207, 99, 204],
    ['snes-huevos-grande', 92, 135, 96],
    ['snes-hurricane-gulch', 233, 124, 232],
    ['snes-cuttoff-pass', 23, 135, 24],
    ['snes-boulder-hill', 218, 85, 215],
    ['snes-redoubt-about', 57, 134, 59],
    ['snes-rio-trio', 75, 65, 76],
    ['snes-rio-trio', 143, 133, 144],
    ['snes-rio-trio', 42, 167, 43],
    ['snes-leapin-lizards', 90, 65, 96],
    ['snes-shortcut', 35, 129, 38],
    ['snes-pig-bog', 81, 171, 79],
    ['snes-volcano-valley', 250, 90, 252],
    ['sidewinder', 104, 144, 113],
    ['wipeout', 198, 120, 191],
    ['big-dukes', 199, 101, 190],
    ['blaster', 16, 154, 25],
    ['blaster', 133, 155, 146],
    ['blaster', 74, 216, 62],
    ['cliffhanger', 72, 129, 61],
    ['huevos-grande', 207, 127, 197],
    ['hurricane-gulch', 247, 129, 255],
  ]
  for (const [id, x, y, blocked] of probes) {
    const { world, isDrivable } = circuits.find(c => c.course.id === id)!
    const start = x - Math.sign(blocked - x)
    const label = `${id} at (${x}, ${y})`
    assert.ok(isDrivable(start, y) && isDrivable(x, y), label)
    assert.equal(world.collide(start, y, x, y), null, label)
    assert.ok(!isDrivable(blocked, y), label)
    assert.ok(world.collide(x, y, blocked, y), label)
  }
})

test('both west-facing flags on Rio Trio allow a straight pass beside the end panel', () => {
  const { world } = circuits.find(c => c.course.id === 'snes-rio-trio')!
  for (const [x, y, ticks] of [[73, 48, 50], [41, 149, 48]]) {
    const truck = createState({ ...world, spawn: { x, y, heading: 64 } })
    truck.speed = 55
    for (let i = 0; i < ticks; i++) step(truck, throttle, world)
    assert.equal(truck.hits, 0)
    assert.equal(truck.x, x)
    assert.ok(truck.y > y + 35)
  }
})

test('the narrow diagonal between the two upper islands on SNES Hurricane Gulch remains open', () => {
  const { isDrivable } = circuits.find(c => c.course.id === 'snes-hurricane-gulch')!
  for (let y = 96; y <= 114; y += .5) assert.ok(isDrivable(108 - y / 2, y))
})

test('a stock truck can collect a pickup and drive through the next bend without clipping a wall', () => {
  // Stay under power past the two Blaster divider ends, Hurricane Gulch's
  // right wall and the kink beside Rio Trio's hay bales.
  const runs = [
    { id: 'blaster', index: 3, x: 132, y: 135, heading: 64, ticks: 50, kind: 'nitro' },
    { id: 'blaster', index: 4, x: 14, y: 135, heading: 64, ticks: 50, kind: 'nitro' },
    { id: 'hurricane-gulch', index: 0, x: 242, y: 110, heading: 56, ticks: 50, kind: 'nitro' },
    { id: 'snes-rio-trio', index: 0, x: 140, y: 108, heading: 64, ticks: 60, kind: 'cash' },
  ] as const
  for (const { id, index, x, y, heading, ticks, kind } of runs) {
    const session = new Session()
    session.selectCourse(originalCourses.find(c => c.id === id)!)
    const race = createRace(session)
    const truck = createState({ ...race.circuit.world, spawn: { x, y, heading } })
    truck.speed = 55
    race.trucks[0] = truck
    race.grid = 0
    race.pickups.active = { site: race.circuit.pickupSites[index], kind, amount: kind === 'cash' ? 10_000 : 1 }
    for (let i = 0; i < ticks; i++) stepRace(race, throttle)
    if (kind === 'cash') assert.equal(race.cash[0], 10_000, id)
    else assert.equal(truck.nitros, 26, id)
    assert.equal(truck.hits, 0, id)
    assert.ok(truck.y > y + 35, id)
  }
})

test('NES center limits stay below the raised back rail and allow a glancing slide', () => {
  for (const { course, contactPaths, elevation, imageTop, isDrivable, world } of circuits) {
    if (course.platform !== 'nes') continue
    for (const { a, b, nx, ny } of contactPaths.flatMap(segments)) {
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
      const label = `${course.id} at (${x}, ${y})`
      assert.ok(a.y - elevation(a.x, a.y) - imageTop >= 3, label)
      assert.ok(isDrivable(x + .25 * nx, y + .25 * ny), label)
      assert.ok(!isDrivable(x - .25 * nx, y - .25 * ny), label)
      const hit = world.collide(x + .25 * nx, y + .25 * ny,
        x - .25 * nx - .25 * ny, y - .25 * ny + .25 * nx)
      assert.ok(hit && isDrivable(hit.x, hit.y), label)
      assert.ok((hit.y - y) * nx - (hit.x - x) * ny > .24, label)
    }
  }
})
