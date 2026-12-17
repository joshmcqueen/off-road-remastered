import type { Course } from './courses.ts'
import atlas from './generated/atlas.json' with { type: 'json' }
import { makeLine } from './lines.ts'
import { nesGround } from './nesGround.ts'
import { nesRoutes } from './nesRoutes.ts'
import { snesGround } from './snesGround.ts'
import { snesBoundaries } from './snesWalls.ts'
import * as fandango from './track.ts'
import type { World } from './types.ts'

interface Point { x: number, y: number }
interface Zone extends Point { halfWidth: number, halfHeight: number, optional: boolean }
interface Prop extends Point { z: number }

// All consumers use the same course-space coordinates. The background's
// pixel row is y - elevation(x, y) - imageTop on either console.
export interface Circuit {
  course: Course
  classic: boolean
  world: World
  imageTop: number
  startingGrid: Point[]
  stripe: Point & { rake: number }
  pickupSites: (Point & { left: number, top: number })[]
  line: Point[]
  alternate: Point[]
  zones?: readonly Zone[]
  alternateZones?: readonly Zone[]
  marker?: number[]
  markers?: Prop[]
  banners?: Prop[]
  bales?: Prop[]
  contactPaths: Point[][]
  isDrivable(x: number, y: number): boolean
  nearestWall(x: number, y: number): { wall: number, distance: number }
  elevation(x: number, y: number): number
  isWater?(x: number, y: number): boolean
}

function fromNES(course: Course): Circuit {
  const data = atlas.nes[course.index]
  const base = { course, imageTop: 40, alternate: [], marker: data.marker }
  if (course.index === 5) {
    const { world, startingGrid, stripe, pickupSites, route, contactPaths, isDrivable, nearestWall, elevation } = fandango
    return {
      ...base, classic: true, world, startingGrid, stripe, pickupSites, contactPaths,
      isDrivable, nearestWall, elevation,
      line: makeLine([stripe, ...route.slice(1), route[0]], isDrivable),
    }
  }
  const { sample, collide, ...ground } = nesGround(data, course.id)
  const { startingGrid, heading, stripe, route, pickupSites } = nesRoutes(data, ground, course.index)
  return {
    ...base, classic: false, startingGrid, stripe, pickupSites, ...ground,
    world: { spawn: { ...startingGrid[0], heading }, sample, collide },
    line: makeLine(route, ground.isDrivable),
  }
}

function fromSNES(course: Course): Circuit {
  const data = atlas.snes[course.index]
  const { project, sample, elevation, isWater } = snesGround(data)
  const { collide, contactPaths, isDrivable, nearestWall } = snesBoundaries(data.flags, project, course.id)
  const { grid, stripe, marker, markers, banners, bales, route, alternate } = data
  // The outer row at Cuttoff Pass and a few pickup sprites overlap the
  // clearance around the rails. Nudge those centers onto the road.
  function onRoad({x, y}: Point) {
    const hit = collide(grid[0].x, grid[0].y, x, y)
    return hit ? { x: hit.x, y: hit.y } : { x, y }
  }
  // A pickup centered exactly on the contact line rewards aiming into
  // the wall. Give the driver a little room to pass through its center.
  const pickupSites = data.pickups.map(onRoad).map(({ x, y }) => {
    const { distance, nx, ny } = nearestWall(x, y)
    const shift = Math.max(0, 2 - distance)
    x += nx * shift
    y += ny * shift
    return { x, y, left: x - 4, top: y - elevation(x, y) - 4 }
  })
  // The original sprites sit just three pixels behind the finish. Put the
  // longer remastered trucks one body length farther back so the marshal,
  // front row, and checkers are all visible before the start.
  const setback = grid[0].heading === 0 ? 12 : -12
  const startingGrid = grid.map(({ x, y }, i) => {
    // Blaster's first arch sits right behind the grid. Keep the back row
    // on the flat straight and the front bumpers clear of the checkers.
    const offset = course.id === 'snes-blaster' ? (i < 2 ? 8 : 3) : setback
    return onRoad({ x: x + offset, y })
  })
  return {
    course, classic: false, imageTop: 0, startingGrid, stripe, marker, markers, banners, bales,
    world: { spawn: { ...startingGrid[0], heading: grid[0].heading }, sample, collide },
    contactPaths, isDrivable, nearestWall, elevation, isWater,
    pickupSites,
    zones: route, alternateZones: alternate, line: makeLine(route, isDrivable),
    alternate: alternate.length ? makeLine(alternate, isDrivable) : [],
  }
}

// Build contours and racing lines only when first selecting a course. A
// paused race can keep its own field while the player browses other tracks.
const circuits = new Map<string, Circuit>()
export function getCircuit(course: Course): Circuit {
  let circuit = circuits.get(course.id)
  if (!circuit) {
    circuit = course.platform === 'nes' ? fromNES(course) : fromSNES(course)
    circuits.set(course.id, circuit)
  }
  return circuit
}
