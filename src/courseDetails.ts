import * as THREE from 'three'
import { assembly } from './assembly.ts'
import type { Circuit } from './circuit.ts'
import { visualElevation } from './visualElevation.ts'

// Select the open banks in each native image. The same bend can have
// different clearance on the two consoles. Leave Pig Bog's numbered
// islands bare so the route through its water channels stays legible.
type Site = [x: number, row: number, size?: number | 'tires']
const sites: Record<string, Site[]> = {
  fandango: [[11,102,1.3], [21,99], [30,94,.65], [58,89,.75], [65,84,'tires'],
    [139,71,.68], [131,88,'tires'], [124,100,.75], [118,112,.62],
    [205,81,.8], [216,85,1.25], [226,89], [236,90,'tires'], [245,94,.7]],
  sidewinder: [[73,58], [54,95,'tires'], [238,69], [236,162,'tires']],
  wipeout: [[112,126], [131,125], [199,96,'tires'], [227,103,1.5], [239,113]],
  'big-dukes': [[76,55,'tires'], [18,140], [30,143,1.5], [40,148], [237,65]],
  blaster: [[16,146], [24,149,'tires'], [36,159,'tires'], [43,164], [241,68]],
  cliffhanger: [[212,158], [225,147,1.6], [237,142], [237,109,'tires']],
  'huevos-grande': [[71,39,'tires'], [54,66,.8], [15,26], [233,168]],
  'hurricane-gulch': [[16,166], [30,168,'tires'], [61,151,.8], [201,109,.8]],
  'snes-fandango': [[17,109], [28,105,1.3], [54,107], [64,105,'tires'], [206,105], [222,105,1.3], [234,109]],
  'snes-sidewinder': [[49,126,'tires'], [245,92], [242,175]],
  'snes-wipeout': [[18,106,'tires'], [34,99], [116,142], [127,143], [204,98,'tires'], [224,96,1.6], [236,85]],
  'snes-big-dukes': [[21,144,1.2], [34,150], [40,161,'tires'], [140,151,'tires'], [158,151], [172,151]],
  'snes-blaster': [[103,45,.65], [143,144,'tires'], [158,144,.8]],
  'snes-cliffhanger': [[14,105], [29,102,1.4], [44,99], [118,98,'tires'], [239,154], [235,165,'tires']],
  'snes-huevos-grande': [[56,134], [70,139,1.5], [81,140], [107,123,'tires'], [146,131], [173,137,'tires'], [181,138]],
  'snes-hurricane-gulch': [[190,74], [207,87,1.3], [207,59,'tires'], [237,169]],
  'snes-cuttoff-pass': [[40,116], [55,126,1.2], [68,126], [104,83,'tires'], [116,65,1.4], [127,59], [186,92,.9]],
  // Mark the blocked bases of the rock columns. Their painted tops extend over the lanes.
  'snes-boulder-hill': [[27,40], [37,49,1.8], [79,11,1.3], [145,24,1.7],
    [25,120,1.8], [77,85,1.7], [121,118,1.55], [123,147,1.7],
    [184,72,1.6], [222,69,1.8], [193,141,1.7], [230,167,1.4],
    [81,58,1.65], [97,104,1.45], [121,133,1.15], [145,63,1.1], [244,130,1.3]],
  'snes-redoubt-about': [[179,94,'tires'], [199,93], [211,89,1.3], [237,86,'tires'], [16,25]],
  'snes-rio-trio': [[15,84], [28,85,1.3], [53,81,'tires'], [77,85], [172,122,.9]],
  'snes-leapin-lizards': [[18,111], [32,102,1.5], [47,91], [87,140], [104,135,1.2]],
  'snes-shortcut': [[56,107], [62,90,1.2], [70,84], [118,141], [133,126], [193,115,'tires'], [203,50]],
  'snes-volcano-valley': [[55,90,1.8], [73,105,1.5], [90,122], [89,77,2.4], [96,65,1.6], [111,68], [94,48,1.6], [116,54], [138,112,1.3], [148,126]],
}

