import * as THREE from 'three'
import { assembly } from './assembly.ts'
import type { Circuit } from './circuit.ts'
import { courseImage } from './courseImage.ts'
import { visualElevation } from './visualElevation.ts'
import { paintTrack } from './trackTexture.ts'

const width = 256, height = 192, stride = width + 1

function geometry(circuit: Circuit) {
  const positions: number[] = [], uv: number[] = [], indices: number[] = []
  for (let row = 0; row <= height; row++) {
    for (let x = 0; x <= width; x++) {
      const h = visualElevation(circuit, x, row)
      positions.push(x, h, row + h + circuit.imageTop)
      uv.push(x / width, 1 - row / height)
      if (x === width || row === height) continue
      const k = row * stride + x
      indices.push(k, k + stride, k + 1, k + 1, k + stride, k + stride + 1)
    }
  }
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  // Preserve the sunlit ridges painted into the tiles, with enough normal
  // variation to bring out the ripples and camber in the stadium lighting.
  const normals = mesh.getAttribute('normal')
  for (let i = 0; i < normals.count; i++) normals.setY(i, 2.3 + normals.getY(i))
  mesh.normalizeNormals()
  return mesh
}

// Tie the raised dirt to the grandstands with steel edging and a kick
// plate. Allow for the depth and height of the plate in projection.
function apron(parent: THREE.Group, top: number) {
  const { box, geometry } = assembly()
  const ink = 0x131a2a, steel = 0x455572, highlight = 0x8c9aab, gold = 0xffaa2a
  for (const x of [-1.5, width + 1.5]) {
    box(ink, x, 0, height / 2, 3, 4, height + 2)
    box(steel, x, 2, height / 2, 1.9, .5, height + 1)
    for (let row = 3; row < height; row += 16) {
      box(ink, x, 2.3, row, 2.2, .2, .7)
      box(highlight, x, 2.35, row + 1, .6, .3, .6)
      if ((row - 3) % 48 === 0) box(gold, x, 2.35, row + 3.5, 1.8, .24, 2)
    }
  }
  for (const edge of [-2.9, height + 2.9]) {
    box(ink, width / 2, 0, edge, width + 6, 3.8, 2)
    for (let x = 8; x < width; x += 16) {
      box(steel, x, 1.9, edge, 15.6, .3, 1.1)
      box(highlight, x, 2, edge - .45, 15.4, .2, .25)
    }
  }
  const curb = new THREE.Mesh(geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }))
  curb.position.set(0, 30, top + 30)
  curb.renderOrder = -2
  parent.add(curb)
}

// The atlas contains both faces of each divider. In each column, crossings
// of the truck-center paths alternate between entering and leaving the road.
// Only the exit (the edge nearer the camera) can hide a truck on that lane.
function foregroundRails(circuit: Circuit, mask: Uint8Array, scale: number) {
  const positions: number[] = [], indices: number[] = []
  const stride = width * scale
  for (let u = 0; u < stride; u++) {
    const x = (u + .5) / scale
    const limits: number[] = []
    for (const path of circuit.contactPaths) {
      let a = path[path.length - 1]
      for (const b of path) {
        if ((a.x > x) !== (b.x > x)) limits.push(a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x))
        a = b
      }
    }
    limits.sort((a, b) => a - b)
    for (let i = 1; i < limits.length; i += 2) {
      const y = limits[i]
      const base = circuit.elevation(x, y)
      const row = y - base - circuit.imageTop
      // Look one truck radius ahead for the painted lip. Allow it to rise
      // into the lane on a bank, but leave the cab visible in deep dips.
      const end = Math.min(height * scale, Math.ceil((row + 8) * scale))
      let v = Math.max(0, Math.round((row - 3) * scale))
      while (v < end && !mask[u + v * stride]) v++
      if (v >= end) continue
      // Drop a depth-only strip to road height, even if the stripe is
      // thinner than a bumper. Leave room for the truck on the next lane.
      const gap = (limits[i + 1] ?? Infinity) - y
      const depth = y + Math.min(16, gap * 2 / 3)
      const top = depth - circuit.imageTop - v / scale
      if (top <= base) continue
      const k = positions.length / 3
      positions.push(u / scale, top, depth, u / scale, base, depth,
        (u + 1) / scale, top, depth, (u + 1) / scale, base, depth)
      indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false }))
  mesh.renderOrder = 1
  return mesh
}

export function createAtlasCourse(parent: THREE.Group, circuit: Circuit) {
  apron(parent, circuit.imageTop)
  const image = new Image()
  image.src = courseImage(circuit.course)
  // Draw after the arena, before the trucks. A foreground bank must never
  // erase a truck on the lane behind it, even on Cliffhanger's steep drops.
  const material = new THREE.MeshLambertMaterial({ color: 0x9f502b, depthWrite: false })
  const mesh = new THREE.Mesh(geometry(circuit), material)
  mesh.receiveShadow = true
  mesh.renderOrder = -1
  parent.add(mesh)
  function paint() {
    const { texture, mask, scale } = paintTrack(image, circuit)
    material.map = material.emissiveMap = texture
    parent.add(foregroundRails(circuit, mask, scale))
    material.color.setScalar(.64)
    material.emissive.setScalar(.31)
    material.needsUpdate = true
  }
  if (image.complete && image.naturalWidth) paint()
  else {
    image.onload = paint
    material.addEventListener('dispose', () => { image.onload = null })
  }
}
