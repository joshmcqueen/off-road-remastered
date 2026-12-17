import assert from 'node:assert/strict'
import test from 'node:test'
import { banks, boulders, divots, leftDip, leftRise, washboard } from '../src/terrainPaint.ts'
import { isDrivable, sampleHeight, world } from '../src/track.ts'

test('rock and divot centers sit on reachable slope cells, including flat-looking ground', () => {
  for (const [x, y] of [...boulders, ...divots]) {
    assert.ok(isDrivable(x, y), `off course at ${x}, ${y}`)
    assert.notEqual(world.sample(x, y).terrain, 8, `unmarked terrain at ${x}, ${y}`)
  }
})

test('painted banks run downhill across the racing line', () => {
  for (const [y0, y1, start, end, run] of banks) {
    for (const t of [.3, .5, .7]) {
      const x = start + t * (end - start), y = y0 + t * (y1 - y0)
      assert.ok(isDrivable(x + run / 2, y))
      assert.notEqual(world.sample(x + run / 2, y).terrain, 8)
      assert.ok(sampleHeight(x, y) > sampleHeight(x + run, y), `reversed bank at ${x}, ${y}`)
    }
  }
})

test('the diagonal shoulder after the rocks straddles the last part of the climb', () => {
  const [y0, y1, start, end] = leftRise
  assert.ok(start > end)
  for (const t of [.2, .3, .4, .5, .6, .7, .8]) {
    const x = start + t * (end - start), y = y0 + t * (y1 - y0)
    const shoulder = sampleHeight(x, y), plateau = sampleHeight(x + 6, y)
    assert.ok(sampleHeight(x - 4, y) < shoulder, `paint too far onto the flat at Y ${y}`)
    assert.ok(plateau - shoulder <= 1, `paint too far down the slope at Y ${y}`)
    assert.equal(plateau, sampleHeight(x + 8, y))
  }
})

test('the westbound lane climbs, levels out, dips and climbs again across its width', () => {
  const { fromX, toX, fromY, toY } = leftDip
  for (const t of [.3, .5, .7]) {
    const x = fromX + t * (toX - fromX), y = fromY + t * (toY - fromY)
    const height = (dx: number) => sampleHeight(x + dx, y)
    assert.ok(height(36) < height(18))
    assert.equal(height(18), height(10))
    assert.ok(height(10) > height(0))
    assert.ok(height(0) < height(-12))
  }
})

test('the three diagonal ridges straddle the alternating cells on both sides of the step', () => {
  const { x, y, offsets, shear } = washboard
  const cells = (dy: number) => offsets.map(dx => world.sample(x + dx + shear * dy, y + dy).terrain)
  assert.deepEqual(cells(-5), [1, 3, 1])
  assert.deepEqual(cells(5), [3, 1, 3])
})
