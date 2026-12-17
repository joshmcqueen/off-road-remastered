import test from 'node:test'
import assert from 'node:assert/strict'
import { Controls, FixedClock } from '../src/controls.ts'

test('WASD and arrows are independent and clear together on blur', () => {
  const keys = new Controls()
  keys.change('KeyW', true)
  keys.change('ArrowUp', true)
  keys.change('KeyW', false)
  keys.change('ArrowLeft', true)
  keys.change('KeyD', true)
  assert.deepEqual(keys.read(), {throttle: true, left: true, right: true, nitro: false})
  keys.change('Space', true)
  keys.clear()
  assert.deepEqual(keys.read(), {throttle: false, left: false, right: false, nitro: false})
})

test('short taps survive between paints and repeated keydown does not retrigger', () => {
  const keys = new Controls()
  keys.change('Space', true)
  keys.change('Space', true)
  keys.change('Space', false)
  keys.change('Space', true)
  assert.deepEqual(Array.from({length: 5}, () => keys.read().nitro), [true, false, true, true, true])
  keys.change('Space', false)
  assert.equal(keys.read().nitro, false)
})

test('render rate never controls tick rate, and stalls are bounded', () => {
  for (const hz of [20, 30, 50, 59, 60, 90, 120, 144, 165]) {
    const clock = new FixedClock()
    let ticks = 0
    for (let i = 0; i < hz * 10; i++) clock.advance(1000 / hz, () => ticks++)
    assert.equal(ticks, 600)
    clock.advance(30000, () => ticks++)
    assert.equal(ticks, 615)
  }
})
