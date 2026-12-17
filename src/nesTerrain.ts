import { terrainBrushes } from './terrainPaint.ts'

// The NES tiles use the same dither for flat dirt, pits and exposed rock.
// Trace the groups in the 256 × 192 background, before the water and wall
// masks. Fandango has separate world-space footprints for its suspension.
export function paintNesTerrain(ctx: CanvasRenderingContext2D, id: string) {
  let seed = 3921
  const { stone, hollow, ridge } = terrainBrushes(ctx, () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

  // Follow the lip from (x, row) to (x + dx, row + dy). Fade the ends
  // where the bank blends into the clay instead of meeting a wall.
  function bank(x: number, row: number, dx: number, dy: number) {
    ctx.save()
    ctx.translate(x, row)
    if (dy) ctx.transform(1, 0, dx / dy, 1, 0, 0)
    else ctx.rotate(-Math.PI / 2)
    ridge(dy || dx, [
      [-7, '#48161000'], [-2, '#41100d82'], [-1, '#36100a9e'],
      [0, '#ffcc86af'], [2, '#f3975469'], [12, '#df8f4800'],
    ], 5)
    ctx.restore()
  }

  function rib(x: number, row: number, length: number, shear = -.5) {
    ctx.save()
    ctx.transform(1, 0, shear, 1, x, row)
    ridge(length, [
      [-3.2, '#db782e00'], [-1.5, '#ffa65a64'], [0, '#ffd1879e'],
      [.8, '#a8472258'], [2, '#3b0e0ca4'], [3.5, '#47160c00'],
    ], 2)
    ctx.restore()
  }

  // Several of the original wheel scars sit on perfectly flat ground.
  // Keep them shallower than a jump or a rock.
  function rut(x: number, row: number, rx: number, ry: number) {
    ctx.save()
    ctx.globalAlpha = .52
    hollow(x, row, rx, ry)
    ctx.restore()
  }

  if (id === 'sidewinder') {
    bank(159, 8, -12, 24)
    bank(139, 51, -12, 24)
    bank(118, 88, -11, 22)
    bank(101, 134, -16, 34)
    for (let i = 0; i < 4; i++) rib(136 + 8 * i, 136, 32)
    stone(113, 11, 9, 5.7)
    stone(198, 36, 5.6, 4.4)
    for (const [x, row] of [[88,79], [97,82], [105,97], [202,111], [26,127], [178,153], [201,152]]) {
      stone(x, row, 5.4, 4.1)
    }
    // Staggered patches of broken stone along the outer bend.
    for (const [x, row] of [[34,36], [36,46], [29,54], [34,61], [23,61], [18,69]]) {
      stone(x, row, 3.5, 2.6)
    }
    hollow(221, 30, 9, 5.7)
    rut(44, 15, 8, 4.4)
    rut(24, 156, 6.1, 3.4)
    rut(151, 100, 5.4, 2.8)
  } else if (id === 'big-dukes') {
    for (const x of [89, 137, 185]) stone(x, 10, 8.6, 5.3)
    for (const [x, row] of [[31,50], [38,81], [213,130]]) stone(x, row, 8.8, 7.1)
    bank(75, 78, 54, 0)
    bank(54, 114, 57, 0)
    bank(72, 80, -18, 36)
    bank(128, 82, -18, 36)
  } else if (id === 'huevos-grande') {
    for (let i = 0; i < 4; i++) rib(136 + 6 * i, 46, 18)
    bank(86, 140, -14, 28)
    bank(105, 78, -12, 24)
    rut(212, 32, 8.8, 5.7)
    rut(208, 44, 5.7, 3)
    rut(188, 152, 8.4, 5.1)
  } else if (id === 'hurricane-gulch') {
    hollow(234, 24, 6, 5.2)
    for (const [x, row] of [[96,36], [24,90], [80,92], [152,90], [152,116]]) rut(x, row, 6.2, 3.2)
    for (const [x, row] of [[40,116], [80,156]]) {
      rut(x, row - 3, 5.5, 3.7)
      rut(x, row + 4, 5.6, 3.9)
    }
  } else if (id === 'wipeout') {
    // Here the washboard cuts across a diagonal lane in the other direction.
    for (let i = 0; i < 6; i++) rib(59 + i * 3.55, 100 - i * 1.8, 20, 1)
    rut(49, 55, 10, 6.3)
    for (const [x, row] of [[132,63], [148,79], [164,159]]) stone(x, row, 8.1, 5.7)
    for (const [x, row] of [[144,103], [176,103], [168,127], [200,127]]) stone(x, row, 4.1, 3.4)
  } else if (id === 'blaster') {
    bank(139, 3, -70, 140)
    bank(162, 28, -46, 92)
    bank(158, 137, -15, 30)
    for (let i = 0; i < 4; i++) rib(168 + 6 * i, 94, 26)
    for (const [x, row] of [[44,29], [65,29], [41,36], [57,36], [26,60], [18,68]]) stone(x, row, 3.3, 2.7)
    for (const [x, row] of [[58,51], [60,60], [42,59], [44,67], [74,66]]) stone(x, row, 5.5, 4.3)
  } else if (id === 'cliffhanger') {
    bank(100, 40, -10, 21)
    bank(124, 40, -10, 21)
    bank(191, 48, -40, 80)
    bank(98, 92, -13, 26)
    bank(47, 131, -11, 22)
    for (let i = 0; i < 3; i++) rib(76 + 5 * i, 152 + 4 * i, 16 - 4 * i)
  }
}
