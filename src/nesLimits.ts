import type { Point } from './boundaries.ts'

// Measured in world XY against the projected rail faces (row = y − z − 40).
// The bands already include truck clearance. Move only the affected portion
// of each ring, keeping the other side of a narrow lane independent. The
// raster scan finds the outside first, then islands by their topmost row.
type Adjustment = [x: number, y: number, radius: number, dx: number, dy?: number]
const adjustments: Record<string, Record<number, Adjustment[]>> = {
  sidewinder: {
    // Back rock, center divider and the stepped edge by the left pickup.
    0: [[105,74,21,0,5], [103,144,16,3], [23,163,12,-3], [12,143,11,-2], [9,199,31,-3]],
    1: [[199,100,20,-3], [201,184,18,-3], [77,97,16,1,3], [28,191,16,3]],
  },
  wipeout: {
    // Lower-left approach, both sides of the crossover and the island tips.
    0: [[22,206,16,-2], [95,161,12,-2], [169,173,13,2]],
    1: [[200,120,15,-3]],
    2: [[168,213,14,-3], [53,226,14,1,-2]],
  },
  'big-dukes': {
    // The three crests lifted the projected center above the back wall.
    // Ease the notch at the right pickup and the ends beside the jump.
    0: [
      [83,74,19,0,5], [131,74,19,0,5], [179,74,19,0,5],
      [121,146,12,2], [236,163,8,6], [70,196,13,-2], [49,186,18,0,3], [9,157,22,-1],
    ],
    1: [[203,100,21,-5], [77,155,15,-2,-3]],
    2: [[104,201,16,3], [195,198,15,-2]],
  },
  blaster: {
    // Open the diagonal jump corridor to the banks and the ends of the
    // painted dividers. The western hairpin barely cleared its pickup.
    0: [
      [9,154,27,-2], [131,149,28,12], [125,109,26,-4], [145,73,29,-6,3],
      [77,217,25,-7], [87,193,24,-5],
    ],
    1: [[153,102,30,12]],
    2: [[13,154,17,4], [105,150,22,-5]],
    3: [[106,196,30,12]],
  },
  cliffhanger: {
    // Follow the first dip in the zigzag, the upper divider and the left
    // drum base. Leave the other two drum islands at their original size.
    0: [[64,160,22,0,9], [231,131,12,2], [146,166,18,-3], [137,184,14,-1,-2]],
    1: [[32,129,14,2], [74,129,21,-4]],
    4: [[53,220,10,-2,-3], [47,213,10,4]],
  },
  'huevos-grande': {
    // Left perimeter and the two long dividers above and below the pond.
    0: [[9,198,24,-2]],
    1: [[209,126,21,-4], [219,205,16,-3], [97,200,13,0,2]],
  },
  'hurricane-gulch': {
    // Both outside chutes, especially the pickup along the right rail.
    0: [[246,129,34,2], [9,175,39,-2], [168,167,14,-2]],
    1: [[16,169,19,3,-3], [26,133,18,3]],
    2: [[240,136,12,-4], [203,212,12,-2,-1]],
  },
}

export function alignNesLimits(course: string, index: number, ring: Point[]) {
  const edits = adjustments[course]?.[index]
  if (!edits) return ring
  // Taper each shift to zero with a flat tangent at its radius. Measure
  // from the unmodified points so nearby edits don't drag one another.
  const weights = new Float64Array(ring.length)
  let path = ring.map((p, i) => {
    let { x, y } = p
    for (const [cx, cy, radius, dx, dy = 0] of edits) {
      const t = 1 - ((p.x - cx) ** 2 + (p.y - cy) ** 2) / (radius * radius)
      if (t <= 0) continue
      x += dx * t * t
      y += dy * t * t
      weights[i] = Math.max(weights[i], t)
    }
    return { x, y }
  })
  // Smooth the adjusted noses and their slide normals before making the
  // collision segments. Untouched portions retain their exact coordinates.
  for (let pass = 0; pass < 3; pass++) {
    path = path.map((p, i) => {
      if (!weights[i]) return p
      const a = path[(i + path.length - 1) % path.length], b = path[(i + 1) % path.length]
      const t = weights[i] / 4
      return { x: p.x + t * (a.x + b.x - 2 * p.x), y: p.y + t * (a.y + b.y - 2 * p.y) }
    })
  }
  return path
}
