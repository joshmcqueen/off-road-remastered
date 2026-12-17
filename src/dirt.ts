import * as THREE from 'three'
import { paintTerrain } from './terrainPaint.ts'
import { startingGrid, stripe } from './track.ts'

export interface Point { x: number, y: number }

const width = 272, height = 176, texels = 8
export function textureUV(x: number, y: number) { return [(x + 8) / width, 1 - (y - 80) / height] }

// Guide points for the worn line in the topsoil. These are paint only.
const line = [
  [130, 227], [69, 228], [34, 228], [21, 222], [24, 204],
  [37, 190], [70, 187], [90, 186], [104, 180], [114, 159],
  [112, 150], [94, 146], [46, 146], [24, 142], [26, 125],
  [40, 113], [80, 111], [191, 111], [227, 112], [239, 117],
  [232, 136], [220, 145], [196, 146], [166, 146], [151, 155],
  [141, 176], [147, 185], [185, 186], [222, 186],
  [235, 191], [232, 207], [216, 224], [188, 227]
]

function groove(shift: number, randomness: number, random: () => number) {
  const points = line.map(([x, y], i) => {
    const [ax, ay] = line[(i + line.length - 1) % line.length]
    const [bx, by] = line[(i + 1) % line.length]
    const amount = (shift + randomness * (random() - .5)) / Math.hypot(bx - ax, by - ay)
    return new THREE.Vector3(x - (by - ay) * amount, y + (bx - ax) * amount, 0)
  })
  const curve = new THREE.CatmullRomCurve3(points, true)
  const path = new Path2D()
  for (const v of curve.getPoints(500)) path.lineTo(v.x, v.y)
  path.closePath()
  return path
}

export function dirtMap(loops: Point[][]) {
  const canvas = document.createElement('canvas')
  canvas.width = width * texels
  canvas.height = height * texels
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  let seed = 0x208022
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  ctx.scale(texels, texels)
  ctx.translate(8, -80)
  ctx.fillStyle = '#86331f'
  ctx.fillRect(-8, 80, width, height)
  const stroke = (path: Path2D, color: string, w: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.stroke(path)
  }
  ctx.lineJoin = 'round'
  const centerline = groove(0, 0, random)
  // A narrow band of drier clay shows through the red topsoil. Break up
  // individual wheel marks where other trucks have crossed them.
  for (let w = 32; w > 2; w -= 2) stroke(centerline, 'rgba(226,123,72,.036)', w)
  for (let i = 0; i < 28; i++) {
    const path = groove((random() - .5) * 20, 9, random)
    stroke(path, i % 3 ? '#5e221c11' : '#eeae700f', random() * 1.25 + .12)
  }
  const tireTracks: Path2D[] = []
  for (let i = 0; i < 7; i++) {
    const dx = (random() - .5) * 15
    for (const offset of [-3.6, 3.6]) {
      const path = groove(dx + offset, 3, random)
      ctx.setLineDash([18 + dx, 7, 4, 12 - offset, 31, 15])
      stroke(path, '#59211910', 1.7)
      tireTracks.push(path)
    }
  }
  ctx.setLineDash([])
  // Packed shoulders, aggregate, and contact darkening at each wall.
  for (const loop of loops) {
    const path = new Path2D()
    for (const { x, y } of loop) path.lineTo(x, y)
    path.closePath()
    for (let w = 12; w > 1; w -= .85) stroke(path, 'rgba(63,19,7,.064)', w)
    stroke(path, '#42221359', 3.4)
  }
  for (let i = 0; i < 28000; i++) {
    const x = random() * 266, y = 87 + random() * 165
    const size = .1 + random() ** 5 * .78
    ctx.fillStyle = random() > .64 ? '#f7b37768' : '#3e131071'
    ctx.fillRect(x, y, size, size * .64)
  }

  paintTerrain(ctx, random)

  // Let worn treads run over the ridges and loose dirt around each rock.
  for (const path of tireTracks) {
    stroke(path, '#4e17140a', .86)
    ctx.setLineDash([.24, .45])
    stroke(path, '#43161219', .84)
    ctx.setLineDash([])
  }

  // The start is aligned to the direction of traffic. The slight rake
  // echoes the painted stripe on the original 8-bit course.
  ctx.save()
  ctx.transform(1, 0, stripe.rake, 1, stripe.x, stripe.y)
  ctx.fillStyle = '#fce6bf'
  ctx.fillRect(-4, -17, 8, 34)
  for (let row = -7; row < 7; row++) for (let col = 0; col < 3; col++) {
    ctx.fillStyle = (row + col) & 1 ? '#fff8df' : '#22202b'
    ctx.fillRect(col * 2.5 - 3.75, row * 2.5, 2.55, 2.55)
  }
  ctx.restore()
  ctx.strokeStyle = '#fff9dCB8'
  ctx.lineWidth = .52
  for (const { x, y } of startingGrid) {
    ctx.beginPath()
    ctx.moveTo(x - 5, y - 5)
    ctx.lineTo(x - 8, y - 5)
    ctx.lineTo(x - 8, y + 5)
    ctx.lineTo(x - 5, y + 5)
    ctx.stroke()
  }

  // Add granularity last, so paint and rubber feel embedded in the soil.
  const coarse = new Float32Array(256 * 256)
  for (let i = 0; i < coarse.length; i++) coarse[i] = random() - .5
  function noise(x: number, y: number) {
    const a = x | 0, b = y | 0
    const k = (a & 255) + 256 * (b & 255), t = x - a, u = y - b
    return (1 - u) * (coarse[k] * (1 - t) + coarse[(k + 1) & 65535] * t)
      + u * (coarse[(k + 256) & 65535] * (1 - t) + coarse[(k + 257) & 65535] * t)
  }
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = pixels.data
  for (let y = 0, p = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, p += 4) {
      // Dark, churned patches have coarse grains. The lighter packed
      // sections are smoother, especially across the broad ramp faces.
      const clay = noise(x / 69, y / 51)
      const grain = 30 * noise(x / 5, y / 4) + 48 * (random() - .5)
      const n = 35 * clay + 25 * noise(x / 21, y / 15) + grain * (1 - clay)
      data[p] += n
      data[p + 1] += n * .82
      data[p + 2] += n * .5
    }
  }
  ctx.putImageData(pixels, 0, 0)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}
