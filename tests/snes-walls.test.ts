import assert from 'node:assert/strict'
import test from 'node:test'
import { boundaries, segments } from '../src/boundaries.ts'
import { getCircuit } from '../src/circuit.ts'
import { blasterSpans } from '../src/blaster.ts'
import { snesCourses } from '../src/courses.ts'
import atlas from '../src/generated/atlas.json' with { type: 'json' }
import { snesGround } from '../src/snesGround.ts'
import { snesBoundaries } from '../src/snesWalls.ts'

test('SNES rails match all four triangle bits in the projected playfield', () => {
  // Sample south, east, west and north in native flag order.
  const samples = [[.5, .1], [.9, .5], [.1, .5], [.5, .9]]
  for (const [id, data] of atlas.snes.entries()) {
    const { project } = snesGround(data)
    const { rails } = snesBoundaries(data.flags, project)
    const { isDrivable } = boundaries(rails)
    for (const [i, flags] of data.flags.entries()) {
      // These two padding cells contain isolated open triangles.
      if ((id === 2 && i === 37 * 44) || (id === 7 && i === 43 * 44)) continue
      for (const [k, [du, dv]] of samples.entries()) {
        const { x, y } = project(i % 44 + du, Math.floor(i / 44) + dv)
        if (x <= 0 || x >= 256) continue
        assert.equal(isDrivable(x, y), !(flags & (2 << (2 * k))), `course ${id}, cell ${i}, triangle ${k}`)
      }
    }
  }
})

test('SNES contact paths hold the truck inside the screen and slide along the exposed rail faces', () => {
  // Check the cartridge contours and the corrected rails used in races.
  for (const course of snesCourses) for (const id of ['', course.id]) {
    const data = atlas.snes[course.index]
    const { project } = snesGround(data)
    const { rails, contactPaths, collide, isDrivable } = snesBoundaries(data.flags, project, id)
    const raw = boundaries(rails)
    for (const { a, b, nx, ny } of contactPaths.flatMap(segments)) {
      assert.ok(a.x >= 4.499 && a.x <= 251.501)
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
      // The chord between samples of a rounded tip can shorten the
      // 4.5-pixel radius by up to .023 pixels.
      for (const p of [a, { x, y }]) assert.ok(Math.abs(raw.nearestWall(p.x, p.y).distance - 4.5) < .024)
      const sx = x + (nx - ny) / 64, sy = y + (ny + nx) / 64
      assert.ok(isDrivable(sx, sy))
      const hit = collide(sx, sy, x - nx / 64, y - ny / 64)
      assert.ok(hit && isDrivable(hit.x, hit.y))
      assert.ok(Math.hypot(hit.x - x, hit.y - y) < .007)
      assert.ok(hit.nx * nx + hit.ny * ny > .999)
      assert.ok(Number.isInteger(hit.x * 256) && Number.isInteger(hit.y * 256))
    }
  }
})

test('the three Cliffhanger posts and the narrow gap between Boulder Hill obstacles stay blocked', () => {
  const cliffhanger = atlas.snes[3], { project } = snesGround(cliffhanger)
  for (const id of ['', 'snes-cliffhanger']) {
    const walls = snesBoundaries(cliffhanger.flags, project, id)
    assert.equal(walls.contactPaths.length, 5)
    for (const [u, v] of [[14, 8], [33, 8], [32, 23]]) {
      const { x, y } = project(u, v)
      assert.ok(!walls.isDrivable(x, y))
    }
  }
  const boulder = atlas.snes[9]
  for (const id of ['', 'snes-boulder-hill']) {
    const { rails, isDrivable } = snesBoundaries(boulder.flags, snesGround(boulder).project, id)
    assert.ok(boundaries(rails).isDrivable(120, 176.875))
    assert.ok(!isDrivable(120, 176.875))
  }
})

test('every SNES pickup has room for the truck center to pass without grazing a wall', () => {
  for (const course of snesCourses) {
    const { pickupSites, isDrivable, nearestWall } = getCircuit(course)
    const sites = atlas.snes[course.index].pickups
    assert.equal(pickupSites.length, sites.length)
    for (const [i, { x, y }] of pickupSites.entries()) {
      const label = `${course.id} pickup ${i}`
      assert.ok(isDrivable(x, y) && nearestWall(x, y).distance >= 1.5, label)
      assert.ok(Math.hypot(x - sites[i].x, y - sites[i].y) <= 7, label)
    }
  }
})

test('the SNES grid keeps the original lanes and clears the stripe and Blaster arch', () => {
  for (const course of snesCourses) {
    const { startingGrid, stripe, isDrivable } = getCircuit(course)
    const { grid } = atlas.snes[course.index]
    assert.equal(startingGrid.length, 4)
    for (const [i, { x, y }] of startingGrid.entries()) {
      assert.ok(isDrivable(x, y))
      const dir = grid[i].heading === 0 ? 1 : -1
      const clearance = dir * (x - stripe.x - stripe.rake * (y - stripe.y))
      if (course.id === 'snes-blaster') {
        assert.equal(y, grid[i].y)
        assert.ok(clearance >= 11 && x + 7 < blasterSpans[0].left)
        if (i >= 2) assert.ok(x - startingGrid[i - 2].x >= 14)
      } else {
        assert.ok(Math.hypot(x - 12 * dir - grid[i].x, y - grid[i].y) <= 1.3)
        assert.ok(clearance >= 13)
      }
    }
  }
})
