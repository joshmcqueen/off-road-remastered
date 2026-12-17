import * as THREE from 'three'

/** Stadium furniture uses the same (x, depth, height) units as the course. */
export function createStadium(parent: THREE.Group): void {
  const group = new THREE.Group()
  group.name = 'Arena'
  parent.add(group)

  // Seed only the decoration, keeping both audience and rendering independent of game time.
  let seed = 9878
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const pick = (colors: number[]) => colors[Math.floor(random() * colors.length)]
  const navy = 0x142038, rail = 0x778798, steel = 0x42536c, ink = 0x0b1425
  const yellow = 0xffb039, red = 0xd44537, cream = 0xffeacc
  const skin = [0xbd714b, 0xffb783, 0x975438, 0xd9865b, 0xf1aa7e]
  const shirts = [0x41628f, 0x7192bf, 0xf24c44, 0xcd5132, 0x284066, 0x3ca594, 0x35578b,
    0xeb9c28, 0xffbc43, 0xdad0bd, 0x455877, 0x313860, 0x337fb8, 0x67929e]

  // Only large structures cast shadows. Thousands of tiny hats and shirts are one batch.
  type Batch = { matrices: THREE.Matrix4[]; colors: number[] }
  const scenery: Batch = { matrices: [], colors: [] }
  const structures: Batch = { matrices: [], colors: [] }
  const lamps: Batch = { matrices: [], colors: [] }
  const dummy = new THREE.Object3D()
  function box(x: number, y: number, h: number, w: number, d: number, height: number,
               color: number, batch = scenery, roll = 0, pitch = 0) {
    dummy.position.set(x, h, y)
    dummy.scale.set(w, height, d)
    dummy.rotation.set(pitch, 0, roll)
    dummy.updateMatrix()
    // Rotating around depth exposes a side face, so use a full solid.
    const target = roll ? structures : batch
    target.matrices.push(dummy.matrix.clone())
    target.colors.push(color)
  }

  // Lower concourse, slab joints, edge paint and service lanes.
  box(128, 155, 19, 1600, 1600, 2, 0x232d40)
  for (const edge of [-1, 1]) {
    const x = 128 + edge * 140
    box(x + edge * 5, 158, 20.04, .36, 305, .08, 0xac7f3b)
    box(x - edge * 5.8, 158, 20.04, .36, 305, .08, 0xac7f3b)
    for (let y = 29; y < 300; y += 12) {
      box(x, y, 20.03, 11, .25, .06, navy)
      box(x, y + 3.8, 20.04, .4, 4.6, .08, 0x536072)
    }
  }

  // Keep the crowd in cool shade, leaving the field, lights and rails distinct.
  const shaded = new Map<number, number>()
  function standColor(color: number) {
    if (!shaded.has(color)) {
      const c = new THREE.Color(color)
      const gray = .21 * c.r + .72 * c.g + .07 * c.b
      c.lerp(new THREE.Color(gray, gray, gray), .2).multiplyScalar(.55)
      shaded.set(color, c.getHex())
    }
    return shaded.get(color)!
  }

  // Each bank faces inwards. u is along a bench and r is distance up the rake.
  function stands(x: number, y: number, side: number, rear: boolean,
                  h: number, bays: number, rows: number) {
    function part(u: number, r: number, z: number, w: number, d: number, height: number,
                  color: number, batch = scenery) {
      if (r > 0) color = standColor(color)
      if (side) box(x + side * r, y + u, z, d, w, height, color, batch)
      else box(x + u, y + (rear ? -r : r), z, w, d, height, color, batch)
    }
    const bay = 36, length = bay * bays
    const step = 4.1, rise = 1.78
    part(0, 0, (h + 19) / 2, length, 3, h - 19, navy, structures)
    for (let i = 0; i < rows; i++) {
      const r = 2.1 + i * step, z = h + i * rise
      part(0, r, (z + 19) / 2, length, step, z - 19, i % 2 ? 0x1c2b43 : 0x23354e, structures)
      part(0, r - 1.9, z + .04, length, .22, .1, 0x445772)
      for (let b = 0; b < bays; b++) {
        const start = (b - bays / 2) * bay
        const bench = start + bay / 2
        part(bench, r + .1, z + .69, bay - 5.5, 1.8, 1.25, 0x162339)
        part(bench, r + .83, z + 1.61, bay - 5.5, .32, 1.15, 0x344963)
        part(start + 2.3, r - .98, z + .43, 4.2, 2, .86, steel)
        part(start + 2.3, r + 1.04, z + .87, 4.2, 2, 1.74, steel)
        part(start + 2.3, r - 1.8, z + .89, 4.2, .32, .1, 0x947950)

        const density = .56 + random() * .39
        for (let seat = 0; seat < 9; seat++) {
          if (random() > density) continue
          const u = start + 5.4 + seat * 3.28 + random() * .45
          const depth = r - .71 + random() * .75
          const head = z + 2.69 + random() * .98
          const shirt = pick(shirts), face = pick(skin)
          part(u, depth, head - 1.17, 1.84, 1.79, 1.88, shirt)
          const glance = random() * .43 - .21
          part(u + glance, depth - .19, head, 1.13, 1.24, 1.16, face)
          const cap = random() < .31
          part(u + glance, depth - (cap ? .39 : .08), head + .51, 1.22, cap ? 1.72 : 1.25,
               cap ? .46 : .42, cap ? pick(shirts) : pick([ink, 0x5c352e, 0x292334, 0x392634]))
          const pose = random()
          if (pose < .25) {
            const sign = random() > .5 ? 1 : -1
            for (const arm of pose < .08 ? [1, -1] : [sign]) {
              const lift = random() * .87
              part(u + arm, depth - .49, head - .38 + lift / 2, .5, .65, 1.52 + lift, shirt)
              part(u + arm, depth - .49, head + .61 + lift, .55, .63, .61, face)
            }
          }
        }
      }
    }

    // Catwalk, protective kick plate, bright edge and handrail.
    part(0, -1.6, h + .86, length, .57, 2.3, ink, structures)
    part(0, -1.6, h + 2.06, length, .63, .21, yellow)
    part(0, -1.6, h + 3.28, length, .23, .23, rail)
    for (let k = 0; k <= bays * 4; k++) {
      part(k * bay / 4 - length / 2, -1.6, h + 2.64, .34, .34, 1.66, rail)
    }
    if (rear) {
      part(0, -1.62, h - 1.75, length, .38, 4.7, navy)
      for (let b = 0; b < bays; b++) {
        const start = (b - bays / 2) * bay
        part(start + bay / 2, -1.88, h - .81, bay - .62, .2, 4.67, b % 2 ? 0x294053 : 0x233245)
        for (let k = 0; k < 4; k++) {
          box(x + start + 3 + k * 2.65, y + 2.08, h - .81, 1.43, .23, 4.77,
              k === 0 ? yellow : 0x536582, scenery, -.43)
        }
      }
    }
  }
  stands(128, 66, 0, true, 39, 8, 10)
  for (const side of [-1, 1]) stands(128 + 149 * side, 147, side, false, 22, 8, 14)
  stands(128, 248, 0, false, 22, 8, 7)

  // The two wedge-shaped aprons outside the bends double as pit work areas.
  function toolChest(x: number, y: number, paint: number) {
    for (const dx of [-2.55, 2.55]) box(x + dx, y, 20.5, 1.07, 3, 1, ink)
    box(x, y, 22.9, 7, 3.55, 4.35, paint, structures)
    box(x, y, 25.27, 7.29, 3.88, .45, steel)
    for (let k = 0; k < 3; k++) {
      box(x, y + 1.81, 21.78 + k * 1.13, 5.67, .15, .51, ink)
      box(x, y + 1.94, 22 + k * 1.13, 3.3, .24, .3, rail)
    }
    box(x - 1.31, y, 25.8, 2.24, 1.24, .57, ink)
    box(x + 1.63, y, 25.75, 1.7, .64, .57, paint)
  }
  toolChest(5, 77, red)
  toolChest(255, 231, 0xef9927)
  // Ribbed awning over the workbench, with a warm service light under its lip.
  for (const x of [-3, 13]) box(x, 72, 25.92, .67, .89, 11.84, steel, structures)
  box(5, 72, 31.6, 18, 6.5, .86, steel, structures)
  for (let x = -3; x <= 13; x += 2) box(x, 72, 32.06, .43, 6.28, .29, 0x788693)
  box(5, 75.26, 31.42, 18, .67, 1.27, yellow)
  box(5, 75, 30.36, 7.23, .67, .58, 0xffdd9b, lamps)
  for (const [x, y] of [[4, 91], [253, 239]]) {
    box(x, y, 20.05, 17.7, .49, .1, 0xb58236)
    for (const dx of [-8.63, 8.63]) box(x + dx, y - 2, 20.05, .45, 4.32, .1, 0xb58236)
  }
  const tires: THREE.Vector3[] = []
  function stack(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      tires.push(new THREE.Vector3(x + random() * .34, 20.75 + i * 1.52, y + random() * .31))
    }
  }
  stack(-1, 79, 4); stack(1, 85, 2); stack(6, 85, 1); stack(13, 79, 3)
  stack(248, 228, 3); stack(245, 234, 2); stack(250, 235, 1); stack(256, 222, 4)
  const section = [[.96,-.75],[1.92,-.75],[2.21,-.47],[2.21,.46],[1.93,.74],[1,.74],[.92,.48],[.92,-.75]]
  const rubber = new THREE.InstancedMesh(
    new THREE.LatheGeometry(section.map(([r,h]) => new THREE.Vector2(r,h)), 14),
    new THREE.MeshLambertMaterial({color: 0x353646}), tires.length,
  )
  for (const [i, center] of tires.entries()) rubber.setMatrixAt(i, new THREE.Matrix4().setPosition(center))
  rubber.castShadow = rubber.receiveShadow = true
  group.add(rubber)

  const glowCenters: THREE.Vector3[] = []
  function floodlight(x: number, y: number) {
    const top = 58
    box(x, y, 21.4, 7, 6.5, 2.8, ink, structures)
    box(x, y, 23.1, 6.56, 6.25, .6, yellow)
    for (const dx of [-2, 2]) box(x + dx, y, 40, .72, 1.05, 34, steel, structures)
    for (let i = 0; i < 6; i++) {
      box(x, y, 23.5 + 5.35 * i, 4.5, 1.12, .46, rail)
      box(x, y, 26.14 + 5.35 * i, .54, .79, 6.9, steel, scenery, (i % 2 ? 1 : -1) * .645)
    }
    box(x, y, top, 14, 3.25, 6.3, navy, structures, 0, -.52)
    box(x, y - 1.42, top + 2.83, 14.35, .76, .64, rail)
    box(x, y + 1.48, top - 2.78, 14.35, .68, .61, ink)
    for (let row = -1; row <= 1; row += 2) {
      for (let col = -2; col <= 2; col++) {
        const u = x + col * 2.62, v = y + 1.65 - row * .7, z = top + .94 + row * 1.15
        box(u, v, z, 2.27, .66, 2.4, 0xbb7938, scenery, 0, -.52)
        box(u, v + .24, z + .18, 1.85, .53, 1.9, row > 0 ? 0xfff6db : 0xffda94, lamps, 0, -.52)
      }
    }
    glowCenters.push(new THREE.Vector3(x, top + 2.5, y + 4))
  }
  const clothPositions: number[] = [], clothColors: number[] = []
  function pennant(x: number, y: number, side: number, paint: number) {
    box(x, y, 20.74, 4.6, 3, 1.42, ink)
    box(x, y, 30, .42, .48, 18.4, rail)
    box(x, y, 39.38, .7, .68, .72, cream)
    // Stripes follow the folds of the cloth. The chevrons face the direction of travel.
    function edge(i: number) {
      const u = i / 8, fold = Math.sin(u * 7 + y) * u * 1.15
      const bend = side * (.92 - 3.8 * Math.abs(u - .5))
      return [0, 2.74 + bend, 4.15 + bend, 5.43 + bend, 6.84 + bend, 10.63]
        .map(d => [x + side * 8.92 * u, 38.74 - d - .83 * u, y + fold])
    }
    for (let i = 0; i < 8; i++) {
      const a = edge(i), b = edge(i + 1)
      for (let k = 0; k < 5; k++) {
        const color = new THREE.Color(k % 2 ? cream : paint)
        for (const p of [a[k], a[k+1], b[k], a[k+1], b[k+1], b[k]]) {
          clothPositions.push(...p)
          clothColors.push(color.r, color.g, color.b)
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = 128 + 141.5 * side
    floodlight(x, 116)
    floodlight(x, 220)
    for (let i = 0; i < 3; i++) pennant(128 + 137.94 * side, 139 + i * 18, side, i === 1 ? yellow : red)
  }
  const fabric = new THREE.BufferGeometry()
  fabric.setAttribute('position', new THREE.Float32BufferAttribute(clothPositions, 3))
  fabric.setAttribute('color', new THREE.Float32BufferAttribute(clothColors, 3))
  fabric.computeVertexNormals()
  const flags = new THREE.Mesh(fabric, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  flags.castShadow = true
  group.add(flags)

  // The fixed camera only sees two faces of the axis-aligned spectator blocks.
  // Omit the hidden faces in this large, non-shadow-casting batch.
  const profile = new THREE.BufferGeometry()
  profile.setAttribute('position', new THREE.Float32BufferAttribute([
    -.5,-.5,.5, .5,-.5,.5, .5,.5,.5, -.5,.5,.5,
    -.5,.5,.5, .5,.5,.5, .5,.5,-.5, -.5,.5,-.5,
  ], 3))
  profile.setIndex([0,1,2, 0,2,3, 4,5,6, 4,6,7])
  profile.computeVertexNormals()
  const cube = new THREE.BoxGeometry()
  const lit = new THREE.MeshLambertMaterial()
  function addBatch(data: Batch, name: string, material: THREE.Material) {
    const geometry = data === scenery ? profile : cube
    const mesh = new THREE.InstancedMesh(geometry, material, data.matrices.length)
    const color = new THREE.Color()
    mesh.name = name
    mesh.castShadow = data === structures
    mesh.receiveShadow = data !== lamps
    for (let i = 0; i < data.matrices.length; i++) {
      mesh.setMatrixAt(i, data.matrices[i])
      mesh.setColorAt(i, color.setHex(data.colors[i]))
    }
    group.add(mesh)
  }
  addBatch(structures, 'Grandstands', lit)
  addBatch(scenery, 'Spectators and fixtures', lit)
  addBatch(lamps, 'Floodlight lenses', new THREE.MeshBasicMaterial())

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  glow.addColorStop(0, 'rgba(255,208,124,.6)')
  glow.addColorStop(.42, 'rgba(255,185,98,.19)')
  glow.addColorStop(1, 'rgba(238,130,64,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 128, 128)
  const glowMap = new THREE.CanvasTexture(canvas)
  glowMap.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.MeshBasicMaterial({
    map: glowMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(31, 15), material, glowCenters.length)
  for (const [index, center] of glowCenters.entries()) {
    glows.setMatrixAt(index, new THREE.Matrix4().makeRotationX(-Math.PI / 4).setPosition(center))
  }
  group.add(glows)
}
