import * as THREE from 'three'
import { paintBanks } from './bankPaint.ts'
import { paintBleachers } from './bleachers.ts'
import type { Circuit } from './circuit.ts'
import { alignFandangoRails } from './fandangoRails.ts'
import { alignNesRails } from './nesRails.ts'
import { paintNesTerrain } from './nesTerrain.ts'
import { paintTerrain } from './terrainPaint.ts'
import { starterFace } from './trackProps.ts'
import { paintSignBases, paintSigns } from './trackSigns.ts'
import { visualElevation } from './visualElevation.ts'

const width = 256, height = 192, size = width * height
const scale = 5, stride = width * scale
const clamp = (n: number) => Math.max(0, Math.min(1, n))

// Values describe the light on the surface, from the base of a pit to a
// sunlit jump. Keep the original contours, but share the same clay palette.
const clay = new Map([
  [0x390800, 60], [0x521000, 86], [0x6b2108, 117], [0x7b3918, 151],
  [0x945229, 172], [0xad6b42, 193], [0xc68c5a, 218], [0xdead7b, 241],
  [0xb15400, 165], [0x5f0000, 105], [0x401800, 75], [0x000000, 43], [0xf7b400, 242],
])
// Cuttoff Pass uses the sprite palette for the bend above the center island.
const scarlet = new Set([0x840000, 0xb51810, 0xde4239, 0x731818, 0x9c2929, 0xc63131, 0xde4242])
const ivory = new Set([0x5a5a6b, 0x7b8484, 0xadb5ad, 0xefefce, 0xf8f8f8, 0x8c8c8c, 0xb5b5b5, 0xdedede])
const lake = new Set([0x6b94bd, 0x6b7ba5, 0x636b8c, 0x636373, 0x635252, 0x4a3942, 0x392929, 0x220edc])

function smooth(src: Float32Array) {
  const out = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    const l = i % width ? -1 : 0, r = i % width === width - 1 ? 0 : 1
    const t = i >= width ? i - width : i, b = i + width < size ? i + width : i
    out[i] = (src[t + l] + 2 * src[t] + src[t + r] +
      2 * src[i + l] + 4 * src[i] + 2 * src[i + r] +
      src[b + l] + 2 * src[b] + src[b + r]) / 16
  }
  return out
}

// Red clay flecks and red rails share a palette entry on NES. A run of
// contiguous paint distinguishes them, even on the diagonal wall tiles.
function nesRail(rgb: Uint32Array, i: number) {
  const x = i % width
  let count = 0
  for (let j = i - width; j <= i + width; j += width) {
    if (j < 0 || j >= size) continue
    for (let k = Math.max(j - x, j - 1); k <= Math.min(j - x + width - 1, j + 1); k++) {
      if (rgb[k] === 0x5f0000 || rgb[k] === 0xf8f8f8) count++
    }
  }
  return count >= 6
}

