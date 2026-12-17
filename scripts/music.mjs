import { capture, encode, extractAudio, rate, tailEnd } from './nes-audio.mjs'

// Song ID, title, WAV basename, intro (or one-shot length), loop length in
// sequencer ticks, SHA-256 of the reference WAV followed by its JSON metadata.
// $12 only stops playback. Keep the approved listening order.
const songs = [
  [0x11, 'Title & Menus', '01-title', 32, 1024, '73f592d9d9d78864085b6636b17fad1c83029718720e61293316b37a57c9d991'],
  [0x10, 'Qualifying', '02-qualifying', 92, 0, 'd638365c857f1234be5abf50de73faf6d1f919498467d862dea94ba3015d4310'],
  [0x05, 'Fandango', '03-fandango', 256, 768, '9d04cec8b3aa41e6f833bda6dc9ce98f3915155947030dfff0010ee935eb422d'],
  [0x00, 'Sidewinder', '04-sidewinder', 0, 768, '0c342fdb4f40a383b7bff35c8a61a48c62c9cb2da7517eec0694bedf25d7b51c'],
  [0x01, 'Huevos Grande', '05-huevos-grande', 0, 384, '88fc1bc5e2f59d73b46e8fff79b367b972e9b04ada62a42ee0365000de0fb2fd'],
  [0x02, 'Big Dukes', '06-big-dukes', 0, 512, 'cd172791c0c00860684913489375c5c640f29a1dae280c6a0901002e7fd0a8e5'],
  [0x03, 'Hurricane Gulch', '07-hurricane-gulch', 0, 512, 'f829218a5c19a495a139e0a91c754c072c3c19f4fcca9ee0d61e0a071e820cff'],
  [0x04, 'Wipeout', '08-wipeout', 0, 768, '10cc7e540d368c6765704b8587264cebcb033290381ebd857f0540ed3391d362'],
  [0x06, 'Blaster', '09-blaster', 0, 768, 'b4f2374f81501324605a21111fb79ee4aedda7e48bb788ffead8f3af650dfc50'],
  [0x07, 'Cliffhanger', '10-cliffhanger', 0, 1152, 'd6ca1377ebd012b5a05ecb89c42e751045fe24032d51d776e4edfb2c42cf6e00'],
  [0x13, 'Race Finish', '11-finish', 44, 0, 'c9d3ef9dd23feefdd2a3266044b3bb729f581dc9a018e4115e4d6f6a47d99e55'],
  [0x08, 'USA', '12-victory-usa', 78, 0, 'a0ae4c2722e35c30f5d16ae16d78ade64699d0689673bfc724fc8bedc3737873'],
  [0x09, 'Italy', '13-victory-italy', 88, 0, '0dd0a4593706505da400039844e30d633ea3c3a654bdba5ac6b346462bc5f93f'],
  [0x0a, 'Germany', '14-victory-germany', 80, 0, 'fd687720783299d8f6fac84b7ec74c8b58b697f6005b7cbae323b33749e52cb4'],
  [0x0b, 'Britain', '15-victory-britain', 88, 0, '8ede0df9f559ff09eb55d8e6aa6f225da0c45157e0fb0ba59b5eb43a48d786c0'],
  [0x0c, 'France', '16-victory-france', 68, 0, 'a787c4e7a38b9072198d9890e31df8df6cf81e7af68cb602f26a91e287fa0a58'],
  [0x0d, 'Japan', '17-victory-japan', 64, 0, '090a6ab07c5e52452b4661312005cd564f1c7c5d53ee757d40307e4754c4d13f'],
  [0x0e, 'Canada', '18-victory-canada', 120, 0, '8091af4bf260881e59498daae8347359793808a1a46d46439bf664a36189258d'],
  [0x0f, 'Australia', '19-victory-australia', 88, 0, '6f3f09878025bf6426e3221af70073ad76997f9faf58d1ebb667b048ec7e484b']
]

async function render(rom, [id, title, name, intro, repeat]) {
  const tempo = rom[16 + 0xf2f7 - 0x8000 + id]
  const ticks = intro + 2 * repeat
  const frames = Math.ceil(256 * (ticks + 1) / tempo) + (repeat ? 120 : 30)
  // The 8-bit tempo accumulator carries across repeats. Record actual sample
  // boundaries instead of assuming each pass lasts the same number of frames.
  const starts = []
  const data = await capture(rom, id, 0xa769, frames, (ram, before) => {
    if (ram[0x7c] !== tempo) throw new Error(`Unexpected tempo on ${name}`)
    if (ram[0x7b] < tempo) starts.push(before)
  })
  const from = starts[0], fade = starts[ticks]
  let until
  if (repeat) {
    until = fade + 2 * rate
    for (let i = fade; i < until; i++) {
      data[i] *= (1 + Math.cos(Math.PI * (i - fade) / (until - fade - 1))) / 2
    }
  } else {
    until = tailEnd(data, fade)
  }
  const audio = data.subarray(from, until)
  const loop = repeat ? [0, 1, 2].map(i => (starts[intro + i * repeat] - from) / rate) : null
  const energy = Array(288).fill(0)
  for (let i = 0; i < audio.length; i++) {
    energy[Math.floor(i * energy.length / audio.length)] += audio[i] ** 2
  }
  const env = energy.map(e => Math.round(100 * Math.sqrt(Math.sqrt(e * energy.length / audio.length))))
  const track = { id, title, file: name + '.wav', duration: audio.length / rate, loop, env }
  return { track, wav: encode(audio) }
}

export function extractMusic(rom, dir) {
  return extractAudio(rom, dir, 'music', songs, render)
}
