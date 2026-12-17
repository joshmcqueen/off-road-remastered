import * as THREE from 'three'
import type { Circuit } from './circuit.ts'

const width = 256, height = 192, stride = width + 1
const cache = new WeakMap<Circuit, Float32Array>()

// A bank can fold over itself in projection. Use the visible road, skipping
// the high padding cells outside its walls, and span the gaps between decks.
// Each vertex ends up at exactly its original pixel in the stadium camera.
function projectRoad(circuit: Circuit) {
  const heights = new Float32Array(stride * (height + 1)).fill(NaN)
  for (let x = 0; x <= width; x++) {
    for (let y = 0; y <= 300; y += .5) {
      if (!circuit.isDrivable(x, y)) continue
      const z = circuit.elevation(x, y)
      const row = Math.round(y - z - circuit.imageTop)
      if (row >= 0 && row <= height) heights[x + row * stride] = z
    }
  }

  function fill(start: number, count: number, step: number) {
    let prev = -1
    for (let i = 0; i < count; i++) {
      const value = heights[start + step * i]
      if (!Number.isFinite(value)) continue
      const last = prev < 0 ? value : heights[start + step * prev]
      for (let j = prev + 1; j < i; j++) {
        heights[start + step * j] = last + (value - last) * (j - prev) / (i - prev)
      }
      prev = i
    }
    if (prev >= 0) {
      for (let i = prev + 1; i < count; i++) heights[start + step * i] = heights[start + step * prev]
    }
  }
  for (let x = 0; x <= width; x++) fill(x, height + 1, stride)
  for (let row = 0; row <= height; row++) fill(row * stride, stride, 1)
  cache.set(circuit, heights)
  return heights
}

export function visualElevation(circuit: Circuit, x: number, row: number) {
  const heights = cache.get(circuit) ?? projectRoad(circuit)
  return heights[THREE.MathUtils.clamp(Math.round(x), 0, width) +
    stride * THREE.MathUtils.clamp(Math.round(row), 0, height)]
}
