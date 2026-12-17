import * as THREE from 'three'
import { assembly } from './assembly.ts'
import type { Circuit } from './circuit.ts'
import type { Race } from './race.ts'
import { sampleHeight } from './track.ts'
import { starterPosition } from './trackProps.ts'

const { sin, cos, PI } = Math
const { smoothstep } = THREE.MathUtils
const ink = 0x141326, cream = 0xfff8da, gold = 0xffac11, pink = 0xff2485

function solid(part: ReturnType<typeof assembly>) {
  const mesh = new THREE.Mesh(part.geometry(), new THREE.MeshLambertMaterial({vertexColors: true}))
  mesh.castShadow = true
  return mesh
}

function checkerFlag() {
  const staff = assembly()
  staff.bar(cream, .17, [0,-1,0], [0,6.12,0])
  staff.bar(gold, .27, [0,6.08,0], [0,6.48,0])
  staff.box(ink, 0,0,0, .96,1.03,.96)
  const flag = solid(staff)

  const canvas = document.createElement('canvas')
  canvas.width = 6
  canvas.height = 4
  const ctx = canvas.getContext('2d')!
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    ctx.fillStyle = (i + j) % 2 ? '#141323' : '#fff9e7'
    ctx.fillRect(i, j, 1, 1)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.NearestFilter
  const cloth = new THREE.PlaneGeometry(7.2, 4.8, 18, 4).translate(3.6, 3.6, 0)
  const surface = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({map, side: THREE.DoubleSide}))
  surface.castShadow = true
  flag.add(surface)
  const positions = cloth.getAttribute('position')
  const rest = positions.clone()
  function ripple(tick: number) {
    for (let i = 0; i < positions.count; i++) {
      const u = rest.getX(i) / 7.2
      const fold = u * 7 - tick * .22 + rest.getY(i) * .19
      positions.setY(i, rest.getY(i) + u * (.44 * cos(fold) - .55))
      positions.setZ(i, u * sin(fold))
    }
    positions.needsUpdate = true
    cloth.computeVertexNormals()
  }
  return {flag, ripple}
}

/** Pink-shirted starter, facing the track. Tick zero is the instant of release. */
export function createMarshal(parent: THREE.Group, circuit?: Circuit) {
  const skin = 0xe78e59
  const uniform = assembly()
  for (const side of [-1, 1]) {
    uniform.box(0x86203c, side * .8, 2.4, 0, 1.18, 4.1, 1.34, side * .08)
    uniform.box(ink, side * .96, .45, -.21, 1.36, .9, 2)
    uniform.box(gold, side * 1.17, 8.9, 0, .46, 1.17, 1.11)
  }
  uniform.box(pink, 0, 6, 0, 3, 3.48, 1.86)
  uniform.box(cream, 0, 6.52, .97, 2.42, .46, .12, .28)
  uniform.box(ink, 0, 4.36, 0, 3.13, .54, 1.94)
  uniform.box(skin, 0, 8.43, 0, 2.11, 1.9, 1.99)
  uniform.box(ink, 0, 9.34, -.23, 2.4, 1.09, 2.69)
  uniform.box(pink, 0, 9, -.91, 2.41, .29, 1.98)
  uniform.bar(pink, .67, [-1.3,7.1,0], [-2.14,5.7,0])
  uniform.bar(skin, .46, [-2.14,5.7,0], [-2.34,4.24,-.42])
  uniform.box(ink, -2.34, 4.23, -.42, 1.04, 1.14, 1.07)

  const marshal = solid(uniform)
  marshal.position.copy(starterPosition(circuit))
  parent.add(marshal)
  const sleeve = assembly()
  sleeve.bar(pink, .69, [0,-.4,0], [0,1.38,0])
  sleeve.bar(skin, .46, [0,1.3,0], [0,2.86,-.44])
  const arm = solid(sleeve)
  arm.position.set(1.46, 7.07, 0)
  marshal.add(arm)
  const {flag, ripple} = checkerFlag()
  flag.position.set(0, 2.86, -.44)
  arm.add(flag)

  return (tick: number, visible: boolean) => {
    marshal.visible = visible
    if (!visible) return
    // Raise on the grid, swing down at the green, then settle back to the rail.
    const ready = smoothstep(tick, -30, -4) * (1 - smoothstep(tick, -1, 11))
    const wave = tick > 11 && tick < 71 ? .5 - .5 * cos((tick - 11) * PI / 15) : 0
    const lift = ready + wave * .9
    arm.rotation.z = -2.1 + lift * 1.34
    flag.rotation.z = -.65 + lift * .97 - arm.rotation.z
    marshal.rotation.y = -.22 + lift * .39 + .07 * sin(tick * .08)
    ripple(tick)
  }
}

