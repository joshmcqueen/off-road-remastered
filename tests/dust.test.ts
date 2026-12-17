import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { dustCloud } from '../src/dust.ts'
import { createState } from '../src/physics.ts'
import { axle, tread } from '../src/suspension.ts'

function fixture(circuit?: Parameters<typeof dustCloud>[1]) {
  const group = new THREE.Group()
  const update = dustCloud(group, circuit)
  const { geometry } = group.children[0] as THREE.Mesh
  const truck = Object.freeze({ ...createState(), speed: 55 })
  update(truck, 0, 0, 0, true)
  return { update, truck, geometry }
}

test('a slide sprays the outside tire, rough ground stirs dust, and flight stops emission', () => {
  for (const turn of [-1, 1]) {
    const { update, truck, geometry } = fixture()
    const slide = { ...truck, drifting: true, travel: 16 * turn }
    update(truck, .05, 0, 0, false)
    assert.equal(geometry.drawRange.count, 0)
    update(slide, .05, 0, 0, false)
    assert.ok(geometry.drawRange.count > 0)
    const pos = geometry.getAttribute('position')
    assert.ok((pos.getZ(0) - truck.y) * turn > 0)
    const air = { ...slide, airborne: true }
    for (let i = 0; i < 6; i++) update(air, .1, 0, 0, false)
    assert.equal(geometry.drawRange.count, 0)
    update({ ...truck, x: 112 - axle, y: 106 - tread }, .05, 0, 0, false)
    assert.ok(geometry.drawRange.count > 0)
  }
})

test('bigger impacts throw more clay, which clears on restart', () => {
  const { update, truck, geometry } = fixture()
  update(truck, .016, 0, .25, false)
  const hop = geometry.drawRange.count
  assert.ok(hop > 0)
  update(truck, 0, 0, 0, true)
  assert.equal(geometry.drawRange.count, 0)
  update(truck, .016, 0, .9, false)
  assert.ok(geometry.drawRange.count > hop)
})

test('other courses throw clay from their own ridges and blue spray from submerged tires', () => {
  const { update, truck, geometry } = fixture({
    classic: false,
    elevation: x => 74 + Math.max(0, 1 - Math.abs(x - 140)),
    isWater: (_x, y) => y > 200,
  })
  // A painted bump on Fandango is flat ground here.
  update({ ...truck, x: 112 - axle, y: 106 - tread }, .05, 0, 0, false)
  assert.equal(geometry.drawRange.count, 0)
  update({ ...truck, x: 140 - axle, y: 150 }, .05, 0, 0, false)
  assert.ok(geometry.drawRange.count > 0)
  const colors = geometry.getAttribute('color')
  assert.ok(colors.getX(0) > colors.getZ(0))
  update({ ...truck, x: 160, y: 200 }, .05, 0, 0, false)
  // Existing dust retains its color. Only one rear tire is in water.
  const pos = geometry.getAttribute('position')
  let spray = 0
  for (let i = 0; i < geometry.drawRange.count / 6 * 4; i += 4) {
    const z = (pos.getY(i) + pos.getY(i + 2)) / 2
    assert.ok(z > 74 && z < 77)
    if (colors.getZ(i) > colors.getX(i)) {
      assert.ok(pos.getZ(i) > 200)
      spray++
    }
  }
  assert.ok(colors.getX(0) > colors.getZ(0))
  assert.ok(spray > 0)
})
