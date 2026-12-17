import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

export const rate = 48000

// Execute the original mapper trampoline and sound driver from a tiny loop in
// work RAM. The normal stack would overwrite music state at $0143–$01F3.
function start(nes, id, routine) {
  nes.frame()
  const ram = nes.cpu.mem
  ram.fill(0, 0, 0x800)
  ram[0x23] = 0x80
  ram.set([
    0x78, 0xd8, 0xa2, 0x28, 0x9a, // SEI, CLD, use the game's stack at $0128
    0x20, 0x47, 0xe2,             // JSR $E247 (init APU)
    0xa9, id, 0x20, routine & 255, routine >> 8, // LDA #id, JSR cue routine
    0x4c, 0x20, 0x03              // JMP $0320
  ], 0x300)
  ram.set([
    0xa5, 0x02, 0xf0, 0xfc,       // wait until the host sets $02
    0xa2, 0x06, 0x20, 0xc8, 0xff, // bank 0 $8006 (one sound update)
    0xc6, 0x02, 0x4c, 0x20, 0x03  // acknowledge and wait again
  ], 0x320)
  nes.cpu.REG_PC = 0x300
  for (let i = 0; i < 13; i++) nes.frame() // init + 12 frames for DC settling
}

export async function capture(rom, id, routine, frames, onFrame) {
  const { NES } = await import('jsnes')
  const data = new Float32Array((frames + 1) * 803)
  let pos = 0, prev = 0, hp = 0
  const nes = new NES({
    sampleRate: rate,
    onAudioSample() {
      // Use the mixed mono DAC before JSNES's integer DC blocker, whose
      // rounding leaves a residual offset during silence.
      const raw = nes.papu.prevSampleL
      hp = hp * (1023 / 1024) + (raw - prev)
      prev = raw
      data[pos++] = hp / 32768
    }
  })
  nes.loadROM(rom)
  nes.papu.setPanning([256, 256, 256, 256, 256])
  nes.papu.sampleTimerMax = 1024 * (21477272.727272727 / 12) / rate
  start(nes, id, routine)

  const ram = nes.cpu.mem
  pos = 0
  for (let frame = 0; frame < frames; frame++) {
    const before = pos
    ram[2] = 1
    nes.frame()
    if (ram[2]) throw new Error(`Sound driver stalled on cue ${id}`)
    onFrame(ram, before, frame)
  }
  return data.subarray(0, pos)
}

export function tailEnd(data, release) {
  let tail = data.length - 1
  while (tail >= release && Math.abs(data[tail]) < 0.00005) tail--
  return Math.min(data.length, tail + 0.055 * rate)
}

export function encode(audio) {
  const wav = Buffer.alloc(44 + 2 * audio.length)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20) // PCM
  wav.writeUInt16LE(1, 22) // mono
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(wav.length - 44, 40)
  for (let i = 0; i < audio.length; i++) wav.writeInt16LE(Math.round(audio[i] * 32768), 44 + 2 * i)
  return wav
}

function checksum(wav, track) {
  return createHash('sha256').update(wav).update(JSON.stringify(track)).digest('hex')
}

// Tables begin with ID, title, basename and end with the WAV + metadata digest.
export async function extractAudio(rom, dir, kind, clips, render) {
  const folder = new URL(kind + '/', dir)
  const manifest = new URL(kind + '.json', dir)
  await mkdir(folder, { recursive: true })
  const previous = await readFile(manifest, 'utf8').catch(() => null)
  let cached
  try {
    cached = JSON.parse(previous)
  } catch {
    // Corrupt metadata is regenerated from the cartridge.
  }
  const tracks = []
  for (const [i, clip] of clips.entries()) {
    const name = clip[2], expected = clip.at(-1)
    const target = new URL(name + '.wav', folder)
    const entry = cached?.[i]
    const existing = entry && await readFile(target).catch(() => null)
    if (existing && checksum(existing, entry) === expected) {
      tracks.push(entry)
      continue
    }
    console.log(`Rendering ${name} from the local cartridge…`)
    const { track, wav } = await render(rom, clip)
    if (checksum(wav, track) !== expected) throw new Error(`Unexpected audio output for ${name}`)
    await writeFile(target, wav)
    tracks.push(track)
  }
  const data = JSON.stringify(tracks) + '\n'
  if (data !== previous) await writeFile(manifest, data)
}