// Join broken strokes and mark solid edges where a jump hides the rail.
// These spans are on the closed side of the corresponding contact paths.
function endcaps(id: string, rail: Float32Array, red: Float32Array) {
  function panel(color: number, ...points: number[]) {
    for (let k = 2; k < points.length; k += 2) {
      const x = points[k - 2], y = points[k - 1]
      const dx = points[k] - x, dy = points[k + 1] - y
      const steps = Math.max(Math.abs(dx), Math.abs(dy))
      for (let n = 0; n <= steps; n++) {
        const at = Math.round(x + dx * n / steps) + width * Math.round(y + dy * n / steps)
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
          if (u * u + v * v > 5) continue
          const i = at + u + v * width
          red[i] = color
          rail[i] = 1
        }
      }
    }
  }
  if (id === 'blaster') {
    // Four clay flecks on the jump crests share the red paint index.
    for (const y of [29, 61, 77, 109]) {
      const x = 169.5 - y / 2
      for (let row = y - 2; row <= y + 2; row++) {
        const i = row * width + x
        rail.fill(0, i - 2, i + 3)
        red.fill(0, i - 2, i + 3)
      }
    }
    panel(0, 31,74, 25,81, 25,84, 32,90)
    for (const y of [26, 122]) panel(0, 205,y, 205,y+3, 199,y+15)
    // Trace the banks alongside the diagonal jump, leaving all crossings open.
    panel(1, 110,42, 115,37, 122,26)
    panel(0, 122,26, 130,11)
    panel(1, 130,11, 134,4, 142,2)
    panel(0, 142,2, 155,2)
    panel(1, 155,2, 166,2)
    panel(0, 97,74, 97,78, 91,89)
    panel(0, 71,123, 64,138)
    panel(1, 64,138, 62,146, 63,154, 67,161)
    panel(0, 67,161, 76,170, 82,170)
    panel(1, 172,42, 169,38, 173,27)
    panel(0, 173,27, 178,26)
    panel(0, 155,74, 150,74, 143,85, 145,90)
    panel(0, 132,122, 125,122, 120,131, 122,137)
  } else if (id === 'snes-blaster') {
    // The washboard cuts through the lower two rows of the striped rail.
    const start = 103 * width + 168
    for (const i of [start + width, start + width * 2]) {
      rail.fill(1, i, i + 38)
      red.copyWithin(i, start, start + 38)
    }
    panel(0, 42,90, 38,95, 38,99, 41,102)
    panel(0, 205,46, 199,58)
    panel(0, 194,137, 185,154, 173,154)
    panel(1, 161,154, 170,154)
    // The turn behind the starter and the far jump have solid outer
    // limits even where the background shows only dirt.
    for (let y = 184; y < 189; y++) {
      for (let x = 0; x < 96; x += 12) {
        const i = y * width + x
        rail.fill(1, i, i + 12)
        red.fill(x % 24 ? 0 : 1, i, i + 12)
      }
    }
    panel(1, 119,57, 122,52, 110,50, 108,46)
    panel(0, 108,46, 115,31)
    panel(1, 115,31, 120,21, 130,20)
    panel(0, 130,20, 144,16)
    panel(1, 144,16, 160,20, 166,20)
    panel(1, 102,90, 99,97, 92,103)
    panel(0, 137,134, 129,149, 129,154)
    panel(0, 159,103, 156,97, 160,90)
    panel(1, 175,57, 175,52, 181,46)
  } else if (id === 'snes-hurricane-gulch') {
    // The climb beside the starting grid begins after the back row.
    // Keep the bottom rail alongside the road up to the crest.
    for (let x = 136; x < 170; x++) {
      const top = Math.max(168, Math.min(186, 184 - (x - 148) * .75))
      const oldTop = Math.max(168, 185 - (x - 136))
      const color = red[x + oldTop * width]
      for (let y = 168; y < 191; y++) {
        const i = y * width + x
        rail[i] = clamp(Math.min(y + 1 - top, top + 5 - y))
        red[i] = rail[i] * color
      }
    }
  } else if (id === 'snes-huevos-grande') {
    // The ridge leaves just one row of white paint above the right bank.
    // Carry the panel down the slope to meet the red stripe on both sides.
    panel(1, 188,87, 192,88)
    panel(1, 202,90, 208,90)
    panel(0, 194,88, 201,89)
  } else if (id === 'snes-leapin-lizards') {
    panel(0, 15,60, 15,65, 18,68)
  } else if (id === 'snes-volcano-valley') {
    // The two red ends above the volcano belong to one continuous divider.
    panel(0, 114,28, 126,28)
    panel(1, 126,28, 138,28)
    panel(0, 138,28, 151,28)
  }
}

// The timing gate gives us a search window. Find the actual alternating
// light/dark rows within it, so the checks meet both rails exactly.
function finish(rgb: Uint32Array, circuit: Circuit) {
  const { x, y } = circuit.stripe, nes = circuit.course.platform === 'nes'
  const center = y - circuit.elevation(x, y) - circuit.imageTop
  const dark = nes ? 0 : 0x390800
  let top = 0, bottom = 0, sum = 0
  for (let row = Math.round(center) - 20; row < Math.min(height, center + 20); row++) {
    const start = Math.round(x - (row - center) * .5) - 7
    let black = 0, white = 0, left = width, right = 0
    for (let col = start; col < start + 15; col++) {
      const pixel = rgb[row * width + col]
      if (pixel === dark) black++
      // The top few checks sit in the shadow of the rail on SNES.
      else if (ivory.has(pixel)) white++
      else continue
      left = Math.min(col, left)
      right = col
    }
    if (black >= 2 && white >= 2 && right - left < 10) {
      if (!bottom) top = row
      bottom = row + 1
      sum += (left + right + 1) * .5 + (row + .5) * .5
    } else if (bottom) break
  }
  return { top, bottom, intercept: sum / Math.max(1, bottom - top), half: nes ? 4 : 3 }
}

