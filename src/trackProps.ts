import * as THREE from 'three'
import { assembly } from './assembly.ts'
import { blasterSpans, cableRow, flagColors, stayHeight } from './blaster.ts'
import type { Circuit } from './circuit.ts'
import { direction } from './physics.ts'
import { visualElevation } from './visualElevation.ts'
import type { State } from './types.ts'

const ink = 0x211e32, cream = 0xfff8da, steel = 0xa8acb5, gold = 0xffba19
const { smoothstep } = THREE.MathUtils

function solid(parts: ReturnType<typeof assembly>) {
  const mesh = new THREE.Mesh(parts.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function contactShadow(rx: number, ry: number) {
  const disk = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  const colors = new Float32Array(disk.getAttribute('position').count * 4)
  colors[3] = .82
  disk.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  const shadow = new THREE.Mesh(disk, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }))
  shadow.scale.set(rx, 1, ry)
  return shadow
}

// Both ROMs give a screen-space starter location. The checker deck sits
// directly over the ladder painted on the near side of the finish stripe.
export function starterFace(circuit: Circuit) {
  const { stripe, imageTop, marker } = circuit
  const nes = circuit.course.platform === 'nes'
  const x = marker ? marker[0] : stripe.x + stripe.rake * 14
  const row = marker ? marker[1] + (nes ? 4 : 0) - imageTop
    : stripe.y - circuit.elevation(stripe.x, stripe.y) + 14 - imageTop
  // The retaining wall drops 25 rows on NES Fandango, 17 on the other
  // NES tracks and 11 on SNES. Four SNES grids sit right on the apron.
  const drop = Math.min(192 - row, circuit.classic ? 25 : nes ? 17 : 11)
  return { x, row, drop }
}

export function starterPosition(circuit?: Circuit) {
  if (!circuit) return new THREE.Vector3(115, 34.6, 246)
  const { stripe, imageTop } = circuit
  const { x, row } = starterFace(circuit)
  const road = circuit.elevation(stripe.x, stripe.y)
  const z = Math.max(road, visualElevation(circuit, x, row)) + 4
  return new THREE.Vector3(x, z, row + imageTop + z)
}

function starterDeck(parent: THREE.Group, circuit: Circuit) {
  const deck = assembly()
  const { drop } = starterFace(circuit)
  const nes = circuit.course.platform === 'nes'
  const base = Math.min(4.5, drop - 2.1)
  deck.box(ink, 0,-(base + .1) / 2,0, 11,base - .1,3.6)
  deck.box(steel, 0,-.6,0, 12,1,4.1)
  deck.box(gold, 0,-.6,2.1, 12,.45,.3)
  for (const x of [-4.6, 4.6]) deck.box(0xbd3a26, x,-(base + .8) / 2,1.8, .85,base - .8,.6)
  if (drop > 6) {
    // Project each upright to the foot of the wall. The rungs sit proud
    // of the shadowed recess, leaving a highlight along their top edges.
    const x = nes ? -.5 : 0, span = nes ? 7 : 5
    const length = drop - 4.5
    const center = -2 - length / 2
    deck.box(ink, x,center,1.65, span + .3,length,.8)
    for (const side of [-1, 1]) {
      const u = x + side * span / 2
      deck.box(steel, u,center,2.1, .62,length,.6)
      deck.box(0x495366, u,2.9 - drop,2.1, .94,.8,.8)
    }
    for (let y = nes ? -5 : -3.3; y >= 3 - drop; y -= nes ? 3 : 2.6) {
      deck.box(steel, x,y,2.3, span - .2,.58,.7)
    }
  }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
    deck.box((i + j) % 2 ? ink : cream, (i - 4) * 1.3,-.05,(j - 1) * 1.3, 1.3,.1,1.3)
  }
  const stand = solid(deck)
  stand.name = 'Starter deck'
  stand.position.copy(starterPosition(circuit))
  parent.add(stand)
}

