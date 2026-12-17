import { GameAudio } from './audio.ts'
import { Controls, FixedClock } from './controls.ts'
import { Hud } from './hud.ts'
import { Opening } from './opening.ts'
import { step } from './physics.ts'
import { createRace, stepRace } from './race.ts'
import { createRenderer } from './renderer.ts'
import { nearestWall, world } from './track.ts'
import type { State } from './types.ts'

function element(selector: string) {
  return document.querySelector<HTMLElement>(selector)!
}

const canvas = document.querySelector('canvas')!
const panel = element('aside')
const stats = element('aside pre')
const pause = element('#pause')
const pauseLabel = element('#pause-label')
const mute = element('#mute')
const keycaps = new Map([...document.querySelectorAll('kbd[data-code]')].map(el => [el.getAttribute('data-code'), el]))

function diagnostics(s: State, fps: number) {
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

// Only the isolated Playwright replay entry point supplies solo=true.
export function start(solo = false) {
  const clock = new FixedClock()
  const controls = new Controls()
  const audio = new GameAudio()
  const opening = new Opening()
  const { setup } = opening
  const hud = new Hud(element('#hud'))
  let race = createRace()
  let view: ReturnType<typeof createRenderer> | undefined
  let lastFrame: number | undefined
  let fps = 60
  let paused = false, debug = false, redraw = true, muted = false

  function prewarm() {
    if (view) return
    try {
      view = createRenderer(canvas)
      view.render(solo ? race.trucks[0] : race, 0, false)
    } catch (e) {
      const error = element('#error')
      error.hidden = false
      error.textContent = 'Unable to draw the stadium. Enable WebGL 2 and hardware acceleration, then reload.'
      throw e
    }
  }

  function clearInput() {
    controls.clear()
    race.trucks[0].nitroHeld = false
    keycaps.forEach(cap => cap.classList.remove('down'))
  }

  function resetTime() {
    clock.reset()
    lastFrame = undefined
    redraw = true
    clearInput()
    audio.suspend(paused || document.hidden)
  }

  function setPaused(value: boolean) {
    paused = value
    pause.hidden = !paused
    pauseLabel.textContent = paused ? 'Resume' : 'Pause'
    resetTime()
  }

  function scene(name: string) {
    document.body.dataset.scene = name
    audio.setScene(name)
  }

  function showGrid() {
    if (solo) race.grid = 0
    panel.classList.remove('right')
    prewarm()
    hud.update(race, setup.name, setup.country)
    scene(solo ? 'race' : 'grid')
    setPaused(false)
  }

  function showCard() {
    opening.render(true)
    if (setup.scene === 'grid') {
      showGrid()
      element('#play').animate([{opacity: 0}, {opacity: 1}], 180)
    } else scene(setup.scene)
  }

  function menuAction(action: string | Element) {
    const before = setup.scene
    const cue = typeof action === 'string' ? setup.press(action) : opening.click(action)
    if (!cue) return
    audio.cue(cue)
    if (setup.scene !== before) showCard()
    else {
      opening.render(false)
      if (cue === 'error') opening.invalid()
    }
  }

  function toggleMute() {
    muted = !muted
    mute.ariaPressed = String(muted)
    mute.title = muted ? 'Unmute sound' : 'Mute sound'
    audio.mute(muted)
    if (!muted) audio.unlock()
    mute.blur()
  }

  function onKey(event: KeyboardEvent) {
    const { code, key, repeat, altKey, ctrlKey, metaKey } = event
    const down = event.type === 'keydown'
    if (down && (altKey || ctrlKey || metaKey || event.isComposing)) return
    // A key may have been pressed before Tab moved focus to the sound button.
    // Let the button handle its own activation, but always release driving keys.
    if (!down) {
      controls.change(code, false)
      keycaps.get(code)?.classList.remove('down')
      return
    }
    if (event.target === mute && (key === 'Enter' || key === ' ')) return
    if (code === 'KeyM' && setup.scene !== 'shop') {
      if (!repeat) toggleMute()
      return
    }
    if (!repeat) audio.unlock()
    if (setup.scene !== 'grid') {
      if (/^(?:[a-zA-Z_ ]|Enter|Escape|Backspace|Arrow(?:Up|Down|Left|Right))$/.test(key)) {
        event.preventDefault()
        if (!repeat) menuAction(key)
      }
      return
    }
    if (!keycaps.has(code)) return
    event.preventDefault()
    if (repeat) return
    if (code === 'KeyR') {
      race = createRace()
      showGrid()
    } else if (code === 'Escape') {
      setPaused(!paused)
    } else if (code === 'KeyF') {
      debug = !debug
      panel.hidden = !debug
      redraw = true
    } else if (!paused && !(race.grid && code === 'Space')) {
      controls.change(code, true)
    }
    keycaps.get(code)!.classList.add('down')
  }

  function tick() {
    const input = controls.read()
    const player = race.trucks[0]
    if (solo) {
      step(player, input)
      race.ticks++
      return
    }
    const { grid, cash: [cash], laps: [lap] } = race
    stepRace(race, input)
    if (grid && !race.grid) scene('race')
    if (race.cash[0] !== cash) audio.cue('cash')
    if (race.laps[0] !== lap) audio.cue('lap')
    if (race.contacts & 1) audio.cue('hit')
    audio.update(player, input.throttle)
  }

  function frame(now: number) {
    const elapsed = lastFrame === undefined ? 0 : Math.max(0, now - lastFrame)
    lastFrame = now
    if (!document.hidden) {
      if (setup.scene !== 'grid') {
        if (opening.advance(elapsed)) showCard()
      } else if (!paused || redraw) {
        if (elapsed > 0) fps += (1000 / elapsed - fps) * 0.08
        if (!paused) clock.advance(elapsed, tick)
        hud.update(race, setup.name, setup.country)
        if (debug) diagnostics(race.trucks[0], fps)
        view!.render(solo ? race.trucks[0] : race, paused ? 0 : Math.min(0.1, elapsed / 1000), debug)
        redraw = false
      }
    }
    requestAnimationFrame(frame)
  }

  window.addEventListener('resize', () => { view?.resize(); redraw = true })
  canvas.addEventListener('webglcontextrestored', () => { redraw = true })
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', resetTime)
  window.addEventListener('pointerdown', event => {
    if (!mute.contains(event.target as Node)) audio.unlock()
  })
  mute.addEventListener('click', toggleMute)
  element('#scene').addEventListener('click', event => {
    if (event.target instanceof Element) menuAction(event.target)
  })

  if (solo) setup.scene = 'grid'
  showCard()
  requestAnimationFrame(frame)
  // Fetch the painted layers during the credits. Compile the stadium after
  // the first fade, or synchronously if the player skips straight to the grid.
  if (!solo) {
    const art = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' })
    for (const url of Object.values(art)) new Image().src = url
    window.setTimeout(prewarm, 400)
  }
}
