import * as THREE from 'three'
import { getCircuit, type Circuit } from './circuit.ts'
import { dressCircuit } from './courseDetails.ts'
import { nesCourses } from './courses.ts'
import { createAtlasCourse } from './surface.ts'
import { createTruck } from './truck.ts'
import { createStadium } from './stadium.ts'
import { createMarshal, createPickup } from './trackside.ts'
import { createTrackProps } from './trackProps.ts'
import { createPennants } from './pennants.ts'
import type { Race } from './race.ts'
import type { State } from './types.ts'

function createOverlay(parent: THREE.Group, { contactPaths, elevation }: Circuit) {
  const layer = new THREE.Group()
  parent.add(layer)
  const material = (color: number) => new THREE.LineBasicMaterial({
    color, transparent: true, depthTest: false, depthWrite: false
  })
  const outline = material(0x4affee)
  for (const polygon of contactPaths) {
    const points: THREE.Vector3[] = []
    polygon.forEach(({ x, y }, i) => {
      const end = polygon[(i + 1) % polygon.length]
      const count = Math.ceil(Math.hypot(end.x - x, end.y - y) / 2)
      for (let j = 0; j < count; j++) {
        const u = x + (end.x - x) * j / count
        const v = y + (end.y - y) * j / count
        points.push(new THREE.Vector3(u, elevation(u, v), v))
      }
    })
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), outline)
    line.renderOrder = 1000
    layer.add(line)
  }
  const cross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-4, 0, 0), new THREE.Vector3(4, 0, 0),
    new THREE.Vector3(0, 0, -4), new THREE.Vector3(0, 0, 4),
  ]), outline)
  cross.renderOrder = 1001
  layer.add(cross)
  return (s: State, debug: boolean) => {
    layer.visible = debug
    if (debug) cross.position.set(s.x, elevation(s.x, s.y), s.y)
  }
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setClearColor(0x101623)

  const scene = new THREE.Scene()
  const map = new THREE.Group()
  // A unit of course y or height projects to exactly one vertical unit.
  map.scale.set(1, Math.SQRT2, Math.SQRT2)
  scene.add(map)
  scene.add(new THREE.HemisphereLight(0xfff9f0, 0xc2b7db, 2.05))
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.28)
  sun.target.position.set(128, 50, 232)
  sun.position.copy(sun.target.position).add(new THREE.Vector3(-130, 230, -92))
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -195, right: 195, top: 195, bottom: -195, near: 25, far: 520
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00028
  sun.shadow.normalBias = 0.14
  sun.shadow.radius = 2.6
  scene.add(sun, sun.target)
  const camera = new THREE.OrthographicCamera(-150, 150, 110, -110, 1, 1200)
  createStadium(map)
  map.getObjectByName('Arena')!.renderOrder = -2
  let active: ReturnType<typeof createField> | undefined
  let flightCeiling: number

  function resize() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    const aspect = w / h
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, 2250 / w))
    renderer.setSize(w, h, false)
    // Keep both ends of the circuit on screen. Slightly wider framing mimics
    // the stretch of the reference and uses the extra room on wide displays.
    const snes = active?.circuit.course.platform === 'snes'
    const viewH = Math.max(snes ? 242 : 228, 272 / aspect)
    const viewW = Math.max(272, viewH * aspect / (snes ? 1.22 : 1.16))
    camera.left = -viewW / 2
    camera.right = viewW / 2
    camera.top = viewH / 2
    camera.bottom = -viewH / 2
    const centerY = 119
    const center = centerY * Math.SQRT2
    // In projected course units (y - z), reserve the HUD's 4.4 em and
    // the silhouette above the wheelbase, including pitch during a jump.
    flightCeiling = centerY - viewH / 2 + 4.4 * Math.min(.02, .0152 * aspect) * viewH + 11 - (active?.offset ?? 0)
    camera.position.set(128, 440, center + 440)
    camera.lookAt(128, 0, center)
    camera.updateProjectionMatrix()
  }
  function render(s: Race | State, dt: number, debug: boolean, finishTick = 0) {
    // The solo replay fixture supplies only the original player's State.
    const race = 'trucks' in s ? s : undefined
    const circuit = race?.circuit ?? getCircuit(nesCourses[0])
    if (active?.circuit !== circuit) {
      if (active) disposeField(active.root)
      active = createField(circuit)
      map.add(active.root)
      resize()
    }
    const field = 'trucks' in s ? s.trucks : [s]
    active.pennants(field, dt)
    active.props(field, dt)
    active.trucks.forEach(({group, update}, i) => {
      group.visible = i < field.length
      if (group.visible) update(field[i], dt, flightCeiling)
    })
    if (race?.order?.length) active.marshal(11 + finishTick % 60, true)
    else active.marshal(race ? race.ticks - race.grid : 0, !!race)
    active.pickup(race)
    active.diagnostics(field[0], debug)
    renderer.render(scene, camera)
  }
  return { resize, render }
}

function createField(circuit: Circuit) {
  const root = new THREE.Group()
  // Keep the native projection while lifting the lowest road above the
  // stadium floor. Equal offsets in height and depth cancel on screen.
  const offset = (circuit.course.platform === 'nes' ? 35 : 30) - circuit.imageTop
  root.position.set(0, 36, 36 + offset)
  createAtlasCourse(root, circuit)
  dressCircuit(root, circuit)
  const props = createTrackProps(root, circuit)
  const pennants = createPennants(root, circuit)
  const marshal = createMarshal(root, circuit)
  const pickup = createPickup(root, circuit)
  const trucks = circuit.startingGrid.map((_, i) => {
    const group = new THREE.Group()
    root.add(group)
    const truck = createTruck(group, i, circuit)
    // Paint the wall-mounted scenery first, then rail depth (1), then
    // trucks. Transparent decals, shadows and dust already run last.
    group.traverse(node => {
      if (node instanceof THREE.Mesh && !node.material.transparent) node.renderOrder = 2
    })
    return { group, ...truck }
  })
  const diagnostics = createOverlay(root, circuit)
  return { root, offset, circuit, props, pennants, marshal, pickup, trucks, diagnostics }
}

// Keep only the active field on the GPU, even when touring the whole catalog.
function disposeField(root: THREE.Group) {
  root.removeFromParent()
  const resources = new Set<THREE.Material | THREE.Texture | THREE.BufferGeometry>()
  root.traverse(object => {
    if (object instanceof THREE.InstancedMesh) object.dispose()
    if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Sprite) {
      resources.add(object.geometry)
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        resources.add(material)
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) resources.add(value)
      }
    }
  })
  resources.forEach(resource => resource.dispose())
}
