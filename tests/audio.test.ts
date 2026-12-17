import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { GameAudio } from '../src/audio.ts'
import { AudioBuffers } from '../src/audioBuffers.ts'
import { Effects, type Effect } from '../src/effects.ts'
import { pickupSites } from '../src/track.ts'
import { createRace } from '../src/race.ts'
import catalog from '../src/generated/effects.json' with { type: 'json' }

test('a failed preload retries once and playback shares the decoded buffer', async t => {
  const bank = new AudioBuffers()
  let attempts = 0
  t.mock.method(globalThis, 'fetch', async () => {
    if (++attempts === 1) return new Response(null, { status: 503 })
    return new Response(Uint8Array.of(17))
  })
  const decoded = {} as AudioBuffer
  const offline = { decodeAudioData: async () => decoded } as unknown as OfflineAudioContext
  const live = { decodeAudioData: () => assert.fail('Redundant live decode') } as unknown as AudioContext
  await assert.rejects(bank.load('title.wav', offline), /Missing sound/)
  const retry = bank.load('title.wav', offline)
  assert.equal(bank.load('title.wav', live), retry)
  assert.equal(await retry, decoded)
  assert.equal(await bank.load('title.wav', live), decoded)
  assert.equal(attempts, 2)
})

function listen(t: TestContext) {
  const audio = new GameAudio()
  const cues: Effect[] = []
  t.mock.method(audio, 'cue', (name: Effect) => { cues.push(name) })
  return { audio, cues }
}

test('only selections, movement and edits sound during setup', t => {
  const { audio, cues } = listen(t)
  audio.menu('confirm', true) // skip credits
  audio.setScene('players')
  audio.menu('confirm', true)
  audio.setScene('shop')
  audio.menu('move', false)
  audio.menu('type', false)
  audio.menu('back', false) // erase
  audio.menu('error', false)
  audio.menu('back', true) // Escape
  audio.menu('confirm', true)
  audio.setScene('country')
  audio.menu('move', false)
  audio.menu('confirm', true)
  assert.deepEqual(cues, ['confirm', 'move', 'type', 'type', 'confirm', 'move', 'confirm'])

  for (const scene of ['levels', 'upgrades'] as const) {
    cues.length = 0
    audio.setScene(scene)
    audio.menu('move', false)
    audio.menu('back', true)
    audio.menu('confirm', true)
    assert.deepEqual(cues, ['move', 'confirm'])
  }
})

test('grid release, any cash winner and the player entering the final lap sound once per race', t => {
  const { audio, cues } = listen(t)
  for (const [winner, last] of [[2, 3], [0, 4]]) {
    const race = createRace()
    race.course = { ...race.course, laps: last }
    audio.setScene('grid')
    audio.update(race, true, false)
    race.grid = 0
    audio.setScene('race')
    audio.setScene('race')
    race.trucks[1].nitros--
    race.trucks[1].hits++
    race.contacts = 6
    race.laps[1] = last
    race.pickups.collected = { site: pickupSites[0], driver: winner, kind: 'cash', amount: 10000, tick: 1 }
    for (const lap of [1, 2, last - 1, last, last, last + 1]) {
      race.ticks++
      race.laps[0] = lap
      audio.update(race, true, false)
      assert.deepEqual(cues, lap < last ? ['launch', 'cash'] : ['launch', 'cash', 'lap'])
    }
    race.pickups.collected = { site: pickupSites[1], driver: winner, kind: 'nitro', amount: 1, tick: ++race.ticks }
    audio.update(race, false, false)
    assert.equal(cues.at(-1), 'pickup')
    cues.length = 0
  }
})

test('player skids only on ground, lands once, stacks boosts and avoids wall chatter', t => {
  const { audio, cues } = listen(t)
  const race = createRace()
  race.grid = 0
  const p = race.trucks[0]
  const tick = (used = false) => { p.tick++; audio.update(race, true, used) }
  t.mock.method(Math, 'random', () => 0)
  p.facing = 32
  p.speed = 55
  p.airborne = true
  tick()
  assert.deepEqual(cues, [])
  p.airborne = false
  tick()
  p.facing = 0
  p.nitros--
  tick(true)
  p.nitros--
  tick(true)
  for (let i = 0; i < 60; i++) { p.hits++; tick() }
  p.tick += 12
  race.contacts = 3
  tick()
  assert.deepEqual(cues, ['skid', 'land', 'nitro', 'nitro', 'hit', 'hit'])
})

// A decoded buffer stands in for the effect's ROM ID.
function player(t: TestContext, ready?: Promise<void>) {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const clip = catalog.find(c => url.endsWith('/' + c.file))!
    await ready
    return new Response(Uint8Array.of(clip.id))
  })
  const starts: { buffer: number, stopped: boolean }[] = []
  const context = {
    currentTime: 0,
    decodeAudioData: async (bytes: ArrayBuffer) => new Uint8Array(bytes)[0],
    createGain: () => ({ gain: { setTargetAtTime() {} }, connect() {} }),
    createBufferSource: () => ({
      buffer: -1, stopped: false,
      connect: (level: GainNode) => level,
      start() { starts.push(this) },
      stop() { this.stopped = true },
    }),
  }
  return { effects: new Effects(context as unknown as AudioContext, {} as AudioNode), starts, context }
}

test('driver release permits rapid typing, nitro retriggers and the bell owns both pulses', async t => {
  const { effects, starts, context } = player(t)
  effects.play('type')
  await flush()
  context.currentTime = 0.01
  effects.play('type')
  await flush()
  context.currentTime = 0.04
  effects.play('type')
  effects.play('skid')
  effects.play('nitro')
  await flush()
  assert.deepEqual(starts.map(s => s.buffer), [0x14, 0x14, 0x0b, 0x09])
  effects.play('lap')
  effects.play('nitro')
  await flush()
  effects.play('skid')
  await flush()
  assert.deepEqual(starts.filter(s => !s.stopped).map(s => s.buffer), [0x1e, 0x09])
  effects.reset()
  assert.ok(starts.every(s => s.stopped))
})

test('pending effects do not leak through suspension, reset or a newer request', async t => {
  let release!: () => void
  const { effects, starts } = player(t, new Promise<void>(resolve => { release = resolve }))
  effects.play('launch')
  effects.cancelPending()
  effects.play('lap')
  effects.reset()
  effects.play('move')
  effects.play('confirm')
  release()
  await flush()
  assert.deepEqual(starts.map(s => s.buffer), [0x10])
})