// The first remaster's chevrons point toward the uphill switchback.
// Plant both timber posts in the left bank, below the high lane.
function fandangoSign(parent: THREE.Group, circuit: Circuit) {
  const x = 43, row = 94
  const floor = visualElevation(circuit, x, row)
  const { box, geometry } = assembly()
  for (const side of [-1, 1]) {
    const post = side * 7.6
    box(0x4c2c24, post, 6, 0, 1.4, 12, 1.3)
    box(0x9e6343, post, 4, .68, .88, 8, .14)
    box(0x37313d, post, .7, 0, 1.8, 1.4, 1.8)
    for (const height of [8.9, 12.5]) box(0xc0bec2, post, height, 1.57, .48, .48, .22)
  }
  box(0x171624, 0, 10.7, 1, 19, 6, 1)
  box(0xb78c54, 0, 13.6, 1.5, 19, .3, .25)
  for (const center of [-4.8, 0, 4.8]) {
    for (const side of [-1, 1]) box(0xffbb1e, center, 10.7 + side * .97, 1.65, 1.45, 2.85, .32, side * .68)
  }
  const sign = new THREE.Mesh(geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }))
  sign.position.set(x, floor, row + circuit.imageTop + floor)
  sign.castShadow = sign.receiveShadow = true
  parent.add(sign)
}

export function dressCircuit(parent: THREE.Group, circuit: Circuit) {
  const layout = sites[circuit.course.id]
  if (!layout) return
  if (circuit.course.id === 'fandango') fandangoSign(parent, circuit)
  const rocks: THREE.Matrix4[] = [], tires: THREE.Matrix4[] = [], shadows: THREE.Matrix4[] = []
  const dummy = new THREE.Object3D()
  let seed = circuit.course.index + 31
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

  for (const [x, row, size = 1] of layout) {
    const floor = visualElevation(circuit, x, row)
    const y = row + circuit.imageTop + floor
    const span = size === 'tires' ? 1 : size
    shadows.push(new THREE.Matrix4().makeScale(span * 5.9, 1, span * 4.2).setPosition(x, floor - .3, y + .3))
    if (size === 'tires') {
      for (let i = 0; i < 5; i++) {
        const side = i < 3 ? -1 : 1
        dummy.position.set(x + side * 2.3, floor + .66 + (i % 3) * 1.27, y + side * .9)
        dummy.rotation.set(0, i * .33, .05 * side)
        dummy.scale.setScalar(1)
        dummy.updateMatrix()
        tires.push(dummy.matrix.clone())
      }
      continue
    }

    // Nest smaller stones against each outcrop. A fixed stream keeps the
    // silhouette identical when the player changes tracks and comes back.
    for (let i = 0; i < 13; i++) {
      const angle = random() * Math.PI * 2
      const r = size * (i === 0 ? 3.1 : i < 4 ? 1.3 + random() * .65 : .38 + random() * .54)
      const d = i === 0 ? 0 : size * (2.8 + random() * 2)
      dummy.position.set(x + Math.cos(angle) * d, floor + .13 * r, y + .63 * Math.sin(angle) * d)
      dummy.rotation.set(random() * .5, angle, random() * .6)
      dummy.scale.set(r * 1.18, r * .74, r * .86)
      dummy.updateMatrix()
      rocks.push(dummy.matrix.clone())
    }
  }

  function batch(geometry: THREE.BufferGeometry, matrices: THREE.Matrix4[], colors: number[]) {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), matrices.length)
    mesh.castShadow = mesh.receiveShadow = true
    const tint = new THREE.Color()
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, tint.setHex(colors[i % colors.length]))
    })
    parent.add(mesh)
  }
  // The banks have dramatic elevation changes. A soft contact patch
  // keeps each group grounded where the directional shadow falls away.
  const disk = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2)
  const rgba = new Float32Array(disk.getAttribute('position').count * 4)
  rgba[3] = .72
  disk.setAttribute('color', new THREE.BufferAttribute(rgba, 4))
  const shade = new THREE.InstancedMesh(disk, new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false,
  }), shadows.length)
  shadows.forEach((matrix, i) => shade.setMatrixAt(i, matrix))
  parent.add(shade)

  const volcanic = circuit.course.id === 'snes-volcano-valley'
  if (rocks.length) batch(new THREE.DodecahedronGeometry(1), rocks,
    volcanic ? [0x673930, 0x402831, 0x8b4533, 0x4d2d27] : [0xa25432, 0x743a25, 0xb96a3e, 0x783722])
  if (tires.length) batch(new THREE.TorusGeometry(1.72, .69, 6, 16).rotateX(Math.PI / 2), tires, [0x161421, 0x292731])
}
