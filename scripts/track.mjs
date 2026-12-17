// The game selects a course by indexing separate low/high-byte pointer tables.
export function extractTrack(read) {
  const byte = (bank, addr) => read(bank, addr, 1)[0]
  const course = byte(3, 0xfb69)
  const pointer = (bank, table, stride = 8) =>
    byte(bank, table + course) + 256 * byte(bank, table + stride + course)
  const table = (address, count, stride = 3) => {
    const ptr = pointer(3, address)
    if (byte(3, ptr) !== count) throw new Error('Unexpected Fandango collision table')
    return read(3, ptr + 1, count * stride)
  }
  const hints = pointer(3, 0xfb49, 16)
  if (byte(3, hints + 60) !== 255) throw new Error('Unexpected Fandango route length')
  return {
    pickupSprites: read(3, pointer(3, 0xfaa9), 16),
    spawn: [byte(3, 0xfa71 + course), byte(3, 0xfa81 + course), 0],
    origin: [byte(2, 0x8b36 + course)],
    heights: read(2, pointer(2, 0x8b16), 32 * 19),
    // The 19th row supplies the lower samples for the 18th row of cells.
    terrain: read(2, pointer(2, 0x8b26), 16 * 18),
    interpolation: read(2, 0xa039, 32 * 8),
    horizontal: table(0xfbb4, 8),
    oblique: table(0xfbc4, 7),
    narrow: table(0xfbd4, 0),
    falling: table(0xef10, 8),
    rising: table(0xfbe4, 6, 4),
    vertical: table(0xfbf4, 1),
    quarter: table(0xfc04, 0),
    half: table(0xfc14, 0),
    gates: read(3, hints, 60)
  }
}
