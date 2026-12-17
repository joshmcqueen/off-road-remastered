// The game selects a course by indexing separate low/high-byte pointer tables.
export function extractTrack(read, course = 5) {
  if (!Number.isInteger(course) || course < 0 || course > 7) throw new RangeError('Invalid NES course')
  const byte = (bank, addr) => read(bank, addr, 1)[0]
  const pointer = (bank, table, stride = 8, index = course) =>
    byte(bank, table + index) + 256 * byte(bank, table + stride + index)
  const table = (address, fandangoCount, stride = 3) => {
    const ptr = pointer(3, address)
    const count = byte(3, ptr)
    if (course === 5 && count !== fandangoCount) throw new Error('Unexpected Fandango collision table')
    return read(3, ptr + 1, count * stride)
  }
  // The two directions have separate route records. Each list terminates
  // with $FF at a record boundary. $FF also occurs inside the Y bounds.
  const hints = pointer(3, 0xfb49, 16)
  const length = pointer(3, 0xfb49, 16, course + 1) - hints - 1
  if (length <= 0 || length % 5 || byte(3, hints + length) !== 255 || (course === 5 && length !== 60))
    throw new Error('Unexpected NES route length')

  // Heights are consecutive, with one extra row for vertical interpolation.
  // Cliffhanger ends two samples early where the routine at $A016 starts.
  // Extend its flat lower edge instead of reading instructions as elevations.
  const start = pointer(2, 0x8b16)
  const end = course === 7 ? 0xa016 : pointer(2, 0x8b16, 8, course + 1)
  const heights = read(2, start, end - start)
  if (course === 7) heights.push(heights.at(-1), heights.at(-1))
  if (heights.length % 32 || (course === 5 && heights.length !== 32 * 19))
    throw new Error('Unexpected NES height grid')
  return {
    pickupSprites: read(3, pointer(3, 0xfaa9), 16),
    // Bank 3 $B719 positions the flag marshal relative to the stripe.
    marker: [byte(3, 0xfa99 + course), byte(3, 0xfaa1 + course)],
    spawn: [byte(3, 0xfa71 + course), byte(3, 0xfa81 + course), 0],
    origin: [byte(2, 0x8b36 + course)],
    heights,
    terrain: read(2, pointer(2, 0x8b26), heights.length / 2 - 16),
    interpolation: read(2, 0xa039, 32 * 8),
    horizontal: table(0xfbb4, 8),
    oblique: table(0xfbc4, 7),
    narrow: table(0xfbd4, 0),
    falling: table(0xef10, 8),
    rising: table(0xfbe4, 6, 4),
    vertical: table(0xfbf4, 1),
    quarter: table(0xfc04, 0),
    half: table(0xfc14, 0),
    gates: read(3, hints, length)
  }
}
