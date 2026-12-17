import type { Input } from './types.ts'

export const STEP_MS = 1000 / 60

/** Keep fractional time between paints, and discard long background-tab stalls. */
export class FixedClock {
  private remainder = 0

  advance(elapsed: number, tick: () => void) {
    this.remainder += Math.max(0, Math.min(elapsed, 250))
    const count = Math.floor((this.remainder + 1e-7) / STEP_MS)
    this.remainder -= count * STEP_MS
    for (let i = 0; i < count; i++) tick()
  }

  reset() {
    this.remainder = 0
  }
}

const actions: Record<string, keyof Input> = {
  KeyW: 'throttle', ArrowUp: 'throttle',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'nitro',
}

export class Controls {
  private held = new Set<string>()
  private pending = 0
  private previous = false

  change(code: string, down: boolean) {
    if (!Object.hasOwn(actions, code)) return false
    if (down) {
      if (code === 'Space' && !this.held.has(code)) this.pending++
      this.held.add(code)
    } else {
      this.held.delete(code)
    }
    return true
  }

  read(): Input {
    // Latch even a tap shorter than a simulation tick. Re-arm between presses.
    const pulse = this.pending > 0 && !this.previous
    if (pulse) this.pending--
    this.previous = pulse || (this.pending === 0 && this.held.has('Space'))
    return {
      throttle: this.held.has('KeyW') || this.held.has('ArrowUp'),
      left: this.held.has('KeyA') || this.held.has('ArrowLeft'),
      right: this.held.has('KeyD') || this.held.has('ArrowRight'),
      nitro: this.previous,
    }
  }

  clear() {
    this.held.clear()
    this.pending = 0
    this.previous = false
  }
}
