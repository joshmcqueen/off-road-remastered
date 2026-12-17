import { capture, encode, extractAudio, rate, tailEnd } from './nes-audio.mjs'

// Call ID, game key, WAV basename, bank 3 entry point and WAV + metadata hash.
// Bank 0 $F54C indexes the $DD15 table with the low bit cleared. Wall hits
// ($03) share $02. $0C/$0E point into music, $1A stops before its first note.
// No callers found for $18 and $1C, so audition both on the first pulse.
const effects = [
  [0x02, 'land', '02-landing-impact', 0xa785, '6b66a52c36890877d9d9b99a19e90de13efb4dd45d39fefb15f7d1fedc444d2b'],
  [0x04, 'cash', '04-cash', 0xa770, 'cc9729a13a17ea52f395cbabb36984fc3c93d952d6812ee8826e88d921729753'],
  [0x06, 'pickup', '06-nitro-pickup', 0xa770, '3ea1e5e08ea8b4f92f0efab240e62dc71367245a41a5bb4e100a379a1c231ab3'],
  [0x09, 'nitro', '09-nitro', 0xa785, '845b50da54c101fa46e13851beecfaed61fead20155219eb9ab4369d07846e88'],
  [0x0b, 'skid', '0b-skid', 0xa777, '121c0c395d993d3fa4be318c66067733d603437508b0b83380c9a671d63daecc'],
  [0x10, 'confirm', '10-confirm', 0xa770, '8059088f869dba588ea931aa9cd437dbf2626d4c19aa9d92c90c89ec677a860e'],
  [0x12, 'move', '12-move', 0xa770, '9f87353e233f36fc4c65475d27e86b8db4486aa9c9d31c1b359e5677745b2607'],
  [0x14, 'type', '14-type', 0xa770, 'ca80507b18a822ca66966dfff37090a136236ffcaaf1768cb82e491ebb5486eb'],
  [0x16, 'launch', '16-start', 0xa785, '95bd872184cb5bf29ee30a3aef0f2618fd131ee011090cfe934d95f06b7749b5'],
  [0x18, 'unused18', '18-unused', 0xa770, '92c2a4e17a22d06b26dd94198c0218684fdee22965b588368265bd8fe1f18300'],
  [0x1c, 'unused1c', '1c-unused', 0xa770, '6c8f88b1bdb890d44644ab25ef3cad137b9eb10916d41dc1139ba9688747dc4d'],
  [0x1e, 'lap', '1e-final-lap', 0xa717, '4d5d3fb77969d995344ae939fec0f228c3048335bdbb0cb667c75cf7b8f7a43f'],
]

async function render(rom, [id, name, base, routine]) {
  // Measure when the driver frees the two pulse channels and noise. $A717
  // starts both pulses together. $18 stays active long after it falls silent.
  let frames
  const data = await capture(rom, id, routine, id === 0x18 ? 256 : 80, (ram, _, frame) => {
    if (!ram[0x153] && !ram[0x157] && !ram[0x15f]) frames ??= frame
  })
  if (!frames) throw new Error(`Missing effect or release for ${name}`)
  const audio = data.subarray(0, tailEnd(data, 0))
  const track = { id, name, file: base + '.wav', duration: audio.length / rate, frames }
  return { track, wav: encode(audio) }
}

export function extractEffects(rom, dir) {
  return extractAudio(rom, dir, 'effects', effects, render)
}
