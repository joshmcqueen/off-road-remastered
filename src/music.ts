import { originalCourses, type Course } from './courses.ts'
import catalog from './generated/music.json' with { type: 'json' }
import { countries, type Card } from './setup.ts'

export type Scene = Card | 'grid' | 'race'
export const tracks = catalog.map(track => ({
  ...track,
  url: new URL(`./generated/music/${track.file}`, import.meta.url).href,
}))
export type Track = typeof tracks[number]

const menu = tracks.find(t => t.id === 0x11)!
const qualifying = tracks.find(t => t.id === 0x10)!

/** Game music shares the game's clock. The jukebox uses its own media element. */
export class Score {
  private buffers = new Map<Track, Promise<AudioBuffer>>()
  private current?: Track
  private playing?: { source: AudioBufferSourceNode, gain: AudioParam }
  private generation = 0

  private readonly context: AudioContext
  private readonly output: AudioNode

  constructor(context: AudioContext, output: AudioNode) {
    this.context = context
    this.output = output
  }

  private load(track: Track) {
    let pending = this.buffers.get(track)
    if (!pending) {
      pending = fetch(track.url).then(response => {
        if (!response.ok) throw new Error(`Missing soundtrack file: ${track.file}`)
        return response.arrayBuffer()
      }).then(bytes => this.context.decodeAudioData(bytes))
      this.buffers.set(track, pending)
      pending.catch(() => this.buffers.delete(track))
    }
    return pending
  }

  scene(scene: Scene, winnerCountry?: number, course: Course = originalCourses[0]) {
    // The Race 1 card lets qualifying ring out without starting a new cue.
    if (scene === 'race1') return
    const track = ['credits', 'points', 'total', 'timeout', 'nextRace'].includes(scene) ? undefined :
      scene === 'finish' ? tracks.find(t => t.id === 0x13) :
      scene === 'podium' && winnerCountry !== undefined ? tracks.find(t => t.title === countries[winnerCountry]) :
      scene === 'qualifying' || scene === 'podium' ? qualifying :
      scene === 'grid' || scene === 'race' ? tracks.find(t => t.id === course.cue) : menu
    if (track === this.current && scene !== 'grid') return

    const generation = ++this.generation
    this.current = track
    if (this.playing) {
      const now = this.context.currentTime
      this.playing.gain.setTargetAtTime(0, now, 0.008)
      this.playing.source.stop(now + 0.05)
      this.playing = undefined
    }
    if (!track) return
    this.load(track).then(buffer => {
      // A quick skip or restart may have happened during fetch/decode.
      if (generation !== this.generation) return
      const source = this.context.createBufferSource()
      source.buffer = buffer
      if (track.loop) {
        // Play the intro once and wrap to the body before the listening copy fades.
        source.loopStart = track.loop[0]
        source.loopEnd = track.loop[2]
        source.loop = true
      }
      const level = this.context.createGain()
      level.gain.value = 0.8
      source.connect(level).connect(this.output)
      source.start()
      this.playing = {source, gain: level.gain}
    }).catch(error => {
      if (generation !== this.generation) return
      this.current = undefined
      console.warn('Unable to play music', error)
    })
  }
}