/** A small, tied canvas sack with a raised dollar stamp facing the camera. */
export function createPickup(parent: THREE.Group, circuit?: Circuit) {
  const group = new THREE.Group()
  parent.add(group)
  const profile = [[0,-3.2], [2.4,-3.2], [3.27,-2.6], [3.68,-1.45], [3.5,-.1],
    [2.8,1.28], [1.09,2.46], [.81,2.91], [1.85,4.15], [1.42,4.15], [0,3.64]]
  const fabric = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)), 20)
  const bag = new THREE.Mesh(fabric, new THREE.MeshLambertMaterial({color: cream, flatShading: true}))
  bag.castShadow = true
  bag.scale.y = .72
  group.add(bag)
  const trim = assembly()
  trim.bar(0xdd382a, 1.29, [0,2.4,0], [0,3.03,0])
  trim.box(gold, .88, 2.74, .86, 1.05, .74, .85, -.48)
  trim.box(ink, 0, -.72, 3.78, .39, 5.23, .17)
  for (const h of [-2.46, -.72, 1.02]) trim.box(ink, 0, h, 3.78, 2.92, .72, .2)
  for (const s of [-1, 1]) trim.box(ink, 1.14*s, -.72 - s*.87, 3.78, .78, 1.76, .2)
  bag.add(solid(trim))
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.36, 20).rotateX(-PI / 2),
    new THREE.MeshBasicMaterial({color: 0x290f14, transparent: true, opacity: .45, depthWrite: false}))
  shadow.position.y = .08
  group.add(shadow)

  const bottle = assembly()
  bottle.bar(0x0b63ec, 2.65, [0,-3,0], [0,2,0])
  bottle.bar(0x52f3ff, 2.1, [0,2,0], [0,2.8,0])
  bottle.bar(cream, 1.1, [0,2.8,0], [0,3.6,0])
  bottle.box(0xff381f, 0,4,0, 3.7,1,1.5)
  bottle.bar(ink, 2.7, [0,-3.3,0], [0,-2.6,0])
  bottle.box(gold, .28,1,2.7, 1.6,2.7,.2, -.48)
  bottle.box(gold, -.18,-.92,2.7, 1.4,2.6,.2, -.59)
  bottle.box(cream, -1.77,.3,2.05, .45,3.3,.2)
  const nitro = solid(bottle)
  group.add(nitro)

  const label = document.createElement('canvas')
  label.width = 192
  label.height = 64
  const ctx = label.getContext('2d')!
  const texture = new THREE.CanvasTexture(label)
  texture.colorSpace = THREE.SRGBColorSpace
  const popup = new THREE.Sprite(new THREE.SpriteMaterial({map: texture, depthTest: false, depthWrite: false}))
  popup.scale.set(27, 9, 1)
  popup.renderOrder = 30
  group.add(popup)
  let last: Race['pickups']['collected']

  return (race?: Race) => {
    const item = race?.pickups.active ?? race?.pickups.collected
    group.visible = !!item
    if (!item || !race) return
    const {x, y} = item.site
    const z = circuit ? circuit.elevation(x, y) : sampleHeight(x, y)
    group.position.set(x, z, y)
    const collected = race.pickups.collected
    popup.visible = !!collected
    shadow.visible = !collected
    bag.visible = !collected && item.kind === 'cash'
    nitro.visible = !collected && item.kind === 'nitro'
    if (collected) {
      if (last !== collected) {
        last = collected
        ctx.clearRect(0,0,192,64)
        ctx.fillStyle = ['#ff85ca','#ffe253','#d4a0ff','#fff'][collected.driver]
        ctx.strokeStyle = '#141326'
        ctx.lineWidth = 9
        ctx.lineJoin = 'round'
        ctx.font = 'bold 47px sans-serif'
        ctx.textAlign = 'center'
        const text = item.kind === 'cash' ? '+$' + item.amount/1000 + 'K' : '+' + item.amount + ' N₂O'
        ctx.strokeText(text, 96,50)
        ctx.fillText(text, 96,50)
        texture.needsUpdate = true
      }
      const age = race.ticks - collected.tick
      popup.position.y = 7 + age * .08
      popup.material.opacity = Math.min(1, (100 - age) / 30)
      return
    }
    const bob = .5 + .5 * sin(race.ticks * .11)
    shadow.scale.setScalar(1 - .16 * bob)
    const mesh = bag.visible ? bag : nitro
    mesh.position.y = 4 + bob * 1.16
    mesh.rotation.set(-PI / 4, 0, .09 * sin(race.ticks * .074))
  }
}
