import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { nesCourses, snesCourses } from '../src/courses.ts'
import { Score, tracks } from '../src/music.ts'

// The fake decoder returns the cue ID so the tests observe which buffer starts.
function player(t: TestContext, titleReady?: Promise<void>) {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const track = tracks.find(track => track.url === url)!
    if (track.id === 0x11) await titleReady
    return new Response(Uint8Array.of(track.id))
  })
  const starts: { buffer: number, loop: boolean, loopStart: number, loopEnd: number, stopped: boolean }[] = []
  const context = {
    currentTime: 0,
    decodeAudioData: async (bytes: ArrayBuffer) => new Uint8Array(bytes)[0],
    createGain: () => ({ gain: { value: 1, setTargetAtTime() {} }, connect() {} }),
    createBufferSource: () => ({
      buffer: -1, loop: false, loopStart: 0, loopEnd: 0, stopped: false,
      connect: (level: GainNode) => level,
      start() { starts.push(this) },
      stop() { this.stopped = true },
    }),
  }
  return { score: new Score(context as unknown as AudioContext, {} as AudioNode), starts }
}

test('title music continues through setup, Level Select and the shop', async t => {
  const { score, starts } = player(t)
  score.scene('title')
  await flush()
  const setup = ['players', 'shop', 'trophies', 'country', 'flag', 'levels', 'upgrades'] as const
  for (const scene of setup) score.scene(scene)
  await flush()
  assert.deepEqual(starts.map(s => s.buffer), [0x11])
  assert.ok(starts[0].loop && !starts[0].stopped)

  score.scene('grid')
  await flush()
  assert.deepEqual(starts.map(s => s.buffer), [0x11, 0x05])
  assert.ok(starts[0].stopped)
  assert.ok(starts[1].loop && !starts[1].stopped)
})

test('every NES and SNES grid starts its selected looping theme, including cue zero', async t => {
  const { score, starts } = player(t)
  const courses = [...nesCourses, ...snesCourses]
  assert.ok(courses.some(c => c.cue === 0))
  score.scene('levels')
  await flush()
  for (const course of courses) {
    score.scene('grid', undefined, course)
    await flush()
    score.scene('race', undefined, course)
    await flush()
    assert.equal(starts.at(-1)?.buffer, course.cue, course.name)
    assert.ok(starts.at(-1)?.loop, course.name)
  }
  assert.equal(starts.length, 1 + courses.length)
  assert.ok(starts.slice(0, -1).every(s => s.stopped))
  assert.equal(starts.at(-1)?.stopped, false)
})

test('Fandango starts on the grid, continues at release and restarts on reset', async t => {
  const { score, starts } = player(t)
  score.scene('grid')
  await flush()
  const first = starts[0]
  assert.equal(first.buffer, 0x05)
  assert.ok(first.loop)
  assert.equal(Math.round(first.loopStart * 48000), 493589) // after the intro
  assert.equal(Math.round(first.loopEnd * 48000), 3456726) // before the fade
  score.scene('race')
  await flush()
  assert.equal(starts.length, 1)
  assert.ok(!first.stopped)
  score.scene('grid')
  await flush()
  assert.ok(first.stopped)
  assert.deepEqual(starts.map(s => s.buffer), [0x05, 0x05])
})

test('skipping to the grid discards a late title load', async t => {
  let release!: () => void
  const { score, starts } = player(t, new Promise<void>(resolve => { release = resolve }))
  score.scene('title')
  score.scene('grid')
  await flush()
  assert.deepEqual(starts.map(s => s.buffer), [0x05])
  release()
  await flush()
  assert.deepEqual(starts.map(s => s.buffer), [0x05])
  assert.ok(!starts[0].stopped)
})

test('finish, every national anthem, IVAN, silent points and the shop use the NES cues', async t => {
  const { score, starts } = player(t)
  for (const [country, id] of [9,12,13,14,8,11,15,10,16].entries()) {
    score.scene('finish')
    await flush()
    assert.equal(starts.at(-1)?.buffer, 19)
    score.scene('podium', country === 8 ? undefined : country)
    await flush()
    assert.equal(starts.at(-1)?.buffer, id)
    assert.equal(starts.at(-1)?.loop, false)
    const length = starts.length
    score.scene('points')
    await flush()
    assert.equal(starts.length, length)
    assert.ok(starts.at(-1)?.stopped)
    score.scene('upgrades')
    await flush()
    assert.equal(starts.at(-1)?.buffer, 17)
  }
})
