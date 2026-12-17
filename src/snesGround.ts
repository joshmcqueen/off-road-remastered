export interface SnesGroundData {
  heights: number[]
  centers: number[]
  flags: number[]
  projection: number[]
}

// SNES u and v increase right and up. The remaster uses x right and y
// down, with the road projected into the 256 × 192 image at y − height.
const shear = 34 / 16
export function snesXY(data: SnesGroundData, u: number, v: number) {
  const [sx, sy, ox, oy] = data.projection
  return { x: ox + sx * u + shear * v, y: oy - sy * v }
}

export function snesUV(data: SnesGroundData, x: number, y: number) {
  const [sx, sy, ox, oy] = data.projection
  const v = (oy - y) / sy
  return { u: (x - ox - shear * v) / sx, v }
}

// The SNES samples each tire directly. Adapt the mean gradient across
// one tile to the NES launch table: 0/+y, 1/−x, 2/−y, 3/+x, +4 for
// sustained banks, 8 for flat. Thresholds are remaster tuning in px/px.
function slopes({ heights: z, projection: [sx, sy] }: SnesGroundData) {
  const terrain = new Uint8Array(44 * 44).fill(8)
  for (let v = 0; v < 43; v++) for (let u = 0; u < 43; u++) {
    const i = u + v * 44
    const dx = (z[i + 1] - z[i] + z[i + 45] - z[i + 44]) / (4 * sx)
    const dy = ((z[i] - z[i + 44] + z[i + 1] - z[i + 45]) / 4 + shear * dx) / sy
    const grade = Math.max(Math.abs(dx), Math.abs(dy))
    if (grade < .16) continue
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : (dy > 0 ? 0 : 2)
    terrain[i] = grade >= .4 ? dir + 4 : dir
  }
  return terrain
}

export function snesGround(data: SnesGroundData) {
  const terrain = slopes(data)
  function project(u: number, v: number) { return snesXY(data, u, v) }

  // $00:974F selects a two-bit pair using the two diagonals of the
  // tile. The high bit blocks the wheels and the low bit denotes water.
  function isWater(x: number, y: number) {
    const { u, v } = snesUV(data, x, y)
    if (u < 0 || v < 0 || u >= 44 || v >= 44) return false
    const col = Math.floor(u), row = Math.floor(v)
    const du = u - col, dv = v - row
    const triangle = (dv >= du ? 2 : 0) + (du + dv >= 1 ? 1 : 0)
    return ((data.flags[col + 44 * row] >> (2 * triangle)) & 3) === 1
  }

  // $00:9807 divides each square into four triangles sharing a center
  // sample. Fold around both midlines and interpolate along the nearer edge.
  function heightAt(u: number, v: number) {
    const a = Math.min(43, Math.max(0, u)), b = Math.min(43, Math.max(0, v))
    const col = Math.min(42, Math.floor(a)), row = Math.min(42, Math.floor(b))
    const i = col + row * 44
    const right = a - col > .5, top = b - row > .5
    const du = right ? col + 1 - a : a - col
    const dv = top ? row + 1 - b : b - row
    const corner = i + (right ? 1 : 0) + (top ? 44 : 0)
    const next = corner + (du > dv ? (right ? -1 : 1) : (top ? -44 : 44))
    const value = data.heights[corner]
    return (value + (data.heights[next] - value) * Math.abs(du - dv) +
      (data.centers[i] - value) * 2 * Math.min(du, dv)) / 2
  }

  function elevation(x: number, y: number) {
    const { u, v } = snesUV(data, x, y)
    return heightAt(u, v)
  }

  function sample(x: number, y: number) {
    const { u, v } = snesUV(data, x, y)
    const i = Math.floor(u) + 44 * Math.floor(v)
    const onMap = u >= 0 && u < 43 && v >= 0 && v < 43
    return { height: heightAt(u, v), terrain: onMap ? terrain[i] : 8 }
  }
  return { project, sample, elevation, isWater }
}
