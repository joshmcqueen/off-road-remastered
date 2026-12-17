import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveContacts } from '../src/contacts.ts'
import { createState, step } from '../src/physics.ts'
import { isDrivable, world } from '../src/track.ts'
import type { State } from '../src/types.ts'

const truck = (x: number, speed = 0, heading = 0) => ({
  ...createState(), x, speed, facing: heading, travel: heading,
})

function onTrack(s: State) {
  assert.ok(isDrivable(s.x, s.y))
  assert.ok(Number.isInteger(s.x * 256) && Number.isInteger(s.y * 256))
}

test('a rear impact transfers speed once and identifies the pair without a wall hit', () => {
  const lead = truck(130, 20), chase = truck(141, 80)
  const trucks = [lead, truck(170), chase, truck(190)]
  assert.equal(resolveContacts(trucks), 0b0101)
  assert.ok(chase.x - lead.x >= 13)
  assert.deepEqual([lead.speed, chase.speed], [38, 62])
  assert.equal(lead.hits + chase.hits, 0)
  assert.equal(resolveContacts(trucks), 0)
  trucks.forEach(onTrack)
})

test('a separating pair is pushed apart without slowing or triggering another sound', () => {
  const lead = truck(130, 55), chase = truck(141, 20)
  assert.equal(resolveContacts([lead, chase]), 0)
  assert.ok(chase.x - lead.x >= 13)
  assert.deepEqual([lead.speed, chase.speed], [55, 20])
})

test('a truck with roof clearance can overfly another truck until landing', () => {
  const lead = truck(130, 20), chase = truck(141, 80)
  chase.airborne = true
  chase.z += 6
  const before = structuredClone([lead, chase])
  assert.equal(resolveContacts([lead, chase]), 0)
  assert.deepEqual([lead, chase], before)
  chase.z -= 3
  assert.equal(resolveContacts([lead, chase]), 3)
})

test('side contact at the outer wall yields space on the open side only', () => {
  const outer = truck(140), inner = truck(140)
  outer.y = 236 - 1 / 256
  inner.y = 232
  resolveContacts([outer, inner])
  assert.ok(outer.y - inner.y > 8.95)
  onTrack(outer)
  onTrack(inner)
})

test('separation and impact use the selected course boundaries', () => {
  const lead = truck(130, 20), chase = truck(141, 80)
  resolveContacts([lead, chase], {
    ...world,
    collide: (_, __, x, y) => x < 130 ? { x: 130, y, nx: 1, ny: 0, wall: 0 } : null,
  })
  assert.equal(lead.x, 130)
  assert.ok(chase.x - lead.x > 12.95)
})

test('simultaneous landings separate deterministically even with coincident centers', () => {
  const pile = Array.from({ length: 4 }, () => truck(140))
  const replay = structuredClone(pile)
  resolveContacts(pile)
  resolveContacts(replay)
  assert.deepEqual(replay, pile)
  pile.forEach(onTrack)
  pile.sort((a, b) => a.x - b.x)
  for (let i = 1; i < pile.length; i++) assert.ok(pile[i].x - pile[i - 1].x > 12.9)
})

test('a head-on pair and a direct hit on a parked truck can slide past without steering', () => {
  const gas = { throttle: true, left: false, right: false, nitro: false }
  for (const moving of [true, false]) {
    const a = truck(140, 55), b = truck(126, moving ? 55 : 0, moving ? 96 : 0)
    for (let i = 0; i < 120; i++) {
      step(a, gas)
      step(b, { ...gas, throttle: moving })
      resolveContacts([a, b])
      onTrack(a)
      onTrack(b)
    }
    assert.ok(a.x < b.x)
  }
})
