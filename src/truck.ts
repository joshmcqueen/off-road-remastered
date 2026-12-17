import * as THREE from 'three'
import { assembly } from './assembly.ts'
import { direction } from './physics.ts'
import { elevation as fandangoElevation } from './track.ts'
import { dustCloud } from './dust.ts'
import { axle, createSuspension, terrainRelief, tread, visibleLift } from './suspension.ts'
import type { Circuit } from './circuit.ts'
import type { State } from './types.ts'

const { PI, sin, cos } = Math
const { clamp, lerp } = THREE.MathUtils
const sun = 0xffbc24, white = 0xfffbef, tire = 0x171522, black = 0x100f1e
const alloy = 0xacaeba, glass = 0x14253d
const radius = 1.67

// Angled, hand-lettered roof decals stay legible at miniature scale.
const liveries = [
  {
    base: 0xff138d, shade: 0xb50951, highlight: 0xff60b1, stripe: sun,
    decal: 'M33 33 60 16H88L74 91H95L91 112H22L26 91H47L56 44 29 55Z',
  },
  {
    base: 0xffe00e, shade: 0xc57e04, highlight: 0xfffc77, stripe: 0xe54017,
    decal: 'M31 16H96L108 29 103 57 92 67 48 81 46 90H98L94 112H14L21 73 32 63 76 49 78 38H27Z',
  },
  {
    base: 0x9637ff, shade: 0x5126ad, highlight: 0xd381ff, stripe: 0x37e5ff,
    decal: 'M30 16H97L108 28 103 54 89 64 99 74 94 101 81 112H14L18 90H69L72 75H36L40 53H76L79 38H26Z',
  },
  {
    base: 0xc6d1de, shade: 0x6e7890, highlight: 0xf6fdff, stripe: 0x2064a6,
    decal: 'M27 16H55L45 68H67L77 16H105L95 68H107L103 90H91L87 112H59L63 90H13Z',
  },
]

