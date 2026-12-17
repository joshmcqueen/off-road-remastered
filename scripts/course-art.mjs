import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { crc32, deflate } from 'node:zlib'

// Both cartridges use a 32 × 24 tile playfield. Pixels are packed as R, G, B
// from the least significant byte up, with no HUD or moving objects.
const width = 256, height = 192
const compress = promisify(deflate)

// Decode the NES nametable stream at bank 3 $B76E. Each course starts at
// PPU $20A0, five rows below the top of the screen, and ends with attributes.
function nametable(bank, address) {
  const [packed, sequence, stop, dictionary] = bank.subarray(address, address + 4)
  const map = new Uint8Array(1024)
  let dest = bank.readUInt16BE(address + 4) - 0x2000
  let source = address + 6
  const next = () => bank.readUInt8(source++)
  for (let code = next(); code !== stop; code = next()) {
    if (code === packed) {
      // A run with one common high nibble and two low nibbles per byte.
      const run = next(), count = run & 15, high = run & 0xf0
      for (let i = 0; i < count; i += 2) {
        const pair = next()
        map[dest++] = high | (pair >> 4)
        if (i + 1 < count) map[dest++] = high | (pair & 15)
      }
    } else if (code === sequence) {
      const count = next(), first = next()
      for (let i = 0; i < count; i++) map[dest++] = first + i
    } else if (code === dictionary) {
      let at = 0xb804 + next()
      while (bank.readUInt8(at) !== stop) map[dest++] = bank[at++]
    } else map[dest++] = code
  }
  if (dest !== map.length) throw new Error('Incomplete NES course nametable')
  return map
}

// NTSC colors for the background indices used by these eight courses,
// matching the JSNES player. The NES cartridge only stores palette indices.
const ntsc = {
  0x06: 0x00005f, 0x07: 0x001840, 0x0f: 0x000000, 0x12: 0xdc0e22,
  0x17: 0x0054b1, 0x20: 0xf8f8f8, 0x23: 0xff5bc5, 0x25: 0xdf49ff,
  0x27: 0x00b4f7, 0x28: 0x00e0ff, 0x2a: 0x03f42b,
}

export function nesBackground(rom, id) {
  // Index the upper half of each view directly by $8000–$FFFF CPU address.
  const bank1 = rom.subarray(16), bank3 = rom.subarray(16 + 0x10000)
  const pointer = (bank, table) => bank[table + id] | (bank[table + 8 + id] << 8)
  const map = nametable(bank3, pointer(bank3, 0xb75e))
  const tiles = pointer(bank1, 0x8844)
  const palette = Array.from(bank3.subarray(0xb73e, 0xb74e), index => ntsc[index])
  // Water and dirt overrides in bank 3 $B696.
  if (id === 1 || id === 3) palette[9] = ntsc[0x12]
  if (id === 1 || id === 3 || id === 6) palette[11] = ntsc[0x06]
  const out = new Uint32Array(width * height)
  for (let ty = 5; ty < 29; ty++) for (let tx = 0; tx < 32; tx++) {
    const attr = map[960 + (ty >> 2) * 8 + (tx >> 2)]
    const slot = (attr >> ((tx & 2) + 2 * (ty & 2))) & 3
    const tile = bank1.readUInt16LE(tiles + map[ty * 32 + tx] * 2)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const bit = 7 - x
      const value = (bank1[tile + y] >> bit & 1) | (bank1[tile + y + 8] >> bit & 1) << 1
      out[((ty - 5) * 8 + y) * width + tx * 8 + x] = palette[4 * slot + value]
    }
  }
  return out
}

// SNES bank 0 $91FE and $933F select two maps and shared 4bpp patterns.
// BG2 has priority over BG1 and index zero in each subpalette is transparent.
export function snesBackground(rom, id) {
  const word = at => rom.readUInt16LE(at)
  const loRom = (bank, address) => (bank & 15) * 0x8000 + (address & 0x7fff)
  const tiles = loRom(rom[0x13f1 + 3 * id], word(0x13ef + 3 * id))
  const bg1 = loRom(rom[0x12ba + id], word(0x129a + 2 * id))
  const bg2 = loRom(rom[0x12ea + id], word(0x12ca + 2 * id))
  const expand = n => (n & 31) * 8 + ((n & 31) >> 2)
  function color(at) {
    const c = word(at)
    return expand(c) | expand(c >> 5) << 8 | expand(c >> 10) << 16
  }
  const palette = Array.from({ length: 128 }, (_, i) => color(0x1ec7 + 2 * i))
  function pixel(entry, x, y, base = tiles) {
    const row = base + (entry & 1023) * 32 + (entry & 0x8000 ? 7 - y : y) * 2
    const bit = entry & 0x4000 ? x : 7 - x
    const value = (rom[row] >> bit & 1) | (rom[row + 1] >> bit & 1) << 1 |
      (rom[row + 16] >> bit & 1) << 2 | (rom[row + 17] >> bit & 1) << 3
    return value && (entry >> 10 & 7) * 16 + value
  }
  const out = new Uint32Array(width * height)
  for (let ty = 0; ty < 24; ty++) for (let tx = 0; tx < 32; tx++) {
    const offset = (ty * 32 + tx) * 2
    const a = word(bg1 + offset), b = word(bg2 + offset)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      out[(ty * 8 + y) * width + tx * 8 + x] = palette[pixel(b, x, y) || pixel(a, x, y)]
    }
  }
  // $00:8F14 closes the bend on Cuttoff Pass with two fixed 16×16
  // sprites. Include them in the shared map for the race and both previews.
  if (id === 8) {
    const left = rom[0x0f2a], top = rom[0x0f2b] - 15 // remove overscan
    // $00:9AE0 loads OBJ tile $180 from $04:DB00. Rows are 16 tiles apart.
    const patterns = loRom(4, 0xdb00), colors = loRom(4, 0xeb00)
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      const tile = (y >> 3) * 16 + (x >> 3)
      const ink = pixel(tile, x & 7, y & 7, patterns)
      if (ink) out[(top + y) * width + left + x] = color(colors + 2 * ink)
    }
  }
  return out
}

function u32(value) {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(value)
  return bytes
}

function chunk(type, data) {
  const bytes = Buffer.concat([Buffer.from(type), data])
  return Buffer.concat([u32(data.length), bytes, u32(crc32(bytes))])
}

async function png(pixels, level) {
  // Unfiltered 8-bit RGB. Each scanline starts with a zero filter byte.
  const raw = Buffer.alloc(height * (1 + width * 3))
  for (let i = 0; i < pixels.length; i++) raw.writeUIntLE(pixels[i], 1 + i * 3 + (i >> 8), 3)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', await compress(raw, { level })), chunk('IEND', Buffer.alloc(0)),
  ])
}

export async function extractArt(nesRom, snesRom, dir) {
  const folder = new URL('courses/', dir)
  await mkdir(folder, { recursive: true })
  async function save(name, pixels, level) {
    const target = new URL(name, folder)
    const [cached, bytes] = await Promise.all([
      readFile(target).catch(() => null), png(pixels, level),
    ])
    if (!cached?.equals(bytes)) await writeFile(target, bytes)
  }
  const jobs = []
  for (let id = 0; id < 8; id++) jobs.push(save(`nes-${id}.png`, nesBackground(nesRom, id), 6))
  for (let id = 0; id < 16; id++) jobs.push(save(`snes-${id}.png`, snesBackground(snesRom, id), 9))
  await Promise.all(jobs)
}
