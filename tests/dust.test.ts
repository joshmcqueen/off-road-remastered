import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { dustCloud } from '../src/dust.ts'
import { createState } from '../src/physics.ts'
import { axle, tread } from '../src/suspension.ts'

function fixture() {
  const group = new THREE.Group()
  const update = dustCloud(group)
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
