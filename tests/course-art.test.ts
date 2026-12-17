import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { crc32, inflateSync } from 'node:zlib'

// Captured independently with JSNES and Snes9x without HUD or sprites,
// except for the fixed rail at (96,24)–(127,39) from the Cuttoff Pass grid.
// Hash the uncompressed, unfiltered RGB rows in cartridge ID order.
const references = [
  ['nes', 8, '0c2a16404219c75be18767873afd5a9e28e8e1d91dd589955decb07abd62ca51'],
  ['snes', 16, 'f6452e87e1a11dffaf70b99673a3027cdd07381ed45ffbaa9c76578d99a4c206'],
] as const

for (const [platform, count, expected] of references) {
  test(`${platform.toUpperCase()} course artwork matches all ${count} original playfields`, () => {
    const hash = createHash('sha256')
    for (let id = 0; id < count; id++) {
      const url = new URL(`../src/generated/courses/${platform}-${id}.png`, import.meta.url)
      const png = readFileSync(url)
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
      assert.equal(png.readUInt32BE(16), 256)
      assert.equal(png.readUInt32BE(20), 192)
      assert.equal(png[24], 8)
      assert.equal(png[25], 2) // RGB, no alpha
      const data = []
      for (let offset = 8; offset < png.length;) {
        const end = offset + 8 + png.readUInt32BE(offset)
        assert.equal(crc32(png.subarray(offset + 4, end)), png.readUInt32BE(end))
        if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') data.push(png.subarray(offset + 8, end))
        offset = end + 4
      }
      const raw = inflateSync(Buffer.concat(data))
      assert.equal(raw.length, 192 * (1 + 256 * 3))
      hash.update(raw)
    }
    assert.equal(hash.digest('hex'), expected)
  })
}
