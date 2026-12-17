import { GameAudio } from './audio.ts'
import { Controls, FixedClock } from './controls.ts'
import { Hud } from './hud.ts'
import { createJukebox } from './jukebox.ts'
import type { Scene } from './music.ts'
import { Opening } from './opening.ts'
import { step } from './physics.ts'
import { createRace, stepRace } from './race.ts'
import { createRenderer } from './renderer.ts'
import type { Circuit } from './circuit.ts'
import type { State } from './types.ts'

function element(selector: string) {
  return document.querySelector<HTMLElement>(selector)!
}

const canvas = document.querySelector<HTMLCanvasElement>('#play canvas')!
const panel = element('aside')
const stats = element('aside pre')
const pause = element('#pause')
const pauseLabel = element('#pause-label')
const mute = element('#mute')
const music = element('#music')
const keycaps = new Map([...document.querySelectorAll('kbd[data-code]')].map(el => [el.getAttribute('data-code'), el]))

function diagnostics(s: State, fps: number, { world, nearestWall }: Circuit) {
  // Swap sides well away from the truck so the overlay never hides a turn.
  if (s.x < 78) panel.classList.add('right')
  if (s.x > 178) panel.classList.remove('right')
  const {terrain} = world.sample(s.x, s.y)
  const {wall, distance} = nearestWall(s.x, s.y)
  stats.textContent = [
    `Tick ${s.tick}    ${Math.round(fps)} FPS`,
    `XY     ${s.x.toFixed(2)}  ${s.y.toFixed(2)}`,
    `Z      ${s.z.toFixed(2)}  floor ${Number(s.ground.toFixed(2))}`,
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
  const jukebox = createJukebox(setMuted)
  const { dialog } = jukebox
  let frozen: Animation[] = []
  const opening = new Opening()
  const { setup } = opening
  const hud = new Hud(element('#hud'))
  const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
  let seed = newSeed()
  let race = createRace(setup.session, seed)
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
    audio.suspend(paused || setup.holdingRace || dialog.open || document.hidden)
  }

  function setPaused(value: boolean) {
    paused = value
    pause.hidden = !paused
    pauseLabel.textContent = paused ? 'Resume' : 'Pause'
    resetTime()
  }

  function scene(name: Scene) {
    document.body.dataset.scene = name
    music.title = name === 'shop' ? 'Original NES soundtrack' : 'Original NES soundtrack (J)'
    const winner = setup.session.result?.order[0]
    audio.setScene(name, winner === 0 ? setup.country : undefined, setup.session.course)
  }

  function showGrid(restart = false) {
    // A newly selected track can have the same number as the prewarmed race
    // or the discarded attempt. Only R reuses the previous seed.
    if (!restart) seed = newSeed()
    race = createRace(setup.session, seed)
    if (solo) race.grid = 0
    panel.classList.remove('right')
    prewarm()
    const facing = race.circuit.world.spawn.heading === 96 ? 'right' : 'left'
    canvas.dataset.course = race.course.id
    canvas.ariaLabel = `${race.course.name} dirt stadium. Drive the pink truck, facing ${facing} on the starting grid.`
    hud.update(race, setup.name, setup.country)
    scene(solo ? 'race' : 'grid')
    setPaused(false)
  }

  function showCard(resuming = false) {
    if (setup.holdingRace || resuming) {
      // Keep the live race, manual pause and soundtrack intact under the
      // picker. Returning to the grid must not fire a second starting signal.
      resetTime()
      document.body.dataset.scene = setup.scene === 'grid' && !race.grid ? 'race' : setup.scene
      opening.render(true)
      return
    }
    opening.render(true)
    if (setup.scene === 'grid') {
      showGrid()
      element('#play').animate([{opacity: 0}, {opacity: 1}], 180)
    } else {
      if (setup.scene === 'levels') setPaused(false)
      scene(setup.scene)
    }
  }

  function menuAction(action: string | Element) {
    const before = setup.scene
    const held = setup.holdingRace
    const cue = typeof action === 'string' ? setup.press(action) : opening.click(action)
    if (!cue) return
    audio.menu(cue, setup.scene !== before)
    if (setup.scene !== before) showCard(held && !setup.holdingRace && cue === 'back')
    else {
      opening.render(false)
      if (cue === 'error') opening.invalid()
    }
  }

  function setMuted(value: boolean) {
    muted = value
    mute.ariaPressed = String(muted)
    mute.ariaLabel = mute.title = muted ? 'Unmute sound' : 'Mute sound'
    audio.mute(muted)
    jukebox.mute(muted)
    if (!muted && !dialog.open) audio.unlock()
    mute.blur()
  }

  // Keep the player's manual pause independent of the modal. The game audio
  // context holds its exact position while the jukebox uses its own clock.
  function toggleMusic() {
    if (dialog.open) {
      jukebox.hide()
      music.blur()
      for (const anim of frozen) anim.play()
      frozen = []
      resetTime()
      if (!paused && !document.hidden) audio.unlock()
    } else {
      frozen = document.getAnimations().filter(a => a.playState === 'running')
      for (const anim of frozen) anim.pause()
      jukebox.show()
      resetTime()
    }
  }

  function onKey(event: KeyboardEvent) {
    const { code, key, repeat, altKey, ctrlKey, metaKey } = event
    const down = event.type === 'keydown'
    if (down && (altKey || ctrlKey || metaKey || event.isComposing)) return
    // Native buttons handle their own activation, but always release driving keys.
    if (!down) {
      controls.change(code, false)
      keycaps.get(code)?.classList.remove('down')
      return
    }
    if (event.target instanceof Element && event.target.matches('#mute, #music, [data-levels], [data-back], [data-confirm]')
        && (key === 'Enter' || key === ' ')) return
    if ((code === 'KeyJ' && (dialog.open || setup.scene !== 'shop')) || (dialog.open && code === 'Escape')) {
      event.preventDefault()
      if (!repeat) toggleMusic()
      return
    }
    if (code === 'KeyM' && (dialog.open || setup.scene !== 'shop')) {
      if (!repeat) setMuted(!muted)
      return
    }
    if (dialog.open) return
    if (!repeat) audio.unlock()
    if (code === 'KeyL' && setup.scene !== 'shop') {
      event.preventDefault()
      if (!repeat && !solo) menuAction('l')
      return
    }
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
      showGrid(true)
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
    if (race.order) return
    const { grid } = race
    const usedNitro = !grid && input.nitro && !player.nitroHeld && player.nitros > 0
    stepRace(race, input)
    if (grid && !race.grid) scene('race')
    audio.update(race, input.throttle, usedNitro)
  }

  function frame(now: number) {
    const elapsed = lastFrame === undefined ? 0 : Math.max(0, now - lastFrame)
    lastFrame = now
    if (!document.hidden && !dialog.open) {
      if (setup.scene !== 'grid') {
        if (setup.scene === 'finish' || setup.scene === 'timeout') {
          view!.render(race, 0, false, 120 - setup.remaining * .06)
        }
        if (opening.advance(elapsed)) showCard()
      } else if (!paused || redraw) {
        if (elapsed > 0) fps += (1000 / elapsed - fps) * 0.08
        if (!paused) clock.advance(elapsed, tick)
        hud.update(race, setup.name, setup.country)
        if (debug) diagnostics(race.trucks[0], fps, race.circuit)
        view!.render(solo ? race.trucks[0] : race, paused ? 0 : Math.min(0.1, elapsed / 1000), debug)
        redraw = false
        if (race.order) {
          clearInput()
          setup.finishRace(race)
          showCard()
        }
      }
    }
    requestAnimationFrame(frame)
  }

  window.addEventListener('resize', () => { view?.resize(); redraw = true })
  canvas.addEventListener('webglcontextrestored', () => { redraw = true })
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', () => {
    resetTime()
    jukebox.visibility()
  })
  window.addEventListener('pointerdown', event => {
    if (!dialog.open && !mute.contains(event.target as Node) && !music.contains(event.target as Node)) audio.unlock()
  })
  mute.addEventListener('click', () => setMuted(!muted))
  music.addEventListener('click', toggleMusic)
  element('#close-music').addEventListener('click', toggleMusic)
  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    toggleMusic()
  })
  element('#scene').addEventListener('click', event => {
    if (event.target instanceof Element) menuAction(event.target)
  })
  element('#play').addEventListener('click', event => {
    if (!solo && setup.scene === 'grid' && event.target instanceof Element && event.target.closest('[data-levels]')) {
      menuAction('l')
    }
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
