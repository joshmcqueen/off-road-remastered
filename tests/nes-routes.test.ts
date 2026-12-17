import assert from 'node:assert/strict'
import test from 'node:test'
import { getCircuit } from '../src/circuit.ts'
import { nesCourses } from '../src/courses.ts'
import atlas from '../src/generated/atlas.json' with { type: 'json' }

test('NES racing lines pass through every steering zone in cartridge order', () => {
  for (const course of nesCourses) {
    const { line, isDrivable, classic } = getCircuit(course)
    const { gates } = atlas.nes[course.index]
    let at = 0
    for (const [i, { x, y }] of line.entries()) {
      // The cartridge compares the sheared X coordinate as an unsigned byte.
      if (at < gates.length) {
        const [base, width, lo, hi] = gates.slice(at, at + 4)
        if (((Math.floor(x) + (y >> 1) - base) & 255) < width && y >= lo && y < hi) at += 5
      }
      // Classic Fandango uses discrete steering targets instead of a curve.
      if (classic) continue
      const next = line[(i + 1) % line.length]
      const dx = next.x - x, dy = next.y - y
      const steps = Math.ceil(Math.hypot(dx, dy))
      for (let j = 0; j < steps; j++) {
        assert.ok(isDrivable(x + dx * j / steps, y + dy * j / steps), `${course.name} segment ${i}`)
      }
    }
    assert.equal(at, gates.length, `${course.name} skipped zone ${at / 5}`)
  }
})

test('NES pickups are reachable within the original eight-pixel sprites', () => {
  for (const course of nesCourses) {
    const { isDrivable, pickupSites, elevation, world } = getCircuit(course)
    const { pickupSprites } = atlas.nes[course.index]
    assert.equal(pickupSites.length, 8)
    for (const [i, { x, y, left, top }] of pickupSites.entries()) {
      assert.deepEqual([left, top], pickupSprites.slice(2 * i, 2 * i + 2))
      assert.ok(isDrivable(x, y))
      for (const height of [elevation(x, y), world.sample(x, y).height]) {
        assert.ok(Math.hypot(x - left - 4, y - height - top - 4) <= 4, `${course.name} pickup ${i}`)
      }
    }
  }
})
