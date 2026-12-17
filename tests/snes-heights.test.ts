import assert from 'node:assert/strict'
import { test } from 'node:test'
import atlas from '../src/generated/atlas.json' with { type: 'json' }
import { createState, step } from '../src/physics.ts'
import { snesGround, snesUV } from '../src/snesGround.ts'

test('SNES elevations pass through the cartridge corner and center samples on all 16 courses', () => {
  assert.equal(atlas.snes.length, 16)
  for (const course of atlas.snes) {
    const ground = snesGround(course)
    for (const table of [course.heights, course.centers, course.flags]) assert.equal(table.length, 44 * 44)
    for (let v = 0; v < 43; v++) for (let u = 0; u < 43; u++) {
      const corner = ground.project(u, v), center = ground.project(u + .5, v + .5)
      const i = u + v * 44
      assert.equal(ground.elevation(corner.x, corner.y), course.heights[i] / 2)
      assert.equal(ground.elevation(center.x, center.y), course.centers[i] / 2)
    }
    for (const { x, y } of course.grid) {
      const { u, v } = snesUV(course, x, y)
      assert.deepEqual(ground.project(u, v), { x, y })
      const { height, terrain } = ground.sample(x, y)
      assert.equal(terrain, 8)
      assert.ok(y - height >= 0 && y - height < 192)
    }
  }
})

test('Fandango projects the start straight and keeps the triangular washboard ramps', () => {
  const ground = snesGround(atlas.snes[4])
  const { x, y } = ground.project(23.875, 4.75)
  assert.equal(Math.round(x), 106)
  assert.equal(Math.round(y - ground.elevation(x, y)), 160)
  const samples = [29.5, 30.5, 31.5, 32.5].map(u => {
    const p = ground.project(u, 14.5)
    return ground.sample(p.x, p.y)
  })
  assert.deepEqual(samples.map(s => s.height), [42.5, 44, 42.5, 44])
  assert.deepEqual(samples.map(s => s.terrain), [3, 1, 3, 1])
  const ramp = ground.project(29.5, 14.25)
  assert.equal(ground.elevation(ramp.x, ramp.y), 43)
})

test('the NES suspension launches over the SNES Fandango bumps at speed', () => {
  const ground = snesGround(atlas.snes[4])
  const course = { ...ground, spawn: { ...ground.project(27, 14.5), heading: 96 }, collide: () => null }
  const input = { throttle: true, left: false, right: false, nitro: false }
  for (const speed of [45, 55]) {
    const truck = createState(course)
    truck.speed = speed
    let lifted = false, landed = false
    for (let i = 0; i < 48; i++) {
      step(truck, input, course, speed)
      if (truck.airborne && truck.z > truck.ground) lifted = true
      if (lifted && !truck.airborne) landed = true
    }
    assert.equal(lifted, speed === 55)
    assert.equal(landed, lifted)
  }
})

test('Pig Bog splits wet and dry triangles within a single tile', () => {
  const ground = snesGround(atlas.snes[14])
  const wet = (u: number, v: number) => {
    const { x, y } = ground.project(26 + u, 4 + v)
    return ground.isWater(x, y)
  }
  assert.equal(wet(.5, .1), false)
  assert.equal(wet(.9, .5), true)
  assert.equal(wet(.1, .5), false)
  assert.equal(wet(.5, .9), true)
})
