import catalog from './generated/effects.json' with { type: 'json' }

// The NES driver can interrupt a voice without affecting the other channels.
// $A717 starts the lap bell on both pulses in the same update.
const pulse1 = 1, pulse2 = 2, noise = 4
const channels = {
  confirm: pulse1, move: pulse1, type: pulse1, cash: pulse1, pickup: pulse1,
  skid: pulse2, lap: pulse1 | pulse2,
  launch: noise, nitro: noise, land: noise, hit: noise,
}
export type Effect = keyof typeof channels

interface Voice {
  name: Effect
  until: number
  source?: AudioBufferSourceNode
  gain?: AudioParam
}

const clips = catalog.map(clip => ({
  ...clip,
  url: new URL(`./generated/effects/${clip.file}`, import.meta.url).href,
}))

/** Small, one-shot NES renders. The engine and score use separate voices. */
export class Effects {
  private active = new Set<Voice>()
  private buffers = new Map<string, Promise<AudioBuffer | undefined>>()
  private readonly context: AudioContext
  private readonly output: AudioNode

  constructor(context: AudioContext, output: AudioNode) {
    this.context = context
    this.output = output
    for (const clip of clips) if (clip.name in channels) this.load(clip)
  }

  private load(clip: typeof clips[number]) {
    let pending = this.buffers.get(clip.name)
    if (!pending) {
      pending = fetch(clip.url).then(response => {
        if (!response.ok) throw new Error(`Missing effect: ${clip.file}`)
        return response.arrayBuffer()
      }).then(bytes => this.context.decodeAudioData(bytes)).catch(error => {
        this.buffers.delete(clip.name)
        console.warn('Unable to play effect', clip.name, error)
        return undefined
      })
      this.buffers.set(clip.name, pending)
    }
    return pending
  }

  private stop(voice: Voice) {
    this.active.delete(voice)
    const now = this.context.currentTime
    voice.gain?.setTargetAtTime(0, now, 0.001)
    voice.source?.stop(now + 0.006)
  }

  reset() {
    for (const voice of this.active) this.stop(voice)
  }

  cancelPending() {
    for (const voice of this.active) if (!voice.source) this.active.delete(voice)
  }

  play(name: Effect) {
    const now = this.context.currentTime
    for (const voice of this.active) {
      if (!(channels[name] & channels[voice.name])) continue
      // $F54C ignores the same active ID. The odd nitro command can be
      // retriggered by each fresh press. A skid mustn't cut the bell in half.
      if (now < voice.until && (voice.name === 'lap' || (voice.name === name && name !== 'nitro'))) return
      this.stop(voice)
    }

    // $03 (impact) and $02 (landing) share one noise sequence at $DD4A.
    const clip = clips.find(c => c.name === (name === 'hit' ? 'land' : name))!
    const voice: Voice = { name, until: Infinity }
    this.active.add(voice)
    this.load(clip).then(buffer => {
      if (!this.active.has(voice)) return
      if (!buffer || this.context.currentTime - now > 0.2) {
        this.active.delete(voice)
        return
      }
      const source = this.context.createBufferSource()
      const level = this.context.createGain()
      source.buffer = buffer
      source.connect(level).connect(this.output)
      voice.source = source
      voice.gain = level.gain
      // The WAV includes the decay after the driver releases its channel.
      voice.until = this.context.currentTime + clip.frames / 60
      source.onended = () => this.active.delete(voice)
      source.start()
    })
  }
}