// Cliffhanger's three collision islands. Match the painted NES drum bases
// and the SNES sprites ($00:CEF9, $00:CEFC) rather than the height spikes
// inside the inaccessible cells.
function drums(parent: THREE.Group, circuit: Circuit) {
  const snes = circuit.course.platform === 'snes'
  const bases = snes ? [[172,156], [52,148], [192,68]] : [[154,144], [42,132], [186,52]]
  const parts = assembly()
  const ring = (color: number, radius: number, from: number, to: number) =>
    parts.bar(color, radius, [0,from,0], [0,to,0])
  ring(0x2153c6, 7.4, 0, 7)
  ring(cream, 7.4, 7, 14)
  ring(0xe62c27, 7.4, 14, 21)
  for (const h of [0, 7, 14, 21]) ring(h === 0 ? ink : steel, 7.8, h - .48, h + .48)
  ring(0x535766, 7.1, 21.48, 21.55)
  ring(0xccced5, 6.5, 21.55, 21.65)
  parts.bar(ink, 1.07, [3,21.65,-2], [3,22,-2])
  const drum = solid(parts)
  // A warm glint and a narrow dark edge round out the painted metal.
  const color = drum.geometry.getAttribute('color'), normal = drum.geometry.getAttribute('normal')
  for (let i = 0; i < color.count; i++) {
    if (Math.abs(normal.getY(i)) > .5) continue
    const u = normal.getX(i)
    const light = 1.2 - .6 * u - .45 * u * u
    const shine = .38 * Math.exp(-36 * (u + .38) ** 2)
    color.setXYZ(i, color.getX(i) * light + shine, color.getY(i) * light + .9 * shine,
      color.getZ(i) * light + .8 * shine)
  }
  const shade = contactShadow(12, 13)
  shade.position.set(1, 0, 2)
  drum.add(shade)
  for (const [x, row] of bases) {
    const mesh = drum.clone()
    const z = visualElevation(circuit, x, row)
    mesh.scale.set(snes ? 1 : .85, snes ? 1 : .95, .59)
    mesh.position.set(x, z, row + circuit.imageTop + z)
    parent.add(mesh)
  }
}

// Blaster's $CF45 routine gives each cable its own $06B9 countdown.
// Smooth the three progressively smaller, faster cycles in the $D02E
// sprite sequence, with a short delay as the wake travels along the line.
function sway(tick: number) {
  if (tick <= 0 || tick >= 188) return 0
  const cycles = tick < 96 ? tick / 48 : tick < 160 ? (tick - 96) / 32 : (tick - 160) / 16
  return Math.sin(2 * Math.PI * cycles) * (1 - tick / 188)
}

function bunting(parent: THREE.Group, circuit: Circuit) {
  const posts = assembly()
  const vertices: number[] = [], colors: number[] = [], indices: number[] = []
  const spans = blasterSpans.map(({ left, right, row, west, east, base }) => {
    const h = Math.max(visualElevation(circuit, left, row), visualElevation(circuit, right, row))
    const depth = row + h
    for (const [u, anchor] of [[left, west], [right, east]]) {
      const foot = visualElevation(circuit, u, row)
      const tie = visualElevation(circuit, anchor, base)
      posts.bar(cream, .19, [anchor,tie,base + tie], [u,foot + stayHeight,row + foot])
      posts.bar(ink, .7, [u,foot - .25,row + foot], [u,foot + .6,row + foot])
      posts.bar(0xd8d8da, .37, [u,foot,row + foot], [u,h + 16,depth])
      posts.bar(cream, .55, [u,h + 15.5,depth], [u,h + 16.2,depth])
    }
    const cable = (t: number) => [left + (right - left) * t, depth - cableRow(row, t), depth]
    const triangles = flagColors.map((tint, i) => {
      const n = flagColors.length
      const a = cable(i / n), b = cable((i + 1) / n), mid = cable((i + .5) / n)
      posts.bar(ink, .22, a, b)
      // Pin the top edge. The middle fold leads the free tip slightly.
      const k = vertices.length / 3
      vertices.push(...a, ...b)
      for (const p of [a, b]) vertices.push((p[0] + mid[0]) / 2, (p[1] + mid[1]) / 2 - 2.2, depth + .25)
      vertices.push(mid[0], mid[1] - 4.4, depth + .5)
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4)
      const color = new THREE.Color(tint)
      for (let j = 0; j < 5; j++) colors.push(color.r, color.g, color.b)
      return { k, center: mid[0] }
    })
    return { left, right, depth, triangles, wakes: [] as { x: number, force: number, age: number }[] }
  })
  const cloth = new THREE.BufferGeometry()
  const positions = new THREE.Float32BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage)
  cloth.setIndex(indices)
  cloth.setAttribute('position', positions)
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  cloth.computeVertexNormals()
  const flags = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  flags.name = 'Blaster bunting'
  flags.castShadow = true
  parent.add(solid(posts), flags)

  const previous: { x: number, y: number }[] = []
  return (trucks: readonly State[], dt: number, reset: boolean) => {
    if (!dt && previous.length && !reset) return
    let dirty = false
    for (const span of spans) {
      const { left, right, depth, triangles, wakes } = span
      if (reset) wakes.length = 0
      // Sweep the front of the truck across the span in world space, so
      // a jump, boost or dropped render frame can't skip the underpass.
      for (let i = 0; !reset && i < trucks.length; i++) {
        const t = trucks[i], p = previous[i]
        if (!p || t.speed < 16) continue
        const dy = t.y - p.y
        if (!dy) continue
        const fraction = (depth - Math.sign(dy) * 5 - p.y) / dy
        if (fraction <= 0 || fraction > 1) continue
        const x = p.x + (t.x - p.x) * fraction
        if (x < left || x > right) continue
        const force = Math.sign(dy) * Math.min(1.9, .7 + t.speed / 75)
        wakes.push({ x, force, age: -fraction * dt * 60 })
      }
      if (!wakes.length && !reset) continue
      dirty = true
      for (const wake of wakes) wake.age += dt * 60
      // Allow ten more ticks for the farthest tip to catch up.
      while (wakes.length && wakes[0].age >= 188 + 10) wakes.shift()
      for (const { k, center } of triangles) {
        let fold = 0, tip = 0
        for (const wake of wakes) {
          const gap = Math.abs(center - wake.x)
          const time = wake.age - gap * .18
          const amplitude = wake.force / (1 + gap * .035)
          fold += amplitude * sway(time)
          tip += amplitude * sway(time - 2)
        }
        for (let i = k + 2; i <= k + 4; i++) {
          const length = i === k + 4 ? 4.4 : 2.2
          // Limit the combined gust of a pack so the fabric never turns
          // edge-on to the stadium camera, even at the top of the swing.
          const angle = .92 * Math.tanh(i === k + 4 ? tip : fold)
          const swing = length * Math.sin(angle)
          positions.setXYZ(i, vertices[3 * i] - .8 * swing,
            vertices[3 * i + 1] + length * (1 - Math.cos(angle)), vertices[3 * i + 2] + .6 * swing)
        }
      }
    }
    trucks.forEach(({ x, y }, i) => { previous[i] = { x, y } })
    if (dirty) {
      positions.needsUpdate = true
      cloth.computeVertexNormals()
    }
  }
}

