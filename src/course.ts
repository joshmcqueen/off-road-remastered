import * as THREE from 'three'
import { rails, sampleHeight } from './track.ts'
import { dirtMap, type Point, textureUV } from './dirt.ts'
import { dressInfield } from './infield.ts'

// The NES stores three plateaus in one height table. At the very edge of
// each deck the adjacent cell is the *other* side of a retaining wall.
export function elevation(x: number, y: number) {
  let v = y
  if (x > 70 && x < 220 && v > 122 && v <= 131) v = 122
  if (v > 154 && v < 162 && (x < 97 || x > 174)) v = v < 160 ? 154 : 162
  return sampleHeight(x, v)
}

// Split the polygon into narrow horizontal strips at every corner and every
// height-field sample. Trapezoids on either side of an island never connect.
function surface() {
  const rows = new Set<number>()
  const edges: { min: number, max: number, at(y: number): number }[] = []
  for (const loop of rails) loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length]
    rows.add(p.y)
    if (p.y !== q.y) edges.push({
      min: Math.min(p.y, q.y), max: Math.max(p.y, q.y),
      at: (y: number) => p.x + (q.x - p.x) * (y - p.y) / (q.y - p.y),
    })
  })
  for (let i = 80; i <= 260; i++) rows.add(i)
  const ys = [...rows].sort((a, b) => a - b)
  const positions: number[] = [], uv: number[] = [], indices: number[] = []
  const ids = new Map<number, number>()
  function vertex(x: number, y: number) {
    const key = Math.round(x * 1e4) + Math.round(y * 1e4) * 1e7
    const existing = ids.get(key)
    if (existing !== undefined) return existing
    const i = positions.length / 3
    ids.set(key, i)
    positions.push(x, elevation(x, y), y)
    uv.push(...textureUV(x, y))
    return i
  }
  for (let i = 1; i < ys.length; i++) {
    const a = ys[i - 1], b = ys[i], mid = (a + b) / 2
    if (b - a < 1e-6) continue
    const crosses = edges.filter(e => e.min < mid && e.max > mid).sort((u, v) => u.at(mid) - v.at(mid))
    for (let j = 0; j < crosses.length; j += 2) {
      const left = crosses[j], right = crosses[j + 1]
      const x0 = Math.floor(Math.min(left.at(a), left.at(b)))
      const x1 = Math.ceil(Math.max(right.at(a), right.at(b)))
      let p = vertex(left.at(a), a), q = vertex(left.at(b), b)
      for (let x = x0 + 1; x <= x1; x++) {
        const r = vertex(THREE.MathUtils.clamp(x, left.at(a), right.at(a)), a)
        const s = vertex(THREE.MathUtils.clamp(x, left.at(b), right.at(b)), b)
        if (p !== r) indices.push(p, q, r)
        if (q !== s) indices.push(r, q, s)
        p = r
        q = s
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const road = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: dirtMap(rails) }))
  road.receiveShadow = true
  return road
}

// A continuous ribbon with a bevel catching the key light, rubber bumper,
// alternating painted faces and a dark steel retaining structure below grade.
function barriers() {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const P = (x: number, y: number) => new THREE.Vector2(x, y)
  type V = [number, number, number]
  const c = new THREE.Color()
  function quad(a: V, b: V, d: V, e: V, hex: number, top = hex) {
    const start = positions.length / 3
    positions.push(...a, ...b, ...d, ...e)
    c.setHex(hex)
    colors.push(c.r, c.g, c.b, c.r, c.g, c.b)
    c.setHex(top)
    colors.push(c.r, c.g, c.b, c.r, c.g, c.b)
    indices.push(start, start + 1, start + 2, start + 2, start + 3, start)
  }
  function normal(a: Point, b: Point) { return P(a.y - b.y, b.x - a.x).normalize() }
  for (const loop of rails) {
    const offsets = loop.map((p, i) => {
      const prev = (i - 1 + loop.length) % loop.length
      const n1 = normal(loop[prev], p)
      const n2 = normal(p, loop[(i + 1) % loop.length])
      return n1.clone().add(n2).multiplyScalar(1 / Math.max(.42, 1 + n1.dot(n2)))
    })
    let stripe = 0
    loop.forEach((a, i) => {
      const j = (i + 1) % loop.length
      const b = loop[j]
      const length = Math.hypot(a.x - b.x, a.y - b.y)
      const stripes = Math.max(1, Math.round(length / 11.5))
      function section(t: number) {
        const n = offsets[i].clone().lerp(offsets[j], t)
        const x = THREE.MathUtils.lerp(a.x, b.x, t)
        const y = THREE.MathUtils.lerp(a.y, b.y, t)
        const z = elevation(x, y)
        return (width: number, height: number): V => [x + n.x * width, z + height, y + n.y * width]
      }
      const spans = Math.ceil(length / stripes)
      const steps = spans * stripes
      let l = section(0)
      for (let k = 1; k <= steps; k++) {
        const r = section(k / steps)
        const red = stripe % 2 === 0
        const paint = red ? 0xe62322 : 0xfff3db
        for (const side of [1, -1]) {
          function band(w0: number, h0: number, w1: number, h1: number, hex: number, top = hex) {
            quad(l(side * w0, h0), r(side * w0, h0), r(side * w1, h1), l(side * w1, h1), hex, top)
          }
          const bridge = a.y === 128 && b.y === 128 && side === 1
          if (bridge) {
            // A shadow under the ledge and a clay-stained foot give depth
            // to the exposed panels between the upper and lower lanes.
            const panel = red ? 0xc62926 : 0xf0ddc7
            band(.85, -43, .85, -24, 0x42201c, red ? 0x882219 : 0xaf8164)
            band(.85, -24, .85, -7, red ? 0x882219 : 0xaf8164, panel)
            band(.85, -7, .85, -2, panel, red ? 0x681416 : 0x806048)
          } else band(.85, -43, .85, -2, 0x3c3940)
          band(1.02, -2.1, 1.02, -.9, 0x232532)
          band(1.05, -.9, 1.05, 3, red ? 0x992616 : 0xb37850, paint)
          band(1.05, 3, .74, 3.42, red ? 0xff5340 : 0xfff9e8)
          band(1.32, -.22, 1.32, .58, 0x32242a)
          band(1.32, .58, 1.03, .72, 0x8c5034)
          if (k % spans === 1 && spans > 5) {
            const mid = section((k - .35) / steps)
            const end = section((k - .68) / steps)
            const w = side * 1.085
            quad(mid(w, 1.8), end(w, 1.8), end(w, 2.2), mid(w, 2.2), red ? 0x792629 : 0x867065)
            if (bridge) quad(mid(.91, -23), end(.91, -23), end(.91, -2), mid(.91, -2), 0x663c33)
          }
        }
        quad(l(-.74, 3.42), r(-.74, 3.42), r(.74, 3.42), l(.74, 3.42), paint)
        if (k % spans === 0 && (k < steps || a.edge !== b.edge)) stripe++
        l = r
      }
    })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const walls = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  walls.castShadow = walls.receiveShadow = true
  return walls
}

export function createCourse(parent: THREE.Group) {
  parent.add(surface(), barriers())
  dressInfield(parent)
}
