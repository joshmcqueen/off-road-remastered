const width = 256
const coverage = (edge: number) => Math.max(0, Math.min(1, edge))

// Fandango's banked lanes climb sooner than the flat tile art suggests.
// Match the faces of the dividers to the projected road in image pixels.
export function alignFandangoRails(rail: Float32Array, red: Float32Array) {
  // Close the two holes on the back straight. Follow the raised rock
  // crests with a continuous lip so their tops stay visible.
  for (const start of [36, 108]) {
    for (let x = start - 5; x < start + 14; x++) {
      const crest = Math.max(0, 1 - ((x - start - 4) / 9) ** 2)
      for (let y = 0; y < 6; y++) {
        const i = y * width + x
        rail[i] = coverage(6 - 3 * crest - y)
        red[i] = x >= start && x < start + 12 ? rail[i] : 0
      }
    }
  }

  // Trim the two overhangs on the upper retaining wall. Leave the
  // original vertical panel seams and the upper edge untouched.
  function trim(x: number, edge: number) {
    for (let y = Math.floor(edge); y < 54; y++) {
      const i = y * width + x
      const amount = coverage(edge - y)
      rail[i] = Math.min(rail[i], amount)
      red[i] = Math.min(red[i], amount)
    }
  }
  for (let x = 48; x < 64; x++) trim(x, 40)
  for (let x = 176; x < 208; x++) trim(x, Math.max(39, 54 - (x - 176) * .625))

  // Lift the six-pixel divider at the left approach to the central
  // hairpin. Each panel follows the lower edge of the projected wall.
  function panel(start: number, end: number, from: number, to: number, scarlet: boolean) {
    for (let x = start; x < end; x++) {
      const edge = from + (to - from) * (x - start) / (end - start)
      for (let y = 87; y < 110; y++) {
        const i = y * width + x
        rail[i] = coverage(edge - y) * coverage(y + 1 - (edge - 6))
        red[i] = scarlet ? rail[i] : 0
      }
    }
  }
  panel(36, 48, 110, 106, false)
  panel(48, 60, 106, 104, true)
  panel(60, 72, 104, 98, false)
  panel(72, 80, 98, 94, true)
  panel(80, 88, 94, 94, false)
}
