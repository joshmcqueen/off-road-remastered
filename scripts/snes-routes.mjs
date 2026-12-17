import { snesHeights } from './snes-heights.mjs'
import { snesXY } from '../src/snesGround.ts'

// Bank $00:8570 copies an ordered list of pairs of packed 8.8 coordinates.
// The low five bits give each gate's half extent in half-tiles ($8744).
// Bit 14 marks a CPU guide that the human player may skip ($86D2).
// Gate zero is the finish. $FD branches to an alternate path and $FE
// rejoins the main route at the supplied index ($8A49).
export function snesRoutes(rom, id, data = snesHeights(rom, id)) {
  const word = offset => rom.readUInt16LE(offset)
  const point = (u, v) => snesXY(data, u, v)
  const [sx, sy] = data.projection
  const start = word(0x57fa + 2 * id) - 0x8000
  const u = (word(start) & 0xbfe0) / 256
  const v = (word(start + 2) & 0xbfe0) / 256
  const finish = point(u, v)
  const stripe = { ...finish, rake: (finish.x - point(u, v + 1).x) / sy }
  // The terminator follows all branches. Its low byte names the last
  // main-route gate, immediately before a possible copy of gate zero.
  const entries = []
  let end = start, fork = false
  while ((word(end) >> 8) !== 0xff) {
    if (entries.length >= 64) throw new Error('Unterminated SNES race route')
    const x = word(end), y = word(end + 2)
    if ((x >> 8) === 0xfd) fork = true
    entries.push({ x, y })
    end += 4
  }
  const last = word(end) & 255
  function path(branch) {
    const result = []
    let index = 0
    for (let count = 0; count < entries.length; count++) {
      if (!entries[index]) break
      const { x, y } = entries[index]
      if ((x >> 8) === 0xfd || (x >> 8) === 0xfe) {
        index = branch || (x >> 8) === 0xfe ? y : index + 1
        continue
      }
      result.push({
        ...point((x & 0xbfe0) / 256, (y & 0xbfe0) / 256),
        halfWidth: (x & 31) * sx / 2,
        halfHeight: (y & 31) * sy / 2,
        optional: Boolean(x & 0x4000),
      })
      if (index === last) return result
      index++
    }
    throw new Error('Invalid SNES race route')
  }
  const route = path(false), alternate = fork ? path(true) : []

  // $85B3 and $862C place the front and back rows relative to the
  // finish. Alternate the lanes by race parity as on the first forward
  // appearance of this course. Cliffhanger starts facing east.
  const west = rom[0x068b + 2 * id] === 128
  const race = rom.subarray(0x216, 0x256).indexOf(id)
  const grid = Array.from({ length: 4 }, (_, i) => {
    const dx = west ? (i < 2 ? 0.5 : 3.5) : (i < 2 ? -1 : -4)
    const dy = (i ^ race) & 1 ? 0.875 : -1
    return { ...point(u + dx, v + dy), heading: west ? 0 : 96 }
  })

  // World XYZ triples identify the centers of the first 16 × 16 sprite
  // at each site. Cuttoff Pass's projection adds 16 to both Y and Z.
  function sprites(address, count) {
    return Array.from({ length: count }, (_, i) => {
      const p = address + i * 6
      return { ...point(word(p) / 256, word(p + 2) / 256), z: word(p + 4) / 2 + (id === 8 ? 16 : 0) }
    })
  }
  function spriteTable(pointer) {
    const address = word(pointer) - 0x8000
    return sprites(address + 2, word(address))
  }
  const pickups = sprites(0x46f3 + 24 * id, 4) // $C5DA
  const markers = spriteTable(0x5299 + 2 * id) // $C566
  const banners = id === 0 ? spriteTable(0x514e) : [] // $CF05, Blaster
  // $C905 places up to six hay bales per race, with unused slots at X=0.
  const hay = word(0x4984 + 2 * race) - 0x8000
  let count = 0
  while (count < 6 && word(hay + count * 6)) count++
  const bales = sprites(hay, count)
  // $8EF8 writes the starter directly to OAM. Offset to the feet and
  // subtract the 15 scanlines cropped from the top of the playfield.
  const marker = [rom[0x0f38 + 2 * id] + 8, rom[0x0f39 + 2 * id]]
  return { grid, stripe, route, alternate, pickups, markers, banners, bales, marker }
}
