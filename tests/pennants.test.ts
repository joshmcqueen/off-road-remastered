import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createPennants } from '../src/pennants.ts'
import { createState } from '../src/physics.ts'
import { createRace, stepRace } from '../src/race.ts'

function fixture() {
  const group = new THREE.Group()
  const update = createPennants(group)
  const flags = group.children.map(m => (m as THREE.Mesh).geometry.getAttribute('position'))
  return { update, flags }
}

test('a close pass bends the pole, then it rebounds, settles and waits for another pass', () => {
  const { update, flags: [pole] } = fixture()
  const rest = pole.array.slice()
  // The first ring of the cylinder is the top of the mast.
  const lean = () => pole.getX(0) - rest[0]
  const driver = { ...createState(), x: 36, y: 130, speed: 55, travel: 144, tick: 300 }
  update([driver], .1)
  const first = lean()
  assert.ok(first > 0)
  const paused = pole.array.slice()
  update([driver], 0)
  assert.deepEqual(pole.array, paused)
  for (let i = 0; i < 4; i++) update([driver], .1)
  assert.ok(lean() < 0 && Math.abs(lean()) < first)
  for (let i = 0; i < 20; i++) update([driver], .1)
  assert.deepEqual(pole.array, rest)

  update([{ ...driver, x: 25 }], .1)
  update([{ ...driver, boost: 112 }], .1)
  assert.ok(lean() > first)
  update([createState()], 0)
  assert.deepEqual(pole.array, rest)
})

test('every marker responds to the actual field even with the player parked', () => {
  const { update, flags } = fixture()
  assert.equal(flags.length, 4)
  const race = createRace()
  const moved = new Set<number>()
  const rest = flags.map(p => p.getX(0))
  // The pack can take a wide line past the upper-left flag for several laps.
  for (let i = 0; i < 2 * 60 * 60 && moved.size < flags.length; i++) {
    stepRace(race, { throttle: false, left: false, right: false, nitro: false })
    update(race.trucks, 1 / 60)
    flags.forEach((p, j) => {
      if (Math.abs(p.getX(0) - rest[j]) > .5) moved.add(j)
    })
  }
  assert.equal(moved.size, flags.length)
})
