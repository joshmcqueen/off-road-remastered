import atlas from './generated/atlas.json' with { type: 'json' }

// Both the stadium and Level Select use the 256 × 192 background's pixels.
// Each SNES banner starts at the center of the first of three 16px sprites.
const { banners, markers } = atlas.snes[0]
export const flagColors = [0xfff8da, 0x1681fa, 0xffba19, 0xfff8da, 0xf43d24, 0xfff8da]
export const stayHeight = 5.5

// The guy wires run out to the two rail ends flanking each opening, from
// the start straight up to the back of the stadium.
// The middle two sprite rows are only 11px apart. Open that gap a little
// so the nearer cloth clears the feet and stays of the arch behind it.
const rails = [
  { west: 83, east: 136.6, base: 133, inset: 9, shift: 0 },
  { west: 98, east: 155, base: 101.5, inset: 9.5, shift: 3 },
  { west: 103, east: 160.5, base: 88.5, inset: 7.5, shift: -3 },
  { west: 119.5, east: 174, base: 56.5, inset: 7.5, shift: 0 },
]
export const blasterSpans = banners.map(({ x, y, z }, i) => {
  const { west, east, base, inset, shift } = rails[i]
  const left = Math.max(x - 6, west + inset)
  return { left, right: x + 37, row: y - z + 7 + shift, west, east, base }
})

export const blasterMarkers = markers.map(({ x }, i) => {
  const { west, east, base } = blasterSpans[i]
  return { x: x < (west + east) / 2 ? west : east, row: base }
})

export function cableRow(row: number, t: number) {
  return row - 15 + 6 * t * (1 - t)
}
