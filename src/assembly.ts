import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Collect the hard-surface parts into one draw per rigid assembly.
export function assembly() {
  const parts: THREE.BufferGeometry[] = []
  function part(color: number, geometry: THREE.BufferGeometry, x: number, y: number, z: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.translate(x, y, z)
    const colors = new Float32Array(g.getAttribute('position').count * 3)
    const tint = new THREE.Color(color)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(g)
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) {
    part(color, new THREE.BoxGeometry(w, h, d).rotateZ(angle), x, y, z)
  }
  function bar(color: number, r: number, a: number[], b: number[]) {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    const delta = to.sub(from)
    const rod = new THREE.CylinderGeometry(r, r, delta.length(), r > 0.5 ? 16 : 8)
    const mid = from.addScaledVector(delta, 0.5)
    rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()))
    part(color, rod, mid.x, mid.y, mid.z)
  }
  function geometry() {
    return mergeGeometries(parts)
  }
  return { box, bar, geometry }
}
