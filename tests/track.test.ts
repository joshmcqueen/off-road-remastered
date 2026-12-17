import assert from 'node:assert/strict'
import test from 'node:test'
import { track } from '../src/data.ts'
import { contactPaths, isDrivable, limits, loops, nearestWall, rails, route, sampleHeight, walls, world } from '../src/track.ts'

test('Fandango grid, packed slope nibbles, and byte-carry interpolation', () => {
  assert.equal(track.heights.length, 19 * 32)
  assert.equal(track.terrain.length, 18 * 16)
  assert.deepEqual(world.spawn, { x: 140, y: 220, heading: 0 })
  assert.deepEqual(world.sample(140, 220), { height: 42, terrain: 8 })
  assert.equal(sampleHeight(140, 220), 42)
  assert.deepEqual(world.sample(112, 145), { height: 45, terrain: 7 })
  assert.deepEqual(world.sample(122, 145), { height: 44, terrain: 5 })
  assert.deepEqual(world.sample(100.99, 103.99), { height: 59, terrain: 3 })
  assert.deepEqual(world.sample(215, 201), { height: 26, terrain: 8 })
})

test('all twelve directional zones are reachable from the grid', () => {
  assert.equal(route.length, 12)
  route.forEach(({ x, y, heading }, i) => {
    const [base, width, start, end, angle] = track.gates.slice(i * 5, i * 5 + 5)
    assert.ok(isDrivable(x, y))
    assert.ok(((x + (y >> 1) - base) & 255) < width)
    assert.ok(y >= start && y < end)
    assert.equal(heading, angle)
  })
})

test('contact mask preserves wrapped diagonals, stepped edges and both narrow passages', () => {
  const spans = (y: number) => {
    const limits: number[] = []
    for (let x = 0; x <= 256; x++) {
      if (isDrivable(x, y) !== isDrivable(x - 1, y)) limits.push(x)
    }
    return limits
  }
  assert.deepEqual(spans(103), [36, 249])
  assert.deepEqual(spans(104), [35, 248])
  assert.deepEqual(spans(105), [35, 248])
  assert.deepEqual(spans(163), [109, 119, 150, 161])
  assert.deepEqual(spans(211), [18, 39, 221, 229])
  assert.deepEqual(spans(235), [14, 223])
  assert.deepEqual(spans(236), [])
})

test('every boundary cell resolves contacts inside the course on the fixed-point grid', () => {
  let reachable = 0
  const contacted = new Set<number>()
  for (let x = 0; x < 256; x++) {
    for (let y = 0; y < 256; y++) {
      if (!isDrivable(x, y)) continue
      reachable++
      for (const [dx, dy] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) {
        const hit = world.collide(x, y, x + dx, y + dy)
        if (isDrivable(x + dx, y + dy)) {
          assert.equal(hit, null)
        } else {
          assert.ok(hit)
          assert.ok(isDrivable(hit.x, hit.y))
          assert.ok(Number.isInteger(hit.x * 256) && Number.isInteger(hit.y * 256))
          assert.ok(Math.abs(Math.hypot(hit.nx, hit.ny) - 1) < 1e-8)
          contacted.add(hit.wall)
        }
      }
    }
  }
  assert.equal(reachable, 16560 + 137) // Original mask plus the six rounded turns.
  assert.equal(contacted.size, walls.length)
})

test('the four hairpins and both switchbacks let a truck slide along the cyan limit', () => {
  for (const [k, path] of contactPaths.entries()) {
    const tips = k === 0 ? [4, 12] : [2, 8, 11, 17]
    for (const tip of tips) {
      const nose = limits[k][tip]
      assert.ok(isDrivable(nose.x, nose.y))
      assert.ok(path.filter(p => p.edge === tip).length > 2)
    }
    for (const [i, p] of path.entries()) {
      const rail = rails[k][i]
      const nx = (p.x - rail.x) / 6, ny = (p.y - rail.y) / 6
      // On an arc the offset is radial. Unrounded miters are farther apart.
      if (Math.abs(Math.hypot(nx, ny) - 1) > 1e-7) continue
      assert.ok(nearestWall(p.x, p.y).distance < 1e-6)
      assert.ok(isDrivable(p.x + nx * .01, p.y + ny * .01))
      assert.ok(!isDrivable(p.x - nx * .01, p.y - ny * .01))
      const hit = world.collide(p.x + nx * .125, p.y + ny * .125,
        p.x - nx * .2 - ny * .4, p.y - ny * .2 + nx * .4)
      assert.ok(hit && isDrivable(hit.x, hit.y))
      assert.ok(hit.nx * nx + hit.ny * ny > .99)
      assert.ok((hit.y - p.y) * nx - (hit.x - p.x) * ny > .35)
    }
  }
})

test('visible retaining walls run parallel to the two contact rings', () => {
  assert.equal(loops.length, 2)
  loops.forEach((ring, i) => ring.forEach((point, j) => {
    const start = limits[i][j], end = limits[i][(j + 1) % ring.length]
    const dx = end.x - start.x, dy = end.y - start.y
    const distance = Math.abs((point.x - start.x) * dy - (point.y - start.y) * dx) / Math.hypot(dx, dy)
    assert.ok(Math.abs(distance - 6) < 1e-6)
  }))
})
