import * as THREE from 'three'
import { loops, sampleHeight } from './track.ts'

/** Cut banks and track furniture, always beyond the retaining walls. */
export function dressInfield(parent: THREE.Group) {
  let seed = 91733
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const positions: number[] = [], colors: number[] = []
  type V = [number, number, number]
  const tint = new THREE.Color()
  function triangle(a: V, b: V, c: V, color: number, brightness = 1) {
    positions.push(...a, ...b, ...c)
    tint.setHex(color).multiplyScalar(brightness)
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b)
  }

  // The high lane drops to the low lane across two very narrow voids.
  // Fill them with faceted terraces following the actual height grid.
  function bank(left: number, right: number, y: number, depth: number, foot = 0) {
    let above: V[] = []
    const steps = Math.ceil((right - left) / 2.6)
    const levels = y === 159 ? 15 : 9
    for (let row = 0; row <= levels; row++) {
      const points: V[] = []
      const t = row / levels
      for (let col = 0; col <= steps; col++) {
        const u = col / steps
        const x0 = left + (right - left) * u + (col && col < steps ? (random() - .5) * 2 : 0)
        const crest = sampleHeight(x0, y === 159 ? 154 : y) - 1.2
        const x = x0 + foot * Math.pow(u, 3) * t
        const height = crest + (19 - crest) * t + (row ? random() * 1.4 : 0)
        const z = y + .96 + depth * t + (row ? random() * 1.1 : 0)
        const q: V = [x, height, z]
        points.push(q)
        if (col && row) {
          const shade = Math.min(1, .48 + 3 * t, 1.7 - t)
          const color = row % 4 === 0 ? 0x873b25 : 0x984826
          triangle(above[col - 1], points[col - 1], q, color, shade * (.74 + .51 * random()))
          triangle(above[col - 1], q, above[col], color, shade * (.74 + .51 * random()))
        }
      }
      above = points
    }
  }
  bank(1, 98, 159, 7.4)
  bank(170, 227, 159, 7.4, 36)
  bank(13, 225, 242, 3.1)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const cliff = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  cliff.receiveShadow = true
  parent.add(cliff)
  // Only span the center plateau. The ends of the hairpins sit one deck lower.
  const island = new THREE.Shape(loops[1].filter(p => p.x > 100 && p.x < 170)
    .map(({ x, y }) => new THREE.Vector2(x, y === 133 ? 128 : y)))
  const bed = new THREE.Mesh(new THREE.ShapeGeometry(island).rotateX(Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x7d3923, side: THREE.DoubleSide }))
  bed.position.y = 37.5
  bed.receiveShadow = true
  parent.add(bed)

  const cube = new THREE.BoxGeometry()
  const rock = new THREE.DodecahedronGeometry(1)
  const tire = new THREE.TorusGeometry(1.72, .69, 6, 16).rotateX(Math.PI / 2)
  const matrix = new THREE.Matrix4()
  const parts = new Map<THREE.BufferGeometry, { transform: THREE.Matrix4, color: number }[]>()
  function part(g: THREE.BufferGeometry, x: number, y: number, h: number, w: number, d: number, z: number, color: number, yaw = 0, lean = 0) {
    const instances = parts.get(g) ?? []
    matrix.makeRotationFromEuler(new THREE.Euler(0, yaw, lean))
    matrix.scale(new THREE.Vector3(w, z, d)).setPosition(x, h, y)
    instances.push({ transform: matrix.clone(), color })
    parts.set(g, instances)
  }
  const steel = 0x363440, ink = 0x161421, gold = 0xffb426, cream = 0xffedd1
  // Short guard posts sunk into the bank and darkened near the base.
  for (const x of [4, 19, 34, 49, 64, 79, 177, 192, 207, 222]) {
    const top = sampleHeight(x, 154) - 2
    const h = top - 20
    part(cube, x, 165.3, 20 + h / 2, 1.33, 1.5, h, 0x482c28)
    part(cube, x, 166.2, 20 + h / 2, .87, .32, h, 0x84513a)
    for (let z = top - 2; z > 24; z -= 7.8) part(cube, x, 166.5, z, .5, .28, .5, steel)
  }
  // Compact turn indicators, facing the approaching driver on each switchback.
  function signs(x: number, y: number, h: number, direction: number) {
    part(cube, x, y, h, 19, .8, 5.6, ink)
    part(cube, x, y + .44, h + 2.58, 19, .22, .27, 0xaa7b45)
    for (let i = -1; i <= 1; i++) {
      for (const sign of [-1, 1]) {
        part(cube, x + i * 5, y + .56, h + sign * .94,
          1.45, .3, 2.7, gold, 0, sign * direction * .68)
      }
    }
  }
  signs(41.5, 167.1, 43, 1)
  signs(205, 167.1, 48.5, 1)

  function stack(x: number, y: number, h: number, count: number) {
    for (let i = 0; i < count; i++) {
      part(tire, x + .12 * random(), y + .1 * random(), h + .72 + i * 1.32,
        1, 1, 1, i % 2 ? 0x28262e : ink, i * .33)
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = 114 + 4 * i, y = 201 - i * 8
    const radius = 2.3 + random() * 1.6
    part(rock, x, y, 37.6, radius, radius * 1.35, radius * .8, 0xa25432, i, .32)
    for (let j = 0; j < 16; j++) {
      const r = random() * .88 + .39
      part(rock, x + (random() - .5) * 8, y + (random() - .5) * 6, 37.7, r, r * .88, r * .81,
        j % 2 ? 0xae6941 : 0x683830, random() * 6)
    }
  }
  for (let i = 0; i < 42; i++) {
    const radius = .4 + random() * 1.9
    part(rock, 124 + random() * 37, 130 + random() * 5, 37.5, radius * 1.4, radius, radius * .97,
      i % 3 ? 0x783722 : 0xb06339, i, .2)
  }
  for (let i = 0; i < 21; i++) {
    const radius = 1 + random() * 1.65
    const x = i * 1.56 + .9
    part(rock, x, 167 + 2 * random(), 20.72, radius * 1.5, radius, radius,
      i % 2 ? 0x713925 : 0x8a4a2c, i, .2)
  }
  stack(139, 147, 37.5, 4)
  stack(137, 151, 37.5, 2)
  stack(121, 188, 37.5, 3)
  stack(119, 192, 37.5, 4)
  stack(117, 196, 37.5, 2)
  for (const [x, y] of [[130, 169], [128, 175]]) {
    part(cube, x, y, 44, .38, .43, 13, steel)
    part(cube, x + 2.5, y, 49, 5, .26, 3.2, y === 169 ? 0xd03323 : gold)
    part(cube, x + 1.9, y + .15, 49, 1, .16, 3.47, cream, 0, -.4)
  }

  // Starter's stand and a checkered flag behind the near wall.
  part(cube, 115, 246, 27, 11, 3.7, 14, 0x29222c)
  part(cube, 115, 246, 34, 12, 4.2, 1, steel)
  part(cube, 115, 248.2, 34, 12, .32, .45, gold)
  for (const x of [110.4, 119.6]) {
    part(cube, x, 248, 26, .85, .63, 13.5, 0xbd3a26)
    part(cube, x, 248, 35.9, .55, .63, 3, 0xc0b7a5)
  }
  part(cube, 115, 248, 37.45, 9.8, .55, .49, 0xc0b7a5)
  for (let i = 0; i < 5; i++) part(cube, 115, 248.2, 31.8 - i * 2.15, 6.2, .6, .6, 0x696371)
  part(cube, 111, 244, 32.3, .68, .7, 23.6, steel)
  part(cube, 111, 244, 44.4, .85, .85, .85, gold)
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    part(cube, 111.7 + i * 1.35, 244 + .35 * Math.sin(i), 43.3 - j * 1.35,
      1.38, .45, 1.37, (i + j) % 2 ? ink : cream)
  }

  const material = new THREE.MeshLambertMaterial()
  for (const [geometry, instances] of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length)
    mesh.castShadow = mesh.receiveShadow = true
    instances.forEach(({ transform, color }, i) => {
      mesh.setMatrixAt(i, transform)
      mesh.setColorAt(i, tint.setHex(color))
    })
    parent.add(mesh)
  }
}