function hayBale() {
  const hay = assembly()
  hay.box(0xdf8917, 0,0,0, 7.9,4.3,5)
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * .9
    hay.box(i % 2 ? 0xf5b323 : 0xffce38, x,.2,0, .9,4.5 + .6 * Math.sin(i),5.25 + .45 * Math.sin(i * 11))
    hay.box(i % 3 ? 0xffe266 : 0xb96c14, x,Math.cos(i),2.76, .5,1.9,.12, .28)
    hay.box(i % 2 ? 0xffdf6b : 0xf3a013, x,2.57,Math.sin(i), .4,.14,2.2)
  }
  for (const x of [-2.1, 2.1]) hay.box(0x96521c, x,.1,0, .52,5.4,5.85)
  return solid(hay)
}

export function createTrackProps(parent: THREE.Group, circuit: Circuit) {
  starterDeck(parent, circuit)
  if (circuit.course.id === 'cliffhanger' || circuit.course.id === 'snes-cliffhanger') drums(parent, circuit)
  const flags = circuit.banners?.length ? bunting(parent, circuit) : undefined
  if (!flags && !circuit.bales?.length) return () => {}

  // Loose hay responds to a close pass without changing collision or replay
  // state. Share one mesh and let each bale settle before another impact.
  const bale = hayBale(), shade = contactShadow(7.8, 5.9)
  const bales = (circuit.bales ?? []).map(({ x, y }) => {
    const mesh = bale.clone(), shadow = shade.clone()
    const home = new THREE.Vector3(x, circuit.elevation(x, y) + 2.25, y)
    mesh.position.copy(home)
    const yaw = Math.sin(x) * .27
    mesh.rotation.y = yaw
    shadow.position.set(x + .7, home.y - 2.25, y + .8)
    parent.add(mesh, shadow)
    return { mesh, home, shadow, yaw, age: 0, dx: 0, dy: 0 }
  })
  let lastTick = 0
  return (trucks: readonly State[], dt: number) => {
    const reset = trucks[0].tick < lastTick
    lastTick = trucks[0].tick
    flags?.(trucks, dt, reset)
    for (const b of bales) {
      const { mesh, home, shadow } = b
      if (reset) b.age = 0
      else if (dt && !b.age) {
        const truck = trucks.find(t => t.speed > 10 && t.z - t.ground < 5 &&
          Math.hypot(t.x - home.x, t.y - home.z) < 8)
        if (!truck) continue
        const v = direction(truck.travel)
        const side = Math.sign(v.x * (home.z - truck.y) - v.y * (home.x - truck.x)) || 1
        b.dx = 7 * v.x - 8 * side * v.y
        b.dy = 7 * v.y + 8 * side * v.x
        b.age = dt
      } else if (b.age) b.age = b.age + dt < 2 ? b.age + dt : 0
      const kick = smoothstep(b.age, 0, .38) * (1 - smoothstep(b.age, 1.2, 2))
      const hop = Math.sin(Math.PI * Math.min(1, b.age / .42))
      mesh.position.set(home.x + b.dx * kick, home.y + 5 * hop, home.z + b.dy * kick)
      mesh.rotation.set(.14 * b.dy * kick, b.yaw + .36 * kick, -.14 * b.dx * kick)
      shadow.position.set(mesh.position.x + .7, home.y - 2.25, mesh.position.z + .8)
    }
  }
}