function layers(data: Uint8ClampedArray, circuit: Circuit) {
  const nes = circuit.course.platform === 'nes'
  const rgb = new Uint32Array(size)
  const soil = new Float32Array(size), water = new Float32Array(size)
  const rail = new Float32Array(size), red = new Float32Array(size)
  for (let i = 0; i < size; i++) rgb[i] = data[4 * i] << 16 | data[4 * i + 1] << 8 | data[4 * i + 2]
  const gate = finish(rgb, circuit)
  for (let i = 0; i < size; i++) {
    const row = Math.floor(i / width)
    if (row >= gate.top && row < gate.bottom &&
      Math.abs(i % width + .5 + (row + .5) * .5 - gate.intercept) < gate.half + 1) {
      soil[i] = 130
      continue
    }
    const c = rgb[i]
    soil[i] = clay.get(c) ?? 104
    if (scarlet.has(c) || (nes && c === 0x5f0000 && nesRail(rgb, i))) red[i] = rail[i] = 1
    else if (ivory.has(c)) rail[i] = 1
    else if (lake.has(c)) water[i] = 1
  }
  endcaps(circuit.course.id, rail, red)
  if (circuit.classic) alignFandangoRails(rail, red)
  else if (nes) alignNesRails(circuit.course.id, rail, red)

  // Replace the baked ladder with solid backing for the steel rungs.
  const { x, row, drop } = starterFace(circuit)
  for (let y = row + (nes ? 3 : 2); y < row + drop; y++) {
    const start = y * width + x - (nes ? 9 : 3), end = start + (nes ? 16 : 6)
    rail.fill(1, start, end)
    red.fill(nes ? 1 : 0, start, end)
  }
  // The NES art approximates gradients by alternating bright and dark dots.
  const diffuse = smooth(soil)
  for (let i = 0; i < size; i++) soil[i] += (diffuse[i] - soil[i]) * (nes ? .88 : .48)
  if (nes && !circuit.classic) {
    const soft = smooth(diffuse)
    for (let i = 0; i < size; i++) soil[i] += (soft[i] - soil[i]) * .54
  }
  const wall = smooth(rail), shade = smooth(smooth(wall))
  // Measure down broad retaining walls to darken their lower panels.
  // Narrow upright rails have open ground beside them on at least one side.
  const face = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    soil[i] -= 49 * shade[Math.max(0, i - width)] + 23 * shade[i]
    if (!circuit.classic && i % width >= 3 && i % width < width - 3 &&
      rail[i] && rail[i - 3] && rail[i + 3]) face[i] = i < width ? 1 : face[i - width] + 1
  }
  const pond = smooth(water)
  return { soil, wall, stripe: smooth(red), face: smooth(smooth(face)), pond: nes ? smooth(pond) : pond, gate }
}

function sample(field: Float32Array, i: number, x: number, y: number) {
  return (field[i] * (1 - x) + field[i + 1] * x) * (1 - y) +
    (field[i + width] * (1 - x) + field[i + width + 1] * x) * y
}

// Build one repeatable swatch of clumps, grit and fine dust. The different
// horizontal and vertical scales follow the stadium's foreshortening.
function grain() {
  const tile = new Float32Array(width * width)
  let seed = 49561
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) - .5
  for (const [dx, dy, strength] of [[32, 16, 23], [8, 4, 22], [4, 2, 20]]) {
    const cells = Float32Array.from(tile, random)
    for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
      const u = x / dx, v = y / dy
      tile[x + y * width] += strength * sample(cells, Math.floor(u) + Math.floor(v) * width, u % 1, v % 1)
    }
  }
  for (let i = 0; i < tile.length; i++) {
    tile[i] += random() * 32
    if (random() > .495) {
      tile[i] += 54
      tile[i + 1] += 38
      tile[i + width] -= 31
    }
  }
  return tile
}
const dust = grain()

