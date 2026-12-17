import { Score, type Scene } from './music.ts'
import type { State } from './types.ts'

const rate = 24000
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)
const samples = (seconds: number) => Math.round(rate * seconds)
type Clip = Float32Array<ArrayBuffer>

// The motor, impacts and menu cues are independent of the cartridge music.
function voice(seconds: number, from: number, to: number, width: number, noise = 0): Clip {
  const wave = new Float32Array(samples(seconds))
  let phase = 0, low = 0, seed = 23
  const sweep = Math.log(to / from)
  for (let i = 0; i < wave.length; i++) {
    const pos = i / wave.length
    const vibrato = !sweep && i > 0.14 * rate ? 0.005 * Math.sin(36 * i / rate) : 0
    const pitch = from * (Math.exp(sweep * pos) + vibrato)
    phase += pitch / rate
    phase -= Math.floor(phase)
    seed = (seed * 16807) % 2147483647
    // Soften the two pulse edges over one sample at this pitch.
    const pulse = Math.min(1, phase * rate / pitch, Math.max(0, (width - phase) * rate / pitch)) - width
    const tri = 1 - 4 * Math.abs(phase - 0.5)
    const tone = width ? tri * 0.34 + pulse : tri
    low += (tone * (1 - noise) + noise * (seed / 1073741824 - 1) - low) * 0.52
    const gate = Math.min(1, i / 65, (wave.length - i) / 290)
    wave[i] = low * gate * Math.exp((from === to ? -0.8 : -2.6) * pos)
  }
  return wave
}

const kick = voice(0.19, 161, 30, 0, 0.045)
const snare = voice(0.17, 235, 116, 0.3, 0.77)

// A pair of slightly uneven exhaust pulses per cycle. The dry motor, scratch
// of the tyres and idle ripple all loop. Only their rate and level change.
function engine(tyres: boolean) {
  const clip = new Float32Array(rate)
  let low = 0
  for (let i = 0; i < clip.length; i++) {
    const t = i / rate * Math.PI * 2
    const p = 38 * t + 0.21 * Math.sin(4 * t) + 0.06 * Math.sin(11 * t)
    const grit = Math.random() * 2 - 1
    low += (grit - low) * 0.2
    clip[i] = tyres
      ? low + 0.15 * Math.sin(763 * t + 5 * Math.sin(29 * t))
      : 0.34 * Math.sin(p) + 0.33 * Math.sin(2 * p + Math.cos(3 * p))
        + (0.14 + low) * Math.sin(6 * p)
  }
  return clip
}

type Effect = [clip: Clip, gain: number, delay?: number]
const bleep = (note: number, delay = 0, length = 0.08): Effect =>
  [voice(length, hz(note), hz(note), 0.42), 0.115, delay]
const effects: Record<string, Effect[]> = {
  move: [bleep(71, 0, 0.052)],
  type: [bleep(76), bleep(83, 0.045)],
  back: [bleep(67), bleep(64, 0.055)],
  confirm: [bleep(71), bleep(76, 0.055, 0.14)],
  error: [[voice(0.18, 180, 86, 0.3), 0.13]],
  cash: [bleep(83), bleep(88, 0.08), bleep(95, 0.17, 0.38)],
  lap: [bleep(76), bleep(79, 0.075), bleep(83, 0.15, 0.24)],
  launch: [[voice(0.45, 329, 329, 0.24), 0.14], [voice(0.4, 494, 494, 0.24), 0.11], [kick, 0.3]],
  hit: [[voice(0.27, 170, 32, 0.32, 0.52), 0.41], [snare, 0.23, 0.023]],
  jump: [[voice(0.21, 510, 1200, 0, 0.42), 0.098]],
  land: [[voice(0.18, 118, 43, 0, 0.39), 0.22]],
  nitro: [[voice(0.46, 200, 1900, 0.25, 0.6), 0.24], [voice(0.66, 91, 39, 0, 0.69), 0.24]],
}

interface Channel {
  source: AudioBufferSourceNode
  level: AudioParam
}

class Mixer {
  private context = new AudioContext({ latencyHint: 'interactive' })
  private master = this.context.createGain()
  private limiter = this.context.createDynamicsCompressor()
  private score = new Score(this.context, this.master)
  private clips = new Map<Clip, AudioBuffer>()
  private motor: Channel
  private skid: Channel
  private lastHit = -1