// Local -X is the nose.
function bodyGeometry({base, shade, highlight, stripe}: typeof liveries[number]) {
  const { box, bar, geometry } = assembly()
  box(black, 0, 1.59, 0, 11.85, 1.54, 4.65)
  box(shade, -0.2, 2.04, 0, 11.72, 0.85, 5.0)
  box(base, -1.77, 2.66, 0, 8.53, 0.83, 5.23)
  box(base, -6.04, 2.09, 0, 0.69, 1.74, 5.59)
  box(black, -6.41, 2.15, 0, 0.12, 0.94, 4.95)
  box(black, -6.4, 1.25, 0, 0.54, 0.68, 5.94)
  box(alloy, -6.68, 1.46, 0, 0.15, 0.17, 5.77)
  box(alloy, -6.5, 2.13, 0, 0.12, 0.16, 1.85)

  // Racing stripes, dark hood scoop and wide angled glass on the cab.
  box(white, -4.36, 3.09, 0, 3.92, 0.09, 1.18)
  box(stripe, -4.36, 3.09, -0.88, 3.92, 0.09, 0.34)
  box(shade, -3.68, 3.22, 0, 1.22, 0.23, 1.97, -0.11)
  box(black, -4.28, 3.23, 0, 0.13, 0.2, 1.66)
  box(glass, 0.17, 3.89, 0, 3.73, 1.89, 4.64)
  box(0x203758, -1.96, 3.9, 0, 0.71, 2.2, 4.6, -0.52)
  box(0x7094b4, -2.05, 4.49, 0, 0.11, 0.22, 4.49, -0.52)
  box(base, 0.27, 4.91, 0, 4.17, 0.41, 4.96)
  box(highlight, -1.78, 5.02, 0, 0.2, 0.21, 4.87)
  box(black, 4.27, 2.36, 0, 3.51, 0.59, 5.32)
  box(shade, 6.04, 2.11, 0, 0.54, 1.86, 5.62)
  box(base, 6.04, 2.92, 0, 0.62, 0.48, 5.65)
  box(black, 6.29, 1.17, 0, 0.53, 0.46, 5.86)
  box(alloy, 6.48, 1.28, 0, 0.19, 0.23, 5.77)
  box(sun, 6.33, 2.25, 0, 0.12, 0.58, 1.37)
  // Bed-mounted spare and external cage.
  bar(tire, 1.5, [4.24, 2.57, 0], [4.24, 3.43, 0])
  bar(alloy, 0.79, [4.24, 3.43, 0], [4.24, 3.48, 0])
  bar(black, 0.54, [4.24, 3.48, 0], [4.24, 3.52, 0])
  bar(black, 0.19, [2.58, 4.7, -2.58], [2.58, 4.7, 2.58])
  for (const side of [-1, 1]) {
    box(white, -6.49, 2.27, 1.75 * side, 0.2, 0.57, 1.15)
    box(sun, -6.48, 2.26, 2.52 * side, 0.15, 0.54, 0.37)
    box(0xff2823, 6.34, 2.23, side * 2.23, 0.12, 0.71, 0.77)
    bar(black, 0.36, [5.56, 1.01, 1.52 * side], [6.72, 1.01, 1.52 * side])
    bar(alloy, 0.39, [6.39, 1.01, 1.52 * side], [6.68, 1.01, 1.52 * side])
    box(base, 0, 2.18, side * 2.71, 4.74, 1.82, 0.64)
    box(white, 0, 2.22, side * 3.05, 4.69, 0.39, 0.11, 0.19)
    box(stripe, 0, 1.87, side * 3.05, 4.69, 0.26, 0.11, 0.19)
    box(black, 0, 1.12, side * 2.86, 4.84, 0.38, 0.42)
    for (const end of [-1, 1]) {
      box(base, end * 3.96, 3.16, side * 2.49, 4.41, 0.73, 1.14)
      box(highlight, end * 3.96, 3.51, side * 2.82, 4.43, 0.14, 0.39)
    }
    bar(highlight, 0.18, [-2.79, 3.12, side * 2.51], [-1.65, 4.91, side * 2.37])
    box(black, 0.89, 3.96, side * 2.35, 0.27, 1.8, 0.19)
    box(base, 2.0, 3.9, side * 2.34, 0.45, 1.95, 0.38)
    bar(black, 0.17, [2.58, 4.7, side * 2.47], [2.58, 3.44, side * 2.47])
    bar(black, 0.18, [2.58, 4.7, side * 2.47], [5.66, 3.27, side * 2.42])
    bar(alloy, 0.095, [2.78, 4.68, side * 2.47], [5.66, 3.33, side * 2.42])
  }
  return geometry()
}

function wheelGeometry() {
  const { bar, box, geometry } = assembly()
  bar(tire, 1.57, [0, 0, -0.93], [0, 0, 0.93])
  for (let i = 0; i < 16; i++) {
    const t = PI * i / 8
    box(i % 4 ? 0x25212e : 0x37323b, 1.56 * cos(t), 1.56 * sin(t), 0, 0.22, 0.43, 1.9, t)
  }
  for (const side of [-1, 1]) {
    bar(black, 1.4, [0, 0, 0.92 * side], [0, 0, 1 * side])
    bar(sun, 0.93, [0, 0, 1 * side], [0, 0, 1.08 * side])
    bar(tire, 0.67, [0, 0, 1.08 * side], [0, 0, 1.12 * side])
    bar(alloy, 0.31, [0, 0, 1.12 * side], [0, 0, 1.26 * side])
    box(sun, 0, 0, 1.13 * side, 0.22, 1.45, 0.07)
  }
  return geometry()
}

function texture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function numberPlate(decal: string) {
  const map = texture(ctx => {
    const path = new Path2D(decal)
    ctx.fillStyle = '#fff8e4'
    ctx.strokeStyle = '#28152b'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 14
    ctx.stroke(path)
    ctx.fill(path)
  })
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.09, 4.94), new THREE.MeshBasicMaterial({map, transparent: true}))
  plate.rotation.x = -PI / 2
  plate.position.set(0.29, 5.14, 0)
  return plate
}