// Lay overlapping tire marks in the clay. A neutral gray layer lets the
// material masks occlude them under water, checker paint and concrete.
function tireWear(ctx: CanvasRenderingContext2D, circuit: Circuit) {
  const path = circuit.line.filter((_, i) => i % 4 === 0)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.save()
  ctx.scale(scale, scale)
  if (circuit.classic) paintBanks(ctx)
  for (let j = 0; j < 14; j++) {
    const offset = j ? (j % 7 - 3) * 2 : 0
    const points = path.map(({ x, y }, i) => {
      const a = path[(i + path.length - 1) % path.length], b = path[(i + 1) % path.length]
      const dx = b.x - a.x, dy = b.y - a.y
      const amount = (offset + Math.sin(i * 1.7 + j * 2) * 2) / Math.max(1, Math.hypot(dx, dy))
      return new THREE.Vector3(x - dy * amount, y + dx * amount - circuit.elevation(x, y) - circuit.imageTop, 0)
    })
    ctx.beginPath()
    for (const p of new THREE.CatmullRomCurve3(points, true).getPoints(400)) ctx.lineTo(p.x, p.y)
    ctx.closePath()
    ctx.lineWidth = j ? .5 + j % 3 * .3 : 17
    ctx.strokeStyle = j % 3 ? '#00000017' : '#ffffff12'
    if (j > 7) ctx.setLineDash([13 + j, 5, 3, 21 - j])
    ctx.stroke()
    if (j > 9) {
      ctx.lineWidth = 1.6
      ctx.strokeStyle = '#0000000e'
      ctx.setLineDash([.4, .7])
      ctx.stroke()
    }
  }
  ctx.restore()
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data
}

function nesTerrain(ctx: CanvasRenderingContext2D, circuit: Circuit) {
  const top = 80
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.save()
  ctx.scale(scale, scale)
  if (circuit.classic) {
    // The suspension samples Fandango's stones and washboard in world
    // XY. Project them onto the visible deck. Other maps use image rows.
    ctx.translate(0, -top)
    let seed = 42
    paintTerrain(ctx, () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296))
  } else paintNesTerrain(ctx, circuit.course.id)
  ctx.strokeStyle = '#fff4d7a8'
  ctx.lineWidth = .5
  for (const { x, y: depth } of circuit.startingGrid) {
    const y = circuit.classic ? depth : depth - circuit.imageTop - circuit.elevation(x, depth)
    ctx.beginPath()
    ctx.moveTo(x - 5, y - 4.5)
    ctx.lineTo(x - 7.5, y - 4.5)
    ctx.lineTo(x - 7.5, y + 4.5)
    ctx.lineTo(x - 5, y + 4.5)
    ctx.stroke()
  }
  ctx.restore()
  const paint = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data
  if (!circuit.classic) return { paint }
  const shift = new Float32Array(size), road = new Float32Array(size)
  for (let row = 0; row < height; row++) for (let x = 0; x < width; x++) {
    const i = row * width + x
    const y = row + circuit.imageTop + visualElevation(circuit, x, row)
    shift[i] = (y - row - top) * scale
    road[i] = circuit.isDrivable(x, y) ? 1 : 0
  }
  return { paint, shift, road: smooth(smooth(road)) }
}

