import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { blasterMarkers, blasterSpans, cableRow } from '../src/blaster.ts'
import { getCircuit } from '../src/circuit.ts'
import { originalCourses, snesCourses } from '../src/courses.ts'
import { createPennants } from '../src/pennants.ts'
import { createState } from '../src/physics.ts'
import { createRace, stepRace } from '../src/race.ts'
import { Session } from '../src/session.ts'
import { createTrackProps, starterPosition } from '../src/trackProps.ts'

test('each starter and pennant projects onto its course after the elevation transform', () => {
  for (const course of originalCourses) {
    const circuit = getCircuit(course)
    const flags = new THREE.Group()
    createPennants(flags, circuit)
    assert.ok(flags.children.length >= 2, course.name)
    const starter = starterPosition(circuit)
    const [x, y] = circuit.marker!
    assert.equal(starter.x, x)
    assert.equal(starter.z - starter.y, y + (course.platform === 'nes' ? 4 : 0))
    for (const [i, { position }] of flags.children.entries()) {
      const row = position.z - position.y - circuit.imageTop
      assert.ok(row >= 0 && row < 192, course.name)
      const marker = circuit.markers?.[i]
      if (course.id === 'snes-blaster') {
        assert.deepEqual({ x: position.x, row }, blasterMarkers[i])
      } else if (marker) assert.ok(Math.abs(row - (marker.y - marker.z + 7)) < 1)
    }
  }
})

test('starter ladders reach the retaining wall base without spilling onto the apron', () => {
  for (const course of originalCourses) {
    const circuit = getCircuit(course)
    const group = new THREE.Group()
    createTrackProps(group, circuit)
    const deck = group.getObjectByName('Starter deck') as THREE.Mesh
    const vertices = deck.geometry.getAttribute('position')
    const row = deck.position.z - deck.position.y - circuit.imageTop
    let foot = row
    for (let i = 0; i < vertices.count; i++) {
      foot = Math.max(foot, row + vertices.getZ(i) - vertices.getY(i))
    }
    const wall = course.platform === 'snes' ? 11 : circuit.classic ? 25 : 17
    assert.ok(Math.abs(foot - Math.min(row + wall, 192)) < .01, course.id)
  }
})

test('loose bales react to a grounded pass, pause and return without affecting the truck', () => {
  const circuit = getCircuit(snesCourses.find(c => c.id === 'snes-sidewinder')!)
  const group = new THREE.Group()
  const update = createTrackProps(group, circuit)
  const { x, y } = circuit.bales![0]
  const mesh = group.children.find(m => m.position.x === x && m.position.z === y)!
  const start = mesh.position.clone()
  const truck = { ...createState(circuit.world), x, y, speed: 50, tick: 120 }
  update([{ ...truck, z: truck.ground + 9 }], .1)
  assert.deepEqual(mesh.position, start)
  const before = structuredClone(truck)
  update([truck], .1)
  assert.deepEqual(truck, before)
  const moved = mesh.position.clone()
  assert.ok(moved.y > start.y)
  update([truck], 0)
  assert.deepEqual(mesh.position, moved)
  for (let i = 0; i < 21; i++) update([{ ...truck, x: x + 20 }], .1)
  assert.deepEqual(mesh.position, start)
  update([truck], .1)
  update([createState(circuit.world)], 0)
  assert.deepEqual(mesh.position, start)
})

function blaster() {
  const session = new Session()
  session.selectCourse(snesCourses.find(c => c.id === 'snes-blaster')!)
  const race = createRace(session)
  const group = new THREE.Group()
  const update = createTrackProps(group, race.circuit)
  const cloth = group.getObjectByName('Blaster bunting') as THREE.Mesh
  const positions = cloth.geometry.getAttribute('position')
  const rest = positions.array.slice()
  // Six triangles per span. Each has two pinned corners, a fold and a tip.
  assert.equal(positions.count, 4 * 6 * 5)
  const lean = (flag: number) => {
    const tip = flag * 5 + 4
    return positions.getX(tip) - rest[tip * 3]
  }
  return { race, update, positions, rest, lean }
}

test('Blaster arches span the four rail openings with all blue pennants outside', () => {
  const { positions, race } = blaster()
  for (const [i, { left, right, row, west, east, base }] of blasterSpans.entries()) {
    const sprite = race.circuit.banners![i]
    assert.ok(Math.abs((left + right) / 2 - (sprite.x + 15.5)) < 2.1)
    assert.ok(Math.abs(row - (sprite.y - sprite.z + 7)) <= 3)
    if (i > 0) assert.ok(row < cableRow(blasterSpans[i - 1].row, 0) - 1)
    assert.ok(west < left && right < east && base > row)
    const marker = blasterMarkers[i]
    assert.ok(marker.x + 6 < left || marker.x > right)
    assert.equal(marker.row, base)
    for (let j = 0; j < 6; j++) {
      const k = (6 * i + j) * 5
      assert.ok(Math.abs(positions.getX(k) - (left + (right - left) * j / 6)) < .001)
      assert.ok(Math.abs(positions.getZ(k) - positions.getY(k) - cableRow(row, j / 6)) < .001)
    }
  }
})

test('Blaster bunting responds only inside the posts, rebounds, pauses and resets', () => {
  const { race, update, positions, rest, lean } = blaster()
  const driver = race.trucks[0], depth = positions.getZ(0)
  const pass = (x: number) => {
    Object.assign(driver, { x, y: depth - 11, speed: 80, tick: 30 })
    update([driver], 1 / 60)
    // A fast jump crosses the whole trigger between rendered frames.
    Object.assign(driver, { y: depth + 3, tick: 36, airborne: true, z: driver.ground + 12 })
    const before = structuredClone(driver)
    update([driver], .1)
    assert.deepEqual(driver, before)
  }
  pass(positions.getX(0) - 1)
  assert.deepEqual(positions.array, rest)
  update([createState(race.circuit.world)], 0)
  pass(positions.getX(4))
  update([driver], .1)
  assert.ok(lean(0) < -1 && Math.abs(lean(0)) > Math.abs(lean(5)))
  assert.equal(lean(6), 0)
  assert.deepEqual(positions.array.slice(0, 6), rest.slice(0, 6))
  const paused = positions.array.slice()
  update([driver], 0)
  assert.deepEqual(positions.array, paused)
  for (let i = 0; i < 4; i++) update([driver], .1)
  assert.ok(lean(0) > 0)
  update([createState(race.circuit.world)], 0)
  assert.deepEqual(positions.array, rest)
})

test('the CPU field sets all four Blaster strings in motion in turn, then they settle', () => {
  const { race, update, positions, rest, lean } = blaster()
  const moved = new Set<number>()
  const idle = { throttle: false, left: false, right: false, nitro: false }
  while (race.ticks < 1100 && !race.order) {
    stepRace(race, idle)
    update(race.trucks, 1 / 60)
    for (let i = 0; i < 4; i++) if (Math.abs(lean(i * 6 + 2)) > .5) moved.add(i)
  }
  assert.deepEqual([...moved], [3, 2, 1, 0])
  assert.deepEqual(positions.array, rest)
})
