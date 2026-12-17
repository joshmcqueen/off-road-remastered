import type { Course } from './courses.ts'
import { AudioBuffers } from './audioBuffers.ts'
import { clips, Effects, type Effect } from './effects.ts'
import { Score, tracks, type Scene } from './music.ts'
import type { Race } from './race.ts'
import type { Cue } from './setup.ts'
import type { State } from './types.ts'

const interactive = new Set<Scene>(['players', 'shop', 'country', 'levels', 'upgrades'])

// The only synthesized sound is the looping motor. Speed, throttle and
// flight still control the pitch of its two uneven exhaust pulses.
function engine(context: AudioContext, output: AudioNode) {
  const rate = 24000
  const buffer = context.createBuffer(1, rate, rate)
  const clip = buffer.getChannelData(0)
  let low = 0
  for (let i = 0; i < clip.length; i++) {
    const t = i / rate * Math.PI * 2
    const p = 38 * t + 0.21 * Math.sin(4 * t) + 0.06 * Math.sin(11 * t)
    const grit = Math.random() * 2 - 1
    low += (grit - low) * 0.2
    clip[i] = 0.34 * Math.sin(p) + 0.33 * Math.sin(2 * p + Math.cos(3 * p))
      + (0.14 + low) * Math.sin(6 * p)
  }
  const source = context.createBufferSource()
  const mixer = context.createGain()
  mixer.gain.value = 0
  source.buffer = buffer
  source.loop = true
  source.connect(mixer).connect(output)
  source.start()
  return { source, level: mixer.gain }
}

class Mixer {
  private context = new AudioContext({ latencyHint: 'interactive' })
  private master = this.context.createGain()
  private limiter = this.context.createDynamicsCompressor()
  private score: Score
  private motor = engine(this.context, this.limiter)
  readonly effects: Effects

  constructor(buffers: AudioBuffers, muted: boolean) {
    this.score = new Score(this.context, this.master, buffers)
    this.effects = new Effects(this.context, this.limiter, buffers)
    // Leave headroom for the motor, two pulse voices and the noise channel.
    const limiter = this.limiter
    limiter.threshold.value = -9
    limiter.knee.value = 8
    limiter.ratio.value = 8
    this.master.gain.value = muted ? 0 : 1
    limiter.connect(this.master).connect(this.context.destination)
  }

  scene(scene: Scene, winnerCountry?: number, course?: Course) {
    this.score.scene(scene, winnerCountry, course)
    if (scene === 'race') return
    const now = this.context.currentTime
    this.motor.level.setTargetAtTime(scene === 'grid' ? 0.1 : 0, now, 0.05)
    this.motor.source.playbackRate.setTargetAtTime(1, now, 0.05)
  }

  drive(s: State, throttle: boolean) {
    const now = this.context.currentTime
    const rpm = 0.88 + Math.min(s.speed, 55) * 0.024 + Math.max(s.speed - 55, 0) * 0.008
      + (throttle ? 0.44 : 0) + (s.airborne ? 0.32 : 0)
    this.motor.source.playbackRate.setTargetAtTime(rpm, now, 0.052)
    this.motor.level.setTargetAtTime(throttle ? 0.11 : 0.05, now, 0.036)
  }

  mute(muted: boolean) {
    if (muted) this.effects.reset()
    this.master.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.007)
  }

  suspend(paused: boolean) {
    if (paused) this.effects.cancelPending()
    const change = paused ? this.context.suspend() : this.context.resume()
    change.catch(() => {}) // Autoplay policy may require another gesture.
  }
}

/** Decode silently at the WAVs' native rate. Only a gesture starts the live mixer. */
export class GameAudio {
  private readonly buffers = new AudioBuffers()
  private mixer?: Mixer
  private scene: Scene = 'credits'
  private muted = false
  private paused = false
  private lap = 1
  private winnerCountry?: number
  private course?: Course
  private lastImpact = -Infinity
  private hits = 0
  private airborne = false
  private unavailable = false

  preload() {
    try {
      const decoder = new OfflineAudioContext(1, 1, 48000)
      return [...tracks, ...clips].map(({url}) => this.buffers.load(url, decoder))
    } catch {
      // Browsers without offline decoding can still load cues on first use.
      return []
    }
  }

  unlock() {
    if (this.unavailable) return
    try {
      if (!this.mixer) {
        this.mixer = new Mixer(this.buffers, this.muted)
        this.mixer.scene(this.scene, this.winnerCountry, this.course)
      }
      this.mixer.suspend(this.paused)
    } catch {
      // Missing Web Audio or a refused context must never block the race.
      this.unavailable = true
      this.mixer = undefined
    }
  }

  suspend(paused: boolean) {
    this.paused = paused
    this.mixer?.suspend(paused)
  }

  mute(muted: boolean) {
    this.muted = muted
    this.mixer?.mute(muted)
  }

  setScene(scene: Scene, winnerCountry?: number, course?: Course) {
    this.winnerCountry = winnerCountry
    this.course = course
    // Clear race sounds on finish, reset or exit. Let Level Select's beep reach the grid.
    const leavingTrack = (this.scene === 'grid' || this.scene === 'race') && scene !== 'race'
    if (leavingTrack || (scene === 'grid' && this.scene !== 'levels')) this.mixer?.effects.reset()
    if (scene === 'grid') {
      this.hits = 0
      this.airborne = false
      this.lap = 1
      this.lastImpact = -Infinity
    }
    if (this.scene === 'grid' && scene === 'race') this.cue('launch')
    this.scene = scene
    this.mixer?.scene(scene, winnerCountry, course)
  }

  cue(name: Effect) {
    if (!this.muted && !this.paused) this.mixer?.effects.play(name)
  }

  menu(cue: Cue, changed: boolean) {
    // Setup also returns "back" on Escape and "confirm" for card skips.
    if (cue === 'move' || cue === 'type') this.cue(cue)
    if (cue === 'back' && !changed) this.cue('type')
    if (cue === 'confirm' && interactive.has(this.scene)) this.cue(cue)
  }

  update(race: Race, throttle: boolean, usedNitro: boolean) {
    if (race.grid) return
    const player = race.trucks[0]
    const item = race.pickups.collected
    if (item?.tick === race.ticks) this.cue(item.kind === 'cash' ? 'cash' : 'pickup')
    if (this.lap === race.course.laps - 1 && race.laps[0] === race.course.laps) this.cue('lap')
    this.lap = race.laps[0]

    // $D7F9 checks the high bits of the two headings and rolls one chance
    // in four. Keep the random gate entirely outside the driving simulation.
    if (!player.airborne && player.z === player.ground && ((player.facing ^ player.travel) & 0xe0)
        && Math.random() < 0.25) this.cue('skid')

    // A prolonged wall slide can register contact on every tick. Wait for
    // a gap before sounding a new impact. Give a fresh boost priority.
    const impact = player.hits > this.hits || (race.contacts & 1)
    if (usedNitro) this.cue('nitro')
    else if (this.airborne && !player.airborne) this.cue('land')
    else if (impact && player.tick - this.lastImpact > 10) this.cue('hit')
    if (impact) this.lastImpact = player.tick
    this.airborne = player.airborne
    this.hits = player.hits
    this.mixer?.drive(player, throttle)
  }
}