function contactShadow(scene: THREE.Group, elevation: typeof fandangoElevation, classic: boolean) {
  const map = texture(ctx => {
    const gradient = ctx.createRadialGradient(64, 64, 16, 64, 64, 64)
    gradient.addColorStop(0, '#1a091b')
    gradient.addColorStop(0.55, '#190b19e0')
    gradient.addColorStop(1, '#190b1900')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
  const geometry = new THREE.PlaneGeometry(17.8, 11.4, 10, 8).rotateX(-PI / 2)
  const base = geometry.getAttribute('position').clone()
  const vertices = geometry.getAttribute('position')
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  })
  const shadow = new THREE.Mesh(geometry, material)
  shadow.frustumCulled = false
  shadow.renderOrder = -1
  scene.add(shadow)
  return (s: State, yaw: number, air: number, ground: number) => {
    const rise = clamp(air / 9, 0, 1)
    const spread = 1 + .22 * rise
    const c = cos(yaw) * spread, h = sin(yaw) * spread
    for (let i = 0; i < vertices.count; ++i) {
      let x = s.x + base.getX(i) * c + base.getZ(i) * h
      let y = s.y - base.getX(i) * h + base.getZ(i) * c
      let z = elevation(x, y)
      // A shadow can span a divider at a hairpin. Pull its outside edge
      // back onto this deck rather than stretching across a retaining wall.
      if (!classic && Math.abs(z - ground) > 6) {
        let lo = 0, hi = 1
        for (let j = 0; j < 4; j++) {
          const t = (lo + hi) / 2
          const height = elevation(lerp(s.x, x, t), lerp(s.y, y, t))
          if (Math.abs(height - ground) > 6) hi = t
          else lo = t
        }
        x = lerp(s.x, x, lo)
        y = lerp(s.y, y, lo)
        z = elevation(x, y)
      }
      vertices.setXYZ(i, x, z + 0.14, y)
    }
    vertices.needsUpdate = true
    material.opacity = lerp(.9, .4, rise)
  }
}

function exhaust() {
  const flame = new THREE.Group()
  flame.position.set(6.65, 1.02, 0)
  const cone = new THREE.ConeGeometry(1, 1, 8).rotateZ(-PI / 2).translate(0.5, 0, 0)
  const blue = new THREE.MeshBasicMaterial({color: 0x039bff, transparent: true, opacity: 0.76, depthWrite: false})
  const whiteHot = new THREE.MeshBasicMaterial({color: 0xdfffff})
  for (const side of [-1, 1]) {
    const jet = new THREE.Mesh(cone, blue)
    jet.position.z = side * 1.52
    jet.scale.set(4.4, 0.58, 0.58)
    const core = new THREE.Mesh(cone, whiteHot)
    core.position.copy(jet.position)
    core.scale.set(2.85, 0.47, 0.47)
    flame.add(jet, core)
  }
  return flame
}

function headingAngle(heading: number) {
  // Interpolate the visual nose between the ROM's 24 nonuniform movement vectors.
  const start = Math.floor(heading / 8) * 8
  const a = direction(start), b = direction((start + 8) % 192)
  const f = (heading - start) / 8
  return Math.atan2(lerp(a.y, b.y, f), -lerp(a.x, b.x, f))
}

// The fleet shares static geometry and material, never animated transforms.
const wheel = wheelGeometry()
const paint = new THREE.MeshLambertMaterial({vertexColors: true})

