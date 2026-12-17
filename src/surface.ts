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
    material.map = material.emissiveMap = paintTrack(image, circuit)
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
