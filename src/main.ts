import { Controls, FixedClock } from './controls.ts'
import { createState, step } from './physics.ts'
import { createRenderer } from './renderer.ts'
import { nearestWall, world } from './track.ts'
import type { State } from './types.ts'

const canvas = document.querySelector('canvas')!
const error = document.querySelector<HTMLElement>('#error')!
const panel = document.querySelector('aside')!
const stats = document.querySelector('pre')!
const pause = document.querySelector<HTMLElement>('#pause')!
const pauseLabel = document.querySelector<HTMLElement>('#pause-label')!
const nitro = document.querySelector<HTMLElement>('.nitro')!
const count = document.querySelector('output')!
const meter = document.querySelector('.meter')!
const segments = Array.from({length: 25}, () => meter.appendChild(document.createElement('i')))
const keycaps = new Map([...document.querySelectorAll('kbd[data-code]')].map(el => [el.getAttribute('data-code'), el]))
const clock = new FixedClock()
const controls = new Controls()
let state = createState()
let paused = false
let debug = false
let lastFrame: number | undefined
let nitros = -1
let fps = 60
let redraw = true

function diagnostics(s: State) {
  // Swap sides well away from the truck so the overlay never hides a turn.
  if (s.x < 78) panel.classList.add('right')
  if (s.x > 178) panel.classList.remove('right')
  const {terrain} = world.sample(s.x, s.y)
  const {wall, distance} = nearestWall(s.x, s.y)
  stats.textContent = [
    `Tick ${s.tick}    ${Math.round(fps)} FPS`,
    `XY     ${s.x.toFixed(2)}  ${s.y.toFixed(2)}`,
    `Z      ${s.z.toFixed(2)}  floor ${s.ground}`,
    `Speed  ${s.speed}   boost ${s.boost}`,
    `Nose   ${s.facing}   travel ${s.travel}`,
    `Slip   ${s.slip}   stun ${s.stun}`,
    `Cell   ${terrain}   slope ${s.slope}`,
    `${s.airborne ? 'Air' : 'Ground'}   ΔZ ${s.vz.toFixed(2)}`,
    `Wall   #${wall}   gap ${distance.toFixed(1)}`,
    `Hits   ${s.hits}`,
  ].join('\n')
}

function clearInput() {
  controls.clear()
  state.nitroHeld = false
  keycaps.forEach(cap => cap.classList.remove('down'))
}

function resetTime() {
  clock.reset()
  lastFrame = undefined
  redraw = true
}

function setPaused(value: boolean) {
  paused = value
  pause.hidden = !paused
  pauseLabel.textContent = paused ? 'Resume' : 'Pause'
  clearInput()
  resetTime()
}

function onKey(event: KeyboardEvent) {
  const { code, repeat, altKey, ctrlKey, metaKey } = event
  const down = event.type === 'keydown'
  if ((down && (altKey || ctrlKey || metaKey)) || !keycaps.has(code)) return
  event.preventDefault()
  if (repeat) return
  if (down && code === 'KeyR') {
    state = createState()
    panel.classList.remove('right')
    setPaused(false)
  } else if (down && code === 'Escape') {
    setPaused(!paused)
  } else if (down && code === 'KeyF') {
    debug = !debug
    panel.hidden = !debug
    redraw = true
  } else if (!paused) controls.change(code, down)
  keycaps.get(code)!.classList.toggle('down', down)
}

function start() {
  const view = createRenderer(canvas)
  window.addEventListener('resize', () => {
    view.resize()
    redraw = true
  })
  canvas.addEventListener('webglcontextrestored', () => { redraw = true })
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', () => {
    clearInput()
    resetTime()
  })
  const advance = () => step(state, controls.read(), world)
  let settling = 0

  function frame(now: number) {
    const elapsed = lastFrame === undefined ? 0 : Math.max(0, now - lastFrame)
    lastFrame = now
    if (elapsed > 0) fps += (1000 / elapsed - fps) * 0.08
    const before = state.facing
    if (!paused) clock.advance(elapsed, advance)
    if (nitros !== state.nitros) {
      nitros = state.nitros
      count.value = String(nitros).padStart(2, '0')
      segments.forEach((segment, i) => segment.classList.toggle('spent', i >= nitros))
      nitro.classList.toggle('empty', nitros === 0)
    }
    if (debug && (!paused || redraw)) diagnostics(state)
    const dt = paused ? 0 : Math.min(0.1, elapsed / 1000)
    // Stay responsive without redrawing the entire stadium at rest. Give
    // airborne dust and suspension a little extra time to settle.
    if (state.speed || state.airborne || state.boost || state.facing !== before) settling = 0.75
    if (redraw || (!paused && settling > 0)) {
      view.render(state, dt, debug)
      redraw = false
      settling -= dt
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

try {
  start()
} catch (e) {
  error.hidden = false
  error.textContent = 'Unable to draw the stadium. Enable WebGL 2 and hardware acceleration, then reload.'
  throw e
}