export function createTruck(scene: THREE.Group, index = 0, circuit?: Circuit) {
  const classic = circuit?.classic ?? true
  const elevation = circuit?.elevation ?? fandangoElevation
  const shell = new THREE.Group()
  const livery = liveries[index]
  const body = new THREE.Mesh(bodyGeometry(livery), paint)
  const flames = exhaust()
  body.castShadow = true
  body.add(numberPlate(livery.decal), flames)
  shell.add(body)
  const wheels: THREE.Mesh[] = []
  for (const x of [-axle, axle]) {
    for (const z of [-tread, tread]) {
      const mesh = new THREE.Mesh(wheel, paint)
      mesh.position.set(x, radius, z)
      mesh.castShadow = true
      shell.add(mesh)
      wheels.push(mesh)
    }
  }
  scene.add(shell)
  const shadow = contactShadow(scene, elevation, classic)
  const dust = dustCloud(scene, circuit)
  const suspension = createSuspension()
  const travel = [0, 0, 0, 0]
  let lastTick = -1, lastX = 0, lastY = 0, lastYaw = 0
  let turn = 0, spin = 0, pitch = 0, bank = 0
  function update(s: State, dt: number, flightCeiling: number) {
    if (dt === 0 && s.tick === lastTick) return
    const reset = s.tick < lastTick || lastTick < 0
    const yaw = headingAngle(s.facing)
    const c = cos(yaw), h = sin(yaw)
    const ground = elevation(s.x, s.y)
    // Use absolute flight height so a change in the integer ground sample
    // cannot kick the truck upward in the middle of a jump.
    const air = s.airborne ? Math.max(0, s.z - ground) : 0
    function contact(x: number, y: number) {
      const height = elevation(x, y)
      if (classic) return height
      // Neighboring lanes can differ by tens of units. Fade out the
      // impossible step instead of letting a tire tip the cab over.
      const rise = height - ground
      return ground + rise * (1 - THREE.MathUtils.smoothstep(Math.abs(rise), 3, 7))
    }
    const heightAt = (x: number, z: number) => contact(s.x + x * c + z * h, s.y - x * h + z * c)
    if (reset) turn = spin = 0
    if (lastTick !== s.tick && !reset) {
      const ticks = s.tick - lastTick
      const rate = Math.sin(yaw - lastYaw) / ticks
      turn = lerp(turn, clamp(rate * 7, -0.39, 0.39), 1 - .58 ** ticks)
      spin += Math.hypot(s.x - lastX, s.y - lastY) / radius
    }
    const settle = reset ? 1 : 1 - Math.exp(-dt * 26)
    const slope = Math.atan2(heightAt(axle, 0) - heightAt(-axle, 0), axle * 2)
    const roll = Math.atan2(heightAt(0, -tread) - heightAt(0, tread), tread * 2)
    pitch = lerp(pitch, s.airborne ? clamp(-s.vz * 0.21, -0.38, 0.32) : clamp(slope, -0.48, 0.48), settle)
    bank = lerp(bank, s.airborne ? 0 : clamp(roll, -0.31, 0.31), settle)
    shell.rotation.set(bank, yaw, pitch, 'YZX')
    const lift = visibleLift(air, s.y - ground - flightCeiling)
    const response = reset ? 1 : 1 - Math.exp(-dt * 60)
    // When straddling a trough the wheels support the chassis above its
    // center sample. Use the higher diagonal, limited by suspension travel.
    let support = 0
    for (const [i, w] of wheels.entries()) {
      const {x, z} = w.position
      const u = s.x + x * c + z * h, v = s.y - x * h + z * c
      const difference = contact(u, v) - ground - x * sin(pitch) + z * sin(bank)
      travel[i] = classic && !s.airborne ? difference + .65 * terrainRelief(u, v) : difference
    }
    if (!classic && !s.airborne) {
      support = clamp(Math.max(travel[0] + travel[3], travel[1] + travel[2]) / 2, 0, 1.25)
    }
    shell.position.set(s.x, ground + lift + support + 0.08, s.y)
    for (const [i, w] of wheels.entries()) {
      // Let each tire hang only as far as its own clearance allows.
      const offset = s.airborne ? clamp(travel[i] - air, -.62, .68)
        : clamp(travel[i] - support, -.56, .68)
      travel[i] = s.airborne ? 0 : offset
      w.position.y = lerp(w.position.y, radius + offset, response)
      w.rotation.set(0, w.position.x < 0 ? turn : 0, spin, 'YXZ')
    }
    const ride = suspension(s, dt, ground, turn, travel)
    body.position.y = ride.height
    body.rotation.set(ride.roll, 0, ride.pitch)
    flames.visible = ride.boosting || s.boost > 0 || s.speed > 72
    if (flames.visible) flames.scale.x = 1 + 0.18 * sin(s.tick * 2.3)
    shadow(s, yaw, air, ground)
    dust(s, dt, yaw, ride.impact, reset)
    lastX = s.x
    lastY = s.y
    lastYaw = yaw
    lastTick = s.tick
  }
  return {update}
}
