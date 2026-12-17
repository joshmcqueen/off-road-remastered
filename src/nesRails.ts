const width = 256

// The terrain tiles sometimes draw over a railing. Repair the paint in
// native image coordinates before the bevel and shadow masks are made.
export function alignNesRails(id: string, rail: Float32Array, red: Float32Array) {
  // A single clay speck just above a straight edge can pass the NES red
  // paint test. Only shave isolated tips at a tile seam with clear space
  // above, leaving corners and details inside the walls intact.
  for (let row = 7; row < 191; row += 8) {
    for (let x = 2; x < width - 2; x++) {
      const i = row * width + x
      if (!red[i] || rail[i - 1] || rail[i + 1]) continue
      if (rail[i + width - 1] && rail[i + width] && rail[i + width + 1] &&
        !rail.subarray(i - width - 2, i - width + 3).some(Boolean)) {
        rail[i] = red[i] = 0
      }
    }
  }

  // The top row still gives the stripe boundaries, even where a rock
  // or washboard has cut into the face of a six-pixel panel.
  function restore(x: number, row: number, length: number, depth = 6) {
    const start = row * width + x
    for (let y = 0; y < depth; y++) {
      const at = start + y * width
      rail.fill(1, at, at + length)
      red.copyWithin(at, start, start + length)
    }
  }

  // A raised stone can hide most of the wall behind it. Keep a rounded
  // lip above the crest, following the example on NES Fandango.
  function crest(x: number, row: number, radius: number, rise: number) {
    const start = row * width
    for (let u = x - radius; u <= x + radius; u++) {
      const edge = 6 - rise * (1 - ((u - x) / radius) ** 2) ** 2
      for (let y = 0; y < 6; y++) {
        const i = start + u + y * width
        rail[i] = Math.max(0, Math.min(1, edge - y))
        red[i] = red[start + u] * rail[i]
      }
    }
  }

  if (id === 'sidewinder') {
    crest(111, 0, 17, 3.8)
    restore(132, 128, 36)
  } else if (id === 'big-dukes') {
    for (const x of [87, 135, 183]) crest(x, 0, 20, 3.8)
  } else if (id === 'huevos-grande') {
    restore(132, 40, 28)
    crest(91, 136, 17, 3.3)
  } else if (id === 'blaster') {
    restore(164, 88, 28)
    // The crest cuts into the first white panel of the landing.
    red.fill(0, 136 * width + 156, 136 * width + 168)
    crest(159, 136, 25, 3.7)
  } else if (id === 'hurricane-gulch') {
    restore(33, 104, 14, 5)
    // These three clusters in the clay use the same red as the rails.
    for (const [x, row, w, h] of [[228, 18, 8, 5], [39, 118, 2, 2], [79, 158, 2, 2]]) {
      for (let y = row; y < row + h; y++) {
        const i = y * width + x
        rail.fill(0, i, i + w)
        red.fill(0, i, i + w)
      }
    }
  } else if (id === 'wipeout') {
    // The upper straight drops twelve units into the dip. Its divider
    // was level across the whole span, burying the truck at the bottom.
    for (let x = 80; x < 184; x++) {
      const top = 24 + Math.min(x + .5 - 80, 183.5 - x, 48) / 4
      const color = red[x + 24 * width]
      for (let y = 24; y < top + 5; y++) {
        const i = y * width + x
        rail[i] = Math.max(0, Math.min(1, y + 1 - top))
        red[i] = rail[i] * color
      }
    }
    // Continue the white diagonal to the red panel at column 208.
    for (let step = 0; step < 6; step++) {
      const row = (120 + step) * width
      rail.fill(1, row + 202 + step, row + 208)
    }
  }
}
