import * as THREE from 'three'
import { createCourse, elevation } from './course.ts'
import { createTruck } from './truck.ts'
import { createStadium } from './stadium.ts'
import { createMarshal, createPickup } from './trackside.ts'
import { createPennants } from './pennants.ts'
import { contactPaths, startingGrid } from './track.ts'
import type { Race } from './race.ts'
import type { State } from './types.ts'

function createOverlay(parent: THREE.Group) {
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
  // A unit of NES y or NES height projects to exactly one vertical unit.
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
  createCourse(map)
  const pennants = createPennants(map)
  // The selector shares the course, markers and lights, but no race objects.
  const previewLayer = 1
  scene.traverse(object => object.layers.enable(previewLayer))
  createStadium(map)
  const marshal = createMarshal(map)
  const pickup = createPickup(map)
  const trucks = startingGrid.map((_, i) => {
    const group = new THREE.Group()
    map.add(group)
    return {group, ...createTruck(group, i)}
  })
  const diagnostics = createOverlay(map)
  let flightCeiling: number

  function resize() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    const aspect = w / h
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, 2250 / w))
    renderer.setSize(w, h, false)
    // Keep both ends of the circuit on screen. Slightly wider framing mimics
    // the stretch of the reference and uses the extra room on wide displays.
    const viewH = Math.max(222, 272 / aspect)
    const viewW = Math.max(272, viewH * aspect / 1.16)
    camera.left = -viewW / 2
    camera.right = viewW / 2
    camera.top = viewH / 2
    camera.bottom = -viewH / 2
    const centerY = 125 - viewH * .025
    const center = centerY * Math.SQRT2
    // In projected course units (y - z), reserve the HUD's 4.4 em and
    // the silhouette above the wheelbase, including pitch during a jump.
    flightCeiling = centerY - viewH / 2 + 4.4 * Math.min(.02, .0152 * aspect) * viewH + 11
    camera.position.set(128, 440, center + 440)
    camera.lookAt(128, 0, center)
    camera.updateProjectionMatrix()
  }
  resize()

  let thumbnail: HTMLCanvasElement | undefined
  function preview(): HTMLCanvasElement {
    if (thumbnail) return thumbnail
    // Use a separate camera and framebuffer so opening Level Select mid-race
    // never moves the live camera, redraws the trucks or resizes their canvas.
    const view = new THREE.OrthographicCamera(-134, 134, 104, -104, 1, 1200)
    const center = 128 * Math.SQRT2
    view.position.set(131, 440, center + 440)
    view.lookAt(131, 0, center)
    view.layers.set(previewLayer)
    const width = 1200, height = 616
    const target = new THREE.WebGLRenderTarget(width, height, { colorSpace: THREE.SRGBColorSpace, samples: 4 })
    const pixels = new Uint8Array(width * height * 4)
    const previous = renderer.getRenderTarget(), planes = renderer.clippingPlanes, alpha = renderer.getClearAlpha()
    try {
      renderer.setRenderTarget(target)
      renderer.setClearAlpha(0)
      // Trim the buried sections of retaining walls at the stadium floor.
      renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -20 * Math.SQRT2)]
      renderer.render(scene, view)
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.setClearAlpha(alpha)
      renderer.clippingPlanes = planes
      target.dispose()
    }
    const image = new ImageData(width, height)
    // WebGL rows run from bottom to top.
    for (let y = 0; y < height; y++) {
      const start = (height - 1 - y) * width * 4
      image.data.set(pixels.subarray(start, start + width * 4), y * width * 4)
    }
    thumbnail = document.createElement('canvas')
    thumbnail.width = width
    thumbnail.height = height
    thumbnail.getContext('2d')!.putImageData(image, 0, 0)
    return thumbnail
  }

  function render(s: Race | State, dt: number, debug: boolean, finishTick = 0) {
    // The solo replay fixture supplies only the original player's State.
    const racing = 'trucks' in s
    const field = racing ? s.trucks : [s]
    pennants(field, dt)
    trucks.forEach(({group, update}, i) => {
      group.visible = i < field.length
      if (group.visible) update(field[i], dt, flightCeiling)
    })
    if (racing && s.order?.length) marshal(11 + finishTick % 60, true)
    else marshal(racing ? s.ticks - s.grid : 0, racing)
    pickup(racing ? s : undefined)
    diagnostics(field[0], debug)
    renderer.render(scene, camera)
  }
  return { resize, render, preview }
}
