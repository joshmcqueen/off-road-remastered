import * as THREE from 'three'
import { elevation as fandangoElevation } from './track.ts'
import { axle, terrainRelief, tread } from './suspension.ts'
import type { Circuit } from './circuit.ts'
import type { State } from './types.ts'

// Soft clay and a small, hard-edged chip with a lit upper face. Both share
// one atlas and one draw call per truck, including the bursts on touchdown.
function particleMap() {
  const size = 32
  const pixels = new Uint8Array(size * size * 2 * 4)
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < 2 * size; x++, i += 4) {
      const u = (x % size + .5) / size * 2 - 1, v = (y + .5) / size * 2 - 1
      const chip = x >= size
      const radius = chip ? Math.abs(u + .24 * v) + Math.abs(v * .82) : Math.hypot(u, v)
      pixels[i] = pixels[i + 1] = pixels[i + 2] = chip && v < .08 ? 40 : 255
      pixels[i + 3] = chip ? (radius < .8 ? 255 : 0) : 255 * Math.max(0, 1 - radius ** 2) ** 2
    }
  }
  const map = new THREE.DataTexture(pixels, size * 2, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}
const material = new THREE.MeshBasicMaterial({
  map: particleMap(), vertexColors: true, transparent: true, depthWrite: false
})

export function dustCloud(scene: THREE.Group, circuit?: Pick<Circuit, 'classic' | 'elevation' | 'isWater'>) {
  const elevation = circuit?.elevation ?? fandangoElevation
  const classic = circuit?.classic ?? true
  const pool = Array.from({length: 56}, () => ({
    x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, life: 0, size: 0, brightness: 0, chip: false, water: false,
  }))
  let next = 0
  const credit = [0, 0]
  const geo = new THREE.BufferGeometry()
  const attribute = (width: number) =>
    new THREE.BufferAttribute(new Float32Array(pool.length * 4 * width), width).setUsage(THREE.DynamicDrawUsage)
  const vertices = attribute(3), colors = attribute(4), uv = attribute(2)
  const indices: number[] = []
  for (let n = 0; n < pool.length * 4; n += 4) indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  geo.setIndex(indices)
  geo.setAttribute('position', vertices)
  geo.setAttribute('color', colors)
  geo.setAttribute('uv', uv)
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  scene.add(mesh)

  return (s: State, dt: number, yaw: number, impact: number, reset: boolean) => {
    if (reset) {
      for (const puff of pool) puff.life = 0
      next = credit[0] = credit[1] = 0
    }
    const c = Math.cos(yaw), h = Math.sin(yaw)
    // A left turn (positive slip) loads the right rear wheel on local -Z.
    const slip = s.drifting ? ((s.facing - s.travel + 288) % 192 - 96) / 16 : 0
    for (let i = 0; i < 2 && !s.airborne; i++) {
      const side = i * 2 - 1
      const x = s.x + c * axle + h * tread * side
      const y = s.y - h * axle + c * tread * side
      const slide = THREE.MathUtils.clamp(-slip * side, 0, 1)
      const speed = THREE.MathUtils.clamp((s.speed - 16) / 39, 0, 1.6)
      const water = circuit?.isWater?.(x, y) ?? false
      // Curvature under the contact patch, so ridges throw dirt but a
      // steady grade doesn't. Fandango has additional painted bumps.
      const rough = classic ? Math.abs(terrainRelief(x, y)) : Math.min(1, Math.abs(elevation(x, y) -
        .5 * (elevation(x + 2 * c, y - 2 * h) + elevation(x - 2 * c, y + 2 * h))))
      credit[i] += dt * speed * ((water ? 40 : 4 + 33 * rough) + 29 * slide)
      // Throw dirt sideways at both axles on landing. A short hop barely
      // disturbs the track, even with several hops in quick succession.
      credit[i] += impact * 6
      while (credit[i] >= 1) {
        credit[i]--
        const p = pool[next]
        next = (next + 1) % pool.length
        const energy = Math.max(impact, rough, slide * .8)
        p.water = water
        p.chip = Math.random() < (water ? .66 : energy * .17)
        const offset = impact ? -Math.random() * 2 * axle : 1
        p.x = x + c * offset
        p.y = y - h * offset
        // Keep the burst on this lane if the tire overlaps a raised divider.
        const surface = elevation(p.x, p.y)
        const ground = classic ? surface : elevation(s.x, s.y)
        p.z = (Math.abs(surface - ground) > 6 ? ground : surface) + .55
        const kick = (p.chip ? 17 : 5) + Math.random() * 6
        const spread = side * ((water ? 12 : 3) + 14 * impact + 12 * slide + Math.random() * 5)
        p.dx = c * kick + h * spread
        p.dy = -h * kick + c * spread
        p.dz = p.chip ? 16 + Math.random() * 10 : 4
        p.life = 1
        p.size = p.chip ? .42 + Math.random() * .33 : 1.3 + energy * 1.15 + Math.random() * .9
        p.brightness = .62 + Math.random() * .35
      }
    }

    let count = 0
    for (const p of pool) {
      if (p.life <= 0) continue
      p.life -= dt * (p.chip ? 3 : 2.25)
      if (p.life <= 0) continue
      p.x += p.dx * dt
      p.y += p.dy * dt
      if (p.chip) p.dz -= 110 * dt
      p.z += p.dz * dt
      const r = p.size * (p.chip ? 1 : 2.1 - 1.35 * p.life)
      const b = p.brightness
      const alpha = p.chip ? Math.min(1, p.life * 4) : p.life * .58
      for (let i = 0; i < 4; ++i) {
        const u = i === 1 || i === 2 ? 1 : 0, v = i < 2 ? 0 : 1
        const lift = (v - .5) * r
        uv.setXY(count, (u + Number(p.chip)) / 2, v)
        vertices.setXYZ(count, p.x + (u * 2 - 1) * r, p.z + lift, p.y - lift)
        if (p.water) colors.setXYZW(count++, b * .46, b * .82, b, alpha)
        else colors.setXYZW(count++, b, b * .48, b * .22, alpha)
      }
    }
    geo.setDrawRange(0, count / 4 * 6)
    vertices.needsUpdate = colors.needsUpdate = uv.needsUpdate = true
  }
}
