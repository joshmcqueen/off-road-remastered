import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extractTrack } from './track.mjs'
import { extractPhysics } from './physics.mjs'
import { extractMusic } from './music.mjs'
import { extractEffects } from './effects.mjs'
import { extractArt } from './course-art.mjs'
import { snesHeights } from './snes-heights.mjs'
import { snesRoutes } from './snes-routes.mjs'

const root = new URL('../', import.meta.url)
const rom = await readFile(new URL("Ivan 'Ironman' Stewart's Super Off Road (USA).nes", root))
const sha = createHash('sha256').update(rom).digest('hex')
if (rom.length !== 16 + 4 * 32768 || rom.readUInt32BE() !== 0x4e45531a ||
    rom[4] !== 8 || rom[5] !== 0 || (rom[6] >> 4 | rom[7] & 0xf0) !== 7 ||
    sha !== '9df35978b97053c8209b5933d37a6879206cd0106b68b60b4f104efe755a117d') {
  throw new Error('Expected the original USA iNES cartridge image (mapper 7, four 32 KiB banks).')
}

function read(bank, address, length) {
  if (![bank, address, length].every(Number.isInteger) || bank < 0 || bank > 3 ||
      address < 0x8000 || length < 0 || address + length > 0x10000) {
    throw new RangeError(`Invalid PRG region ${bank}:${address} + ${length}`)
  }
  const offset = 16 + bank * 32768 + address - 0x8000
  return Array.from(rom.subarray(offset, offset + length))
}

if (read(3, 0xfb69, 1)[0] !== 5) throw new Error('Unexpected first course')
const snesRom = await readFile(new URL('roms/Super Off Road (USA).sfc', root))
if (createHash('sha256').update(snesRom).digest('hex') !==
    '24b687f95bb9737d223738f13c00aeaa7d697fa9e2fd50597b81d0cfa2160daa') {
  throw new Error('Expected the original USA Super Off Road SNES cartridge without a copier header.')
}
const atlas = {
  nes: Array.from({ length: 8 }, (_, i) => extractTrack(read, i)),
  snes: Array.from({ length: 16 }, (_, i) => {
    const ground = snesHeights(snesRom, i)
    return { ...ground, ...snesRoutes(snesRom, i, ground) }
  }),
}
// Bank 3 stores six decimal digits per amount, followed by two implied zeros.
// In single player, any CPU ahead subtracts three $10K units once ($91EF).
function dollars(offset) {
  return read(3, 0xe481 + offset, 6).reduce((n, digit) => n * 10 + digit, 0) * 100
}
const economy = {
  prizes: read(3, 0x9475, 4).map((offset, i) => dollars(offset) - (i ? 30_000 : 0)),
  prices: read(3, 0xec29, 5).map(end => dollars(end - 6)),
  caps: read(3, 0xec24, 5),
}
const tables = { track: atlas.nes[5], physics: extractPhysics(read), economy }
for (const table of Object.values(tables)) {
  for (const [name, values] of Object.entries(table)) {
    if (!Array.isArray(values) || !values.every(Number.isFinite)) throw new Error(`Invalid table: ${name}`)
  }
}
const dir = new URL('src/generated/', root)
await mkdir(dir, {recursive: true})
for (const [file, object] of [['tables.json', tables], ['atlas.json', atlas]]) {
  const target = new URL(file, dir)
  const data = JSON.stringify(object) + '\n'
  if (await readFile(target, 'utf8').catch(() => null) !== data) await writeFile(target, data)
}
await extractArt(rom, snesRom, dir)
await extractMusic(rom, dir)
await extractEffects(rom, dir)
console.log('Offroad Remastered • verified both local cartridges, 8 NES and 16 SNES courses, trucks and audio.')