export function paintTrack(image: HTMLImageElement, circuit: Circuit) {
  const canvas = document.createElement('canvas')
  canvas.width = stride
  canvas.height = height * scale
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0)
  paintSignBases(ctx, circuit.course.id)
  const src = ctx.getImageData(0, 0, width, height).data
  const { soil, wall, stripe, face, pond, gate } = layers(src, circuit)
  const wear = tireWear(ctx, circuit)
  const terrain = circuit.course.platform === 'nes' ? nesTerrain(ctx, circuit) : undefined
  const output = ctx.createImageData(canvas.width, canvas.height)
  const pixels = output.data
  const mask = new Uint8Array(canvas.width * canvas.height)
  for (let y = 0; y < canvas.height; y++) {
    const v = Math.max(0, Math.min(height - 1.001, (y + .5) / scale - .5))
    const row = Math.floor(v) * width, fy = v % 1
    for (let x = 0; x < stride; x++) {
      const u = Math.max(0, Math.min(width - 1.001, (x + .5) / scale - .5))
      const i = row + Math.floor(u), fx = u % 1, p = 4 * (x + y * stride)
      const d = (x & 255) | ((y & 255) << 8)
      const fleck = dust[d]
      // Slightly erode the clay edges without perturbing any painted line.
      const sx = clamp(fx + .008 * dust[d ^ 0x8080]), sy = clamp(fy + .008 * dust[d ^ 0x4040])
      const light = sample(soil, i, sx, sy) + fleck + wear[p] - 128
      let r = light, g = light * .69 - 36, b = light * .39 - 19
      if (terrain) {
        const offset = terrain.shift ? Math.round(sample(terrain.shift, i, fx, fy)) : 0
        const q = p + offset * stride * 4
        if (terrain.paint[q + 3]) {
          const alpha = terrain.paint[q + 3] / 255 * (terrain.road ? sample(terrain.road, i, fx, fy) : 1)
          const grit = fleck * .67 + wear[p] - 128
          r += (terrain.paint[q] + grit - r) * alpha
          g += (terrain.paint[q + 1] + grit * .69 - g) * alpha
          b += (terrain.paint[q + 2] + grit * .39 - b) * alpha
        }
      }
      const depth = sample(pond, i, fx, fy)
      const wet = clamp((depth - .34) * 8)
      if (wet) {
        // Broken glints along the wave crests. The far bank casts a
        // shadow and the nearer, sunlit edge picks up a pale reflection.
        const far = row ? sample(pond, i - width, fx, fy) : depth
        const near = row + width * 2 < size ? sample(pond, i + width, fx, fy) : depth
        const wave = Math.sin(3.1 * v + .54 * Math.sin(.64 * u + .4 * v) + Math.sin(.22 * u - v))
        const chop = dust[((x >> 2) & 255) | ((y & 255) << 8)]
        const glint = clamp((wave - .84) * 6) * clamp((chop + 5) / 25)
        const ripple = chop * .48 + fleck * .09 + 6 * wave + 68 * glint
          + (far - near) * 46 + (depth - 1) * 64
        r += (66 + ripple - r) * wet
        g += (136 + ripple - g) * wet
        b += (179 + ripple * .85 - b) * wet
      }
      if (v + .5 >= gate.top && v + .5 < gate.bottom) {
        const offset = u + .5 + (v + .5) * .5 - gate.intercept
        if (Math.abs(offset) < gate.half) {
          const dark = (Math.floor((v + .5 - gate.top) / (gate.half * .8)) + (offset > 0 ? 1 : 0)) & 1
          r = (dark ? 29 : 255) + fleck * .22
          g = dark ? r : r - 7
          b = dark ? r + 8 : r - 27
        }
      }

      // Smooth the silhouette and the alternating panels independently.
      // Steep coverage ramps leave only one texel of antialiasing.
      const coverage = sample(wall, i, fx, fy)
      const paint = clamp((coverage - .44) * 9)
      if (paint >= .5) mask[p / 4] = 1
      if (paint) {
        const red = clamp((sample(stripe, i, fx, fy) / coverage - .44) * 9)
        const below = row + width * 2 < size ? sample(wall, i + width, fx, fy) : coverage
        const above = row ? sample(wall, i - width, fx, fy) : coverage
        const bevel = below - above
        let shade = 64 * bevel + fleck * .23 + (bevel > .4 ? 18 : bevel < -.4 ? -40 : -4)
          - (bevel < -.55 && coverage < .63 ? 28 : 0)
        // The raised back straight has a tall retaining wall below its lip.
        if (circuit.classic && v >= 36 && v < 65) {
          const depth = clamp((v - 36) * 2) * clamp((65 - v) / 6)
          const inset = clamp(Math.min(u - 65, 204 - u) / 18)
          const seam = 4 * red * (1 - red)
          shade -= depth * inset * (26 + 1.5 * (v - 36) + 24 * seam)
        } else {
          const drop = sample(face, i, fx, fy)
          shade -= clamp((drop - 5) * .36) * (15 + Math.min(drop, 28) * 1.45 + 80 * red * (1 - red))
        }
        r += (227 - red * 32 + shade - r) * paint
        g += (211 - red * 184 + shade - g) * paint
        b += (191 - red * 172 + shade - b) * paint
      }
      pixels[p] = r
      pixels[p + 1] = g
      pixels[p + 2] = b
      pixels[p + 3] = 255
    }
  }
  ctx.putImageData(output, 0, 0)
  ctx.scale(scale, scale)
  paintSigns(ctx, circuit.course.id)
  paintBleachers(ctx, circuit.course.id)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return { texture, mask, scale }
}
