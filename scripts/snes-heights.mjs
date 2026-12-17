// $00:91FE selects the projections and collision data. $00:932A copies
// the selected 44 × 44 record array to $7F:0000, three bytes per cell.
export function snesHeights(rom, id) {
  if (!Number.isInteger(id) || id < 0 || id > 15) throw new RangeError('Invalid SNES course index')
  const address = rom.readUInt16LE(0x130a + id * 2)
  const bank = rom[0x12fa + id]
  const start = bank * 0x8000 + address - 0x8000
  if (address < 0x8000 || start + 0x16b0 > rom.length) throw new Error('Invalid SNES ground table')
  const heights = [], centers = [], flags = []
  for (let i = start; i < start + 0x16b0; i += 3) {
    heights.push(rom[i])
    centers.push(rom[i + 1])
    flags.push(rom[i + 2])
  }

  // $00:969A transforms 8.8 tile coordinates to sprite positions. Keep
  // the center in playfield pixels, excluding the upper overscan margin.
  // Cuttoff Pass subtracts 32 from the interpolated height at $00:9889.
  const projection = [
    rom[0x128a + id] / 16,
    rom[0x127a + id] / 16,
    rom.readInt16LE(0x123a + id * 2) - 56,
    225 - rom.readInt16LE(0x125a + id * 2) / 16 + (id === 8 ? 16 : 0),
  ]
  return { heights, centers, flags, projection }
}