  constructor(muted = false) {
    // A little headroom for overlapping stacked nitros and landing thumps.
    const limiter = this.limiter
    limiter.threshold.value = -9
    limiter.knee.value = 8
    limiter.ratio.value = 8
    this.master.gain.value = muted ? 0 : 1
    limiter.connect(this.master).connect(this.context.destination)
    this.motor = this.play(this.sample(engine(false)), 0, true)
    this.skid = this.play(this.sample(engine(true)), 0, true)
  }

  private sample(clip: Clip) {
    let buffer = this.clips.get(clip)
    if (!buffer) {
      buffer = this.context.createBuffer(1, clip.length, rate)
      buffer.copyToChannel(clip, 0)
      this.clips.set(clip, buffer)
    }
    return buffer
  }

  private play(buffer: AudioBuffer, gain: number, loop = false, delay = 0): Channel {
    const source = this.context.createBufferSource()
    const mixer = this.context.createGain()
    mixer.gain.value = gain
    source.buffer = buffer
    source.loop = loop
    source.connect(mixer).connect(this.limiter)
    source.start(this.context.currentTime + delay)
    return {source, level: mixer.gain}
  }

  cue(name: string) {
    const now = this.context.currentTime
    if (name === 'hit') {
      if (now - this.lastHit < 0.18) return
      this.lastHit = now
    }
    for (const [clip, level, delay] of effects[name] ?? []) {
      this.play(this.sample(clip), level, false, delay)
    }
  }

  scene(scene: Scene) {
    this.score.scene(scene)
    const now = this.context.currentTime
    if (scene === 'race') this.cue('launch')
    else {
      this.motor.level.setTargetAtTime(scene === 'grid' ? 0.16 : 0, now, 0.05)
      this.motor.source.playbackRate.setTargetAtTime(1, now, 0.05)
      this.skid.level.setTargetAtTime(0, now, 0.03)
    }
  }

  drive(s: State, throttle: boolean) {
    const now = this.context.currentTime
    const slip = Math.abs(s.facing - s.travel)
    const skid = s.drifting && !s.airborne ? Math.min(1, s.speed / 50, Math.min(slip, 192 - slip) / 7) : 0
    const rpm = 0.88 + Math.min(s.speed, 55) * 0.024 + Math.max(s.speed - 55, 0) * 0.008
      + (throttle ? 0.44 : 0) + (s.airborne ? 0.32 : 0)
    this.motor.source.playbackRate.setTargetAtTime(rpm, now, 0.052)
    this.motor.level.setTargetAtTime(throttle ? 0.145 : 0.065, now, 0.036)
    this.skid.source.playbackRate.setTargetAtTime(1 + skid * 0.55, now, 0.05)
    this.skid.level.setTargetAtTime(skid * 0.16, now, 0.028)
  }

  mute(muted: boolean) {
    this.master.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.007)
  }

  suspend(paused: boolean) {
    const change = paused ? this.context.suspend() : this.context.resume()
    change.catch(() => {}) // Autoplay policy may require another gesture.
  }
}

/** Constructing this facade is silent. Only a gesture may create a context. */
export class GameAudio {
  private mixer?: Mixer
  private scene: Scene = 'credits'
  private muted = false
  private paused = false
  private hits = 0
  private nitros = 25
  private airborne = false
  private unavailable = false

  unlock() {
    if (this.unavailable) return
    try {
      if (!this.mixer) {
        this.mixer = new Mixer(this.muted)
        this.mixer.scene(this.scene)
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

  setScene(scene: Scene) {
    if (scene === 'grid') {
      this.hits = 0
      this.nitros = 25
      this.airborne = false
    }
    this.scene = scene
    this.mixer?.scene(scene)
  }

  cue(name: string) {
    if (!this.muted && !this.paused) this.mixer?.cue(name)
  }

  update(player: State, throttle = player.speed > 0) {
    if (player.hits > this.hits) this.cue('hit')
    if (player.nitros < this.nitros) this.cue('nitro')
    if (player.airborne !== this.airborne) this.cue(player.airborne ? 'jump' : 'land')
    this.airborne = player.airborne
    this.hits = player.hits
    this.nitros = player.nitros
    this.mixer?.drive(player, throttle)
  }
}
