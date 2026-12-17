import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { segments } from '../src/boundaries.ts'
import { track } from '../src/data.ts'
import atlas from '../src/generated/atlas.json' with { type: 'json' }
import { nesGround, nesSurface } from '../src/nesGround.ts'

test('NES height grids, route lengths and start boxes match the eight forward courses', () => {
  assert.deepEqual(atlas.nes[5], track)
  assert.deepEqual(atlas.nes.map(data => data.heights.length / 32), [21, 20, 22, 19, 21, 19, 23, 19])
  assert.deepEqual(atlas.nes.map(data => data.gates.length / 5), [8, 9, 8, 11, 12, 12, 9, 8])
  for (const [id, data] of atlas.nes.entries()) {
    const { sample, isDrivable } = nesGround(data)
    const [x, y] = data.spawn
    assert.equal(data.terrain.length, data.heights.length / 2 - 16)
    assert.equal(data.pickupSprites.length, 16)
    assert.equal(data.marker.length, 2)
    assert.deepEqual(sample(x, y), {
      height: [27, 46, 27, 27, 41, 42, 27, 27][id],
      terrain: id === 7 ? 1 : 8,
    })
    // Forward grid offsets at bank 3 $F9B1.
    for (const [dx, dy] of [[0, 0], [18, 0], [-5, 10], [13, 10]]) {
      assert.ok(isDrivable(x + dx, y + dy))
    }
  }
})

test('NES height interpolation and terrain nibbles match the emulated ground routine', () => {
  // JSNES bank 2 $8A40, reading $074E and $5A with $44 = 0. The first
  // 30 columns have complete interpolation neighbors on all eight maps,
  // including the truncated last row of Cliffhanger.
  const hash = createHash('sha256')
  const row = Buffer.alloc(240 * 2)
  for (const data of atlas.nes) {
    const { sample } = nesSurface(data)
    const rows = data.heights.length / 32 - 1
    for (let y = 0; y < rows * 8; y++) {
      for (let x = 0; x < 240; x++) {
        const { height, terrain } = sample(x, data.origin[0] + y)
        row[x * 2] = height
        row[x * 2 + 1] = terrain
      }
      hash.update(row)
    }
  }
  assert.equal(hash.digest('hex'), 'af6cd029fd5e4442736c2db342bce4d6ad6a3ddb85f70b111cf5bc8c92cded46')
})

test('rounded NES contact paths retain the infield islands and resolve every boundary cell', () => {
  const steps = [[-1, 0], [0, -1], [1, 0], [0, 1]]
  for (const [id, data] of atlas.nes.entries()) {
    const { contactPaths, isDrivable, collide } = nesGround(data)
    assert.equal(contactPaths.length, [2, 2, 3, 3, 3, 2, 4, 5][id])
    for (const { a, b, nx, ny } of contactPaths.flatMap(segments)) {
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
      assert.ok(isDrivable(x + .25 * nx, y + .25 * ny))
      assert.ok(!isDrivable(x - .25 * nx, y - .25 * ny))
    }
    let area = 0
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      if (!isDrivable(x, y)) continue
      area++
      for (const [dx, dy] of steps) {
        if (isDrivable(x + dx, y + dy)) continue
        const hit = collide(x, y, x + dx, y + dy)
        assert.ok(hit && isDrivable(hit.x, hit.y))
        assert.ok(Number.isInteger(hit.x * 256) && Number.isInteger(hit.y * 256))
        assert.ok(Math.abs(Math.hypot(hit.nx, hit.ny) - 1) < 1e-8)
      }
    }
    // Number of reachable centers in the original byte masks, before rounding.
    const rawArea = [22872, 18282, 23670, 16573, 21104, 16560, 23509, 20914][id]
    assert.ok(Math.abs(area - rawArea) < rawArea * .01)
  }
})
