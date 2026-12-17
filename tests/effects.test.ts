import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import effects from '../src/generated/effects.json' with { type: 'json' }

test('effect keys preserve cartridge calls and release timing independently of WAV tails', () => {
  assert.deepEqual(effects.map(e => [e.name, e.id, e.frames]), [
    ['land', 0x02, 30], ['cash', 0x04, 30], ['pickup', 0x06, 24],
    ['nitro', 0x09, 28], ['skid', 0x0b, 9], ['confirm', 0x10, 2],
    ['move', 0x12, 2], ['type', 0x14, 2], ['launch', 0x16, 32],
    ['unused18', 0x18, 224], ['unused1c', 0x1c, 30], ['lap', 0x1e, 56],
  ])
  assert.ok(effects.find(e => e.name === 'unused18')!.duration < 1)
})

test('each effect is a distinct, audible 48 kHz mono PCM recording', async () => {
  const recordings = new Set<string>()
  for (const { file, name, duration } of effects) {
    const wav = await readFile(new URL(`../src/generated/effects/${file}`, import.meta.url))
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ')
    assert.equal(wav.readUInt16LE(20), 1) // PCM
    assert.equal(wav.readUInt16LE(22), 1)
    assert.equal(wav.readUInt32LE(24), 48000)
    assert.equal(wav.readUInt16LE(34), 16)
    assert.equal(wav.toString('ascii', 36, 40), 'data')
    const pcm = wav.subarray(44)
    assert.equal(wav.readUInt32LE(40), pcm.length)
    assert.equal(pcm.length / 2 / 48000, duration)
    recordings.add(pcm.toString('base64'))

    let peak = 0
    for (let i = 0; i < pcm.length; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)))
    assert.ok(peak > 1024 && peak < 32767, file)
    // The two-pulse bell peaks near 0.297. A single pulse only reaches 0.171.
    if (name === 'lap') assert.ok(peak > 0.25 * 32768)
  }
  assert.equal(recordings.size, effects.length)
})
