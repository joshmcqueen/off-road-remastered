import * as THREE from 'three'
import { blasterMarkers } from './blaster.ts'
import type { Circuit } from './circuit.ts'
import { direction } from './physics.ts'
import { visualElevation } from './visualElevation.ts'
import { rails, sampleHeight } from './track.ts'
import type { State } from './types.ts'

// Three hairpin tips and a point on the left edge of the diagonal divider.
const inner = rails[1].filter((p, i, path) => p.edge !== path[(i + path.length - 1) % path.length].edge)
const divider = {
  x: THREE.MathUtils.lerp(inner[13].x, inner[14].x, .4),
  y: THREE.MathUtils.lerp(inner[13].y, inner[14].y, .4)
}
const mounts = [inner[17], inner[2], divider, inner[8]]

// NES backgrounds have no flag sprites. Match the same hairpins and
// divider tips as the SNES courses, in each NES background's pixel coordinates.
const nesMounts: Record<string, [number, number][]> = {
  sidewinder: [[76,35], [190,43], [115,74], [37,118], [190,125]],
  'huevos-grande': [[108,69], [208,117]],
  'big-dukes': [[133,76], [60,123], [116,125]],
  'hurricane-gulch': [[25,84], [158,99], [107,132]],
  wipeout: [[134,41], [84,75], [177,87], [125,107]],
  blaster: [[149,90], [125,138]],
  cliffhanger: [[44,27], [61,27]],
}

function anchors(circuit?: Circuit) {
  if (!circuit || circuit.classic) {
    return mounts.map(({ x, y }) => ({ x, y, z: sampleHeight(x, y) + 3.2 }))
  }
  // The SNES stores each 16px sprite's center. Anchor the foot of the
  // white pole to the projected surface, including non-drivable rail tops.
  const pixels = circuit.course.id === 'snes-blaster'
    ? blasterMarkers.map(({ x, row }) => [x, row])
    : circuit.markers?.map(({ x, y, z }) => [x - 1.5, y - z + 6.5]) ?? nesMounts[circuit.course.id] ?? []
  return pixels.map(([x, row]) => {
    const z = visualElevation(circuit, x, row)
    return { x, y: row + circuit.imageTop + z, z }
  })
}

const height = 14
const material = new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide})

// One mesh per marker. The cloth's hoist follows the same curve as the pole.
function pennant(parent: THREE.Group, x: number, y: number, z: number) {
  const pole = new THREE.CylinderGeometry(.25, .35, height, 6, 7).translate(0, height / 2, 0)
  const rod = pole.getAttribute('position')
  const vertices = Array.from(rod.array), indices = Array.from(pole.index!.array)
  const colors: number[] = []
  const ivory = new THREE.Color(0xfffae6)
  for (let i = 0; i < rod.count; i++) colors.push(ivory.r, ivory.g, ivory.b)
  const sky = new THREE.Color(0x32b5ff), blue = new THREE.Color(0x004be5)
  for (let i = 0; i < 8; i++) {
    const u = i / 8
    const j = rod.count + 2 * i
    vertices.push(6 * u, 13.6 - 4 * u, 0, 6 * u, 8.2 + 1.4 * u, 0)
    colors.push(sky.r, sky.g, sky.b, blue.r, blue.g, blue.b)
    indices.push(j, j + 1, j + 2)
    if (i < 7) indices.push(j + 2, j + 1, j + 3)
  }
  vertices.push(6, 9.6, 0)
  colors.push(blue.r, blue.g, blue.b)
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.Float32BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage)
  geometry.setIndex(indices)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const flag = new THREE.Mesh(geometry, material)
  flag.castShadow = true
  flag.position.set(x, z, y)
  parent.add(flag)

  let bend = 0, swing = 0, phase = 0, nearby = 0
  function pose() {
    const wind = Math.hypot(bend, swing)
    for (let i = 0; i < positions.count; i++) {
      const j = i * 3, h = vertices[j + 1], t = h / height
      const u = i < rod.count ? 0 : vertices[j] / 6
      const ripple = u * Math.sin(8 * u - phase)
      // The tip gives more than the foot. Lower it a little as the pole arcs.
      positions.setXYZ(i,
        vertices[j] + bend * t * t - u * swing * .28,
        h - .64 * bend * bend * t ** 3 / height + u * swing * .22,
        vertices[j + 2] + u * .52 * Math.sin(7 * u) + ripple * wind * .26)
    }
    positions.needsUpdate = true
    geometry.computeVertexNormals()
  }
  pose()

  return (trucks: readonly State[], dt: number, reset: boolean) => {
    if (reset) {
      bend = swing = phase = nearby = 0
      pose()
      return
    }
    if (!dt) return
    // Latch each driver separately until clear, even if they stop beside us.
    for (let i = 0; i < trucks.length; i++) {
      const s = trucks[i], bit = 1 << i
      const dx = x - s.x, dy = y - s.y
      const distanceSquared = dx * dx + dy * dy
      if (distanceSquared > 17 ** 2) nearby &= ~bit
      if (distanceSquared > 14 ** 2 || (nearby & bit) || s.speed < 16) continue
      nearby |= bit
      const v = direction(s.travel)
      const side = Math.abs(v.x) < .3 ? Math.sign(dx) || 1 : Math.sign(v.x)
      const gap = Math.abs(v.x * dy - v.y * dx)
      const strength = Math.min(6, .08 * s.speed + (s.boost ? 2 : 0))
      swing += side * strength * THREE.MathUtils.clamp((16 - gap) / 9, .25, 1)
      swing = THREE.MathUtils.clamp(swing, -6, 6)
    }
    if (!bend && !swing) return
    // Damped oscillation in seconds. Advance the fabric ripple independently.
    const cos = Math.cos(10 * dt), sin = Math.sin(10 * dt), fade = Math.exp(-2.35 * dt)
    const next = fade * (bend * cos + swing * sin)
    swing = fade * (swing * cos - bend * sin)
    bend = next
    phase += dt * 24
    if (Math.hypot(bend, swing) < .05) bend = swing = phase = 0
    pose()
  }
}

export function createPennants(parent: THREE.Group, circuit?: Circuit) {
  const flags = anchors(circuit).map(({ x, y, z }) => pennant(parent, x, y, z))
  let lastTick = 0
  return (trucks: readonly State[], dt: number) => {
    const tick = trucks[0].tick
    for (const update of flags) update(trucks, dt, tick < lastTick)
    lastTick = tick
  }
}
