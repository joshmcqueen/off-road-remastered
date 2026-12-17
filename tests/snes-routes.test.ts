import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import atlas from '../src/generated/atlas.json' with { type: 'json' }
import { snesUV } from '../src/snesGround.ts'

test('SNES starting positions and headings match all 16 emulated grids', () => {
  // Snes9x WRAM $04E9–$0500 in course ID order, after $862C positions
  // all trucks on the first forward occurrence of each course.
  const hash = createHash('sha256')
  for (const course of atlas.snes) {
    assert.equal(course.grid.length, 4)
    const bytes = Buffer.alloc(24)
    for (const [i, truck] of course.grid.entries()) {
      const { u, v } = snesUV(course, truck.x, truck.y)
      bytes.writeUInt16LE(Math.round(u * 256), i * 2)
      bytes.writeUInt16LE(Math.round(v * 256), 8 + i * 2)
      assert.ok(truck.heading === 0 || truck.heading === 96)
      bytes.writeUInt16LE(truck.heading === 0 ? 128 : 0, 16 + i * 2)
    }
    hash.update(bytes)
  }
  assert.equal(hash.digest('hex'), '46095fc4762bdd4d77c3430eee3a0dd739c0c29d77a91e75fb0da19e7cf80860')
})

test('SNES forks retain distinct driving lines and common mandatory gates', () => {
  assert.deepEqual(atlas.snes.map(c => c.route.length), [17, 14, 14, 14, 20, 17, 15, 12, 15, 7, 12, 13, 10, 13, 12, 9])
  for (const [id, { route, stripe, alternate }] of atlas.snes.entries()) {
    assert.equal(route[0].x, stripe.x)
    assert.equal(route[0].y, stripe.y)
    assert.ok(stripe.rake < 0)
    assert.equal(route[0].optional, false)
    for (const gate of [...route, ...alternate]) assert.ok(gate.halfWidth > 0 && gate.halfHeight > 0)
    if (id === 8 || id === 13) {
      assert.notDeepEqual(alternate, route)
      assert.deepEqual(alternate.filter(p => !p.optional), route.filter(p => !p.optional))
    } else assert.equal(alternate.length, 0)
  }
  // Pig Bog's four numbered markers, with optional guides between them.
  assert.deepEqual(atlas.snes[14].route.flatMap((p, i) => p.optional ? [] : [i]), [0, 3, 6, 9])
})

test('SNES pickup sites project onto the playfield at the original sprite centers', () => {
  for (const course of atlas.snes) {
    assert.equal(course.pickups.length, 4)
    for (const { x, y, z } of course.pickups) {
      assert.ok(x >= 0 && x < 256 && y - z >= 0 && y - z < 192)
    }
  }
  // Fandango's third pickup appears at OAM (227,125), 16×16, with 15
  // scanlines above the cropped playfield.
  const { x, y, z } = atlas.snes[4].pickups[2]
  assert.equal(Math.floor(x) - 8, 227)
  assert.equal(Math.floor(y - z) - 8 + 15, 125)
})

test('SNES trackside props and starter project to the emulated starting grid', () => {
  assert.deepEqual(atlas.snes.map(c => c.markers.length), [4, 3, 5, 2, 4, 3, 2, 4, 5, 2, 3, 4, 3, 4, 4, 4])
  assert.deepEqual(atlas.snes.map(c => c.bales.length), [3, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 5, 4, 0, 0, 0])
  assert.ok(atlas.snes.slice(1).every(c => c.banners.length === 0))
  // $969A truncates the northward distance to sixteenths before
  // subtracting it from the origin. Compare the first 16×16 tile.
  function topLeft({ x, y, z }: { x: number, y: number, z: number }) {
    return [Math.floor(x) - 8, Math.floor(Math.ceil(y * 16) / 16 - z) - 8 + 15]
  }
  assert.deepEqual(atlas.snes[4].markers.map(topLeft), [[111, 118], [36, 34], [223, 34], [198, 148]])
  assert.deepEqual(atlas.snes[0].banners.map(topLeft), [[85, 128], [103, 95], [109, 84], [123, 53]])
  assert.deepEqual(atlas.snes[0].bales.map(topLeft), [[218, 151], [231, 149], [82, 93]])
  assert.deepEqual(atlas.snes[4].marker, [102, 172])
})
