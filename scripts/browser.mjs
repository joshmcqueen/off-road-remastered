import { chromium } from 'playwright'
import { mkdir, realpath } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import drive from '../tests/drive.json' with {type:'json'}
import effects from '../src/generated/effects.json' with {type:'json'}
import { createState, step } from '../src/physics.ts'

const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const base = new URL(url)
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw Error('Use a loopback URL')

for (const name of ["Ivan 'Ironman' Stewart's Super Off Road (USA).nes", 'gameplay.mov']) {
  const paths = new Set([resolve(name), await realpath(name).catch(() => resolve(name))])
  const routes = [name, ...Array.from(paths, path => '@fs/' + path)]
  for (const route of routes) {
    for (const suffix of ['', '?raw']) {
      const res = await fetch(new URL(encodeURI(route) + suffix, base))
      assert.equal(res.status, 404, 'Dev server must reject ' + route + suffix)
    }
  }
}
console.log('ROM and source video blocked at direct and Vite filesystem URLs.')

const browser = await chromium.launch({channel:'chrome'})
const page = await browser.newPage({viewport: {width:1600, height:900}})
const errors = []
page.on('console', msg => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('request', req => assert.equal(new URL(req.url()).origin, base.origin))
page.on('pageerror', e => errors.push(e.message))
await mkdir('artifacts', {recursive:true})
const shot = name => page.screenshot({path: 'artifacts/' + name + '.png'})
const press = key => page.keyboard.press(key)
const down = key => page.keyboard.down(key)
const up = key => page.keyboard.up(key)
const count = async () => Number(await page.locator('[data-nitro="0"]').textContent())
const stats = () => page.locator('aside pre').textContent()
const timer = () => page.locator('#timer').textContent()
const scene = async expected => assert.equal(await page.getAttribute('body', 'data-scene'), expected)
const nameIs = async name => assert.equal(await page.textContent('#driver-name'), '“' + name + '”')
const jukebox = page.locator('#jukebox[open]')

async function identity(name, country) {
  assert.equal(await page.textContent('#driver'), name)
  assert.equal(await page.getAttribute('.race-hud .country-flag', 'aria-label'), country)
}

// Use Chrome's own clock and real pointer hit-testing on an alternate path.
async function alternate() {
  await page.goto(url)
  await scene('credits')
  // Observe real Web Audio starts on this page only. The next reload clears the probe.
  await page.evaluate(() => {
    window.played = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      if (!this.loop) window.played.push({buffer:this.buffer, context:this.context})
    }
  })
  await down('Enter')
  await down('Enter') // auto-repeat mustn't skip the next screen
  await up('Enter')
  await scene('title')
  await page.mouse.click(250, 250)
  await scene('players')
  await press('ArrowDown')
  await page.locator('[data-players="1"]').click()
  await scene('shop')
  const key = name => page.getByRole('button', { name, exact: true })
  assert.ok(await key('FINISH').isDisabled())
  await press('ArrowRight')
  await press('Enter')
  await nameIs('B')
  assert.ok(await key('FINISH').isEnabled())
  await press('Backspace')
  assert.ok(await key('FINISH').isDisabled())
  await scene('shop')
  await press('m')
  await nameIs('M')
  assert.equal(await page.getAttribute('#mute', 'aria-pressed'), 'false')
  await press('Backspace')
  await page.keyboard.type('rfwad')
  await nameIs('RFWA')
  assert.ok(await page.locator('aside').isHidden())
  await press('Backspace')
  await press('d')
  await nameIs('RFWD')
  await key('Delete').click()
  await key('Delete').click()
  await press('Space')
  await page.keyboard.type('_6')
  await nameIs('RF')
  await key('X').click()
  await nameIs('RFX')
  await press('Escape')
  await scene('players')
  await press('Enter')
  await nameIs('RFX')
  await key('FINISH').click()
  await scene('trophies')
  await press('Space')
  await scene('country')
  await press('ArrowDown')
  assert.equal(await page.getAttribute('[data-country="1"]', 'aria-pressed'), 'true')
  await page.locator('[data-country="3"]').click()
  await scene('flag')
  await press('Enter')
  await scene('qualifying')
  await press('Escape')
  await scene('country')
  assert.equal(await page.getAttribute('[data-country="3"]', 'aria-pressed'), 'true')
  await press('Escape')
  await nameIs('RFX')
  await press('Backspace')
  await press('Backspace')
  await nameIs('R')
  await key('FINISH').click()
  for (const next of ['country', 'flag', 'qualifying', 'race1']) {
    await press('Enter')
    await scene(next)
  }
  await down('Space')
  await scene('grid')
  await page.waitForFunction(() => document.querySelector('#driver')?.textContent === 'R')
  await identity('R', 'Canada')
  assert.ok(await page.locator('aside').isHidden())
  await press('f')
  await page.waitForFunction(() => document.body.dataset.scene === 'race')
  await page.waitForFunction(() => /Tick [1-9]/.test(document.querySelector('aside pre').textContent))
  await up('Space')
  assert.equal(await count(), 25)
  await down('ArrowUp')
  await page.waitForFunction(() => /Speed +[1-9]/.test(document.querySelector('aside pre').textContent))
  await up('ArrowUp')
  await press('Space')
  await page.waitForFunction(() => document.querySelector('[data-nitro="0"]').textContent === '24')

  // Compare against fresh decodes at Chrome's output rate, even for short menu beeps.
  const expected = ['confirm', 'move', 'type', 'launch', 'nitro']
  const played = await page.evaluate(async clips => {
    if (!window.played.length) return []
    const {context} = window.played[0]
    const names = []
    for (const {name, file} of clips) {
      const bytes = await (await fetch('./generated/effects/' + file)).arrayBuffer()
      const reference = (await context.decodeAudioData(bytes)).getChannelData(0)
      if (window.played.some(({buffer}) => {
        if (buffer.length !== reference.length) return false
        return buffer.getChannelData(0).every((v, i) => v === reference[i])
      })) names.push(name)
    }
    return names
  }, effects.filter(effect => expected.includes(effect.name)))
  for (const name of expected) assert.ok(played.includes(name), 'Missing NES effect: ' + name)
  console.log('Passed pointer, skip, edit, back, alternate identity, key isolation, live launch and NES effects checks.')
}

// Change only the cadence of requestAnimationFrame. The simulation receives
// ordinary keyboard events, including through all 119 replay segments.
async function deterministicClock() {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.layout = () => new Promise(resolve => raf(() => raf(resolve)))
    let pending = new Map(), id = 0, ticks = 0
    window.requestAnimationFrame = fn => { pending.set(++id, fn); return id }
    window.cancelAnimationFrame = i => pending.delete(i)
    window.paint = delta => {
      ticks += delta
      const current = pending
      pending = new Map()
      for (const callback of current.values()) callback(ticks * 1000 / 60)
    }
  })
  await page.reload()
  await advance(0)
}

async function advance(ticks, stride = 12) {
  await page.evaluate(([n, max]) => {
    do {
      const delta = Math.min(n, max)
      window.paint(delta)
      n -= delta
    } while (n > 0)
  }, [ticks, stride])
}

async function capture(name) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(img => img.decode()))
  })
  // Let the title checks unfold and shorter card fades finish on the CSS clock.
  await page.waitForTimeout(name === 'title' ? 1050 : 230)
  for (const width of [1200, 1600]) {
    await page.setViewportSize({width, height:900})
    await page.evaluate(() => window.layout())
    await advance(0)
    await shot(name + (width === 1200 ? '-4x3' : '-16x9'))
  }
}

async function hide(value) {
  await page.evaluate(hidden => {
    if (hidden) {
      Object.defineProperty(document, 'hidden', {configurable:true, value:true})
      Object.defineProperty(document, 'visibilityState', {configurable:true, value:'hidden'})
    } else {
      delete document.hidden
      delete document.visibilityState
    }
    document.dispatchEvent(new Event('visibilitychange'))
  }, value)
  await advance(0)
}

async function previewMusic() {
  await page.locator('#music').click()
  await jukebox.waitFor()
  const tracks = jukebox.locator('.pick')
  assert.equal(await tracks.count(), 19)
  const preview = await jukebox.locator('audio').elementHandle()
  assert.ok(await preview.evaluate(audio => audio.paused))
  await tracks.filter({hasText:'Fandango'}).click()
  // The media clock runs independently of our manually advanced game clock.
  await page.waitForFunction(audio => audio.currentTime > 0, preview, {polling:50})
  assert.equal(Math.round(await preview.evaluate(audio => audio.duration)), 74)
  await capture('jukebox')
  await advance(360)
  await scene('title')
  await press('Escape')
  await jukebox.waitFor({state:'hidden'})
  await advance(0)
  assert.ok(await preview.evaluate(audio => audio.paused))
  await scene('title')
}

async function opening() {
  await deterministicClock()
  await advance(60)
  await scene('credits')
  await capture('credits')
  await hide(true)
  await advance(360)
  await scene('credits')
  await hide(false)
  await advance(180)
  await scene('title')
  await capture('title')
  await previewMusic()
  await advance(300)
  await scene('players')
  await advance(600)
  await scene('players')
  await capture('players')
  const mute = page.locator('#mute')
  for (const muted of ['true', 'false']) {
    await mute.click()
    assert.equal(await mute.getAttribute('aria-pressed'), muted)
    await scene('players')
  }
  await page.mouse.move(0, 0)

  await press('Enter')
  await scene('shop')
  await page.keyboard.type('jos')
  assert.ok(await jukebox.isHidden())
  await press('Enter')
  await scene('trophies')
  await press('Escape')
  await scene('shop')
  await nameIs('JOS')
  await capture('shop-partial')
  await press('h')
  await nameIs('JOSH')
  await capture('shop')
  await press('Enter')
  await scene('trophies')
  await advance(0)
  await advance(24)
  await capture('trophies')
  await advance(72)
  await scene('country')
  await capture('country')
  await press('Enter')
  await scene('flag')
  await advance(0)
  await advance(24)
  assert.equal(await page.getAttribute('[data-car="1"] .country-flag', 'aria-label'), 'Italy')
  await capture('flag')
  await advance(60)
  await scene('qualifying')
  await capture('qualifying')
  await advance(264)
  await scene('race1')
  await capture('race1')
  await press('Space')
  await scene('grid')
  await advance(0)
  console.log('Opening, hidden timers, mute, JOSH and Italy passed.')
}

async function race() {
  await advance(18)
  await identity('JOSH', 'Italy')
  assert.deepEqual(await page.locator('[data-lap]').allTextContents(), ['1','1','1','1'])
  assert.deepEqual(await page.locator('[data-nitro]').allTextContents(), ['25','25','25','25'])
  assert.equal(await page.title(), 'Offroad Remastered')
  assert.equal(await page.textContent('.hud-course h1'), 'Fandango')
  await capture('fandango')
  await press('f')
  await down('w')
  await down('Space')
  await advance(71)
  await scene('grid')
  assert.equal(await timer(), '0:00.00')
  assert.match(await stats(), /XY +140\.00 +220\.00/)
  await capture('diagnostics')
  await advance(1)
  await scene('race')
  assert.equal(await timer(), '0:00.00')
  await advance(1)
  assert.match(await stats(), /Speed +1 /)
  assert.equal(await count(), 25)
  await up('Space')
  await advance(59)
  assert.equal(await timer(), '0:01.00')
  assert.equal(await page.textContent('[data-lap="0"]'), '1')
  await press('f')
  await capture('race')

  // Open mid-drive. Space can activate a track but must never spend a nitro.
  await press('j')
  await jukebox.waitFor()
  await jukebox.locator('.pick').first().focus()
  await press('Space')
  await press('r')
  await advance(180)
  await scene('race')
  assert.equal(await timer(), '0:01.00')
  await page.locator('#close-music').click()
  await jukebox.waitFor({state:'hidden'})
  await advance(0)
  assert.equal(await page.locator('kbd.down').count(), 0)

  // Let the pack clear the first bend. Collect the bag after it appears.
  await up('w')
  await advance(540)
  assert.equal(await count(), 25)
  assert.equal(await page.textContent('#cash'), '$0')
  assert.equal(await timer(), '0:10.00')
  await shot('moneybag')
  await down('w')
  await down('d')
  await advance(4)
  await up('d')
  await advance(176)
  await up('w')
  assert.equal(await page.textContent('#cash'), '$10,000')
  await shot('cash')
  await press('Escape')
  await advance(0)
  assert.ok(await page.locator('#pause').isVisible())
  await shot('paused')
  const parked = await page.screenshot()
  await advance(180)
  assert.equal(await timer(), '0:13.00')
  assert.ok(parked.equals(await page.screenshot()), 'field moved while paused')
  await press('j')
  await jukebox.waitFor()
  await press('j')
  await jukebox.waitFor({state:'hidden'})
  await advance(0)
  await advance(60)
  assert.ok(await page.locator('#pause').isVisible())
  assert.equal(await timer(), '0:13.00')
  console.log('Jukebox playback, frozen title and race, input isolation and prior pause passed.')
  await press('Escape')
  await advance(0)
  await advance(1020)
  assert.equal(await timer(), '0:30.00')
  const laps = (await page.locator('[data-lap]').allTextContents()).map(Number)
  assert.ok(laps.slice(1).every(n => n >= 2), 'CPU laps: ' + laps)
  await advance(1799)
  assert.equal(await timer(), '0:59.98')
  await advance(1)
  assert.equal(await timer(), '1:00.00')
  await advance(15)
  assert.equal(await timer(), '1:00.25')
  await capture('minute')
  await press('Space')
  await advance(2)
  assert.equal(await count(), 24)
  await press('r')
  await advance(0)
  await scene('grid')
  await identity('JOSH', 'Italy')
  assert.equal(await timer(), '0:00.00')
  assert.equal(await page.textContent('#cash'), '$0')
  assert.deepEqual(await page.locator('[data-lap]').allTextContents(), ['1','1','1','1'])
  assert.deepEqual(await page.locator('[data-nitro]').allTextContents(), ['25','25','25','25'])
  await down('w')
  await hide(true)
  await advance(180)
  await scene('grid')
  await hide(false)
  await advance(90)
  await scene('race')
  await press('f')
  await advance(1)
  assert.match(await stats(), /Speed +0 /, 'hiding the tab must release throttle')
  await up('w')
  await down('w')
  await advance(17)
  await press('Space')
  await advance(49, 1)
  assert.match(await stats(), /Air +ΔZ/)
  assert.equal(await count(), 24)
  await up('w')
  await press('f')
  await capture('race-jump')
  await down('Space')
  await advance(1)
  await page.locator('#mute').focus()
  await up('Space')
  await advance(1)
  assert.equal(await page.locator('kbd.down').count(), 0)
  await page.locator('#mute').blur()
  await press('Space')
  await advance(1)
  assert.equal(await count(), 22, 'focus changes must not latch nitro')
  console.log('Grid release, live HUD, cash, pause, CPU laps, nitro and race reset passed.')
}

async function replay() {
  await press('r')
  await advance(0)
  const s = createState()
  let held = ''
  for (const [ticks, keys] of drive) {
    const code = c => c === ' ' ? 'Space' : c.toLowerCase()
    for (const c of held) if (!keys.includes(c)) await up(code(c))
    for (const c of keys) if (!held.includes(c)) await down(code(c))
    held = keys
    for (let i = 0; i < ticks; i++) {
      step(s, {
        left: keys.includes('A'), right: keys.includes('D'),
        throttle: keys.includes('W'), nitro: keys.includes(' '),
      })
    }
    await advance(ticks)
    const telemetry = await stats()
    assert.ok(telemetry.startsWith('Tick ' + s.tick + ' '), telemetry)
    assert.ok(telemetry.includes('XY     ' + s.x.toFixed(2) + '  ' + s.y.toFixed(2)), telemetry)
    assert.ok(telemetry.includes('Hits   0'), telemetry)
  }
  for (const c of held) await up(c.toLowerCase())
  assert.equal(s.tick, 3510)
  console.log('Three circuits via Chrome keyboard matched simulation at all ' + drive.length + ' changes.')
}

// Substitute only the entry point for solo regression. No public query flag
// or alternate route lets a player bypass the normal game.
async function solo() {
  await page.route(url => url.pathname === '/main.ts', route => route.fulfill({
    contentType: 'application/javascript',
    body: "import { start } from '/game.ts'; start(true)",
  }))
  await page.reload()
  await advance(0)
  await press('f')
  await down('ArrowLeft')
  await advance(2)
  assert.match(await stats(), /Nose +3 /)
  await up('ArrowLeft')
  await down('ArrowRight')
  await advance(4)
  assert.match(await stats(), /Nose +189 /)
  await up('ArrowRight')
  await press('r')
  await advance(0)
  await down('w')
  await advance(45, 1)
  await down('Space')
  await advance(24, 1)
  assert.equal(await count(), 24)
  await up('Space')
  await press('f')
  assert.ok(await page.locator('aside').isHidden())
  await advance(20, 1)
  await capture('jump')
  await press('f')
  await advance(0)
  assert.match(await stats(), /Air +ΔZ/)
  await advance(100)
  assert.match(await stats(), /Hits +[1-9]/)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await advance(100)
  assert.match(await stats(), /Speed +0 /)
  await up('w')
  for (let i = 0; i < 26; i++) {
    await press('Space')
    await advance(2)
  }
  assert.equal(await count(), 0)
  await press('r')
  await advance(0)
  assert.equal(await count(), 25)
  assert.match(await stats(), /XY +140\.00 +220\.00/)
  console.log('Passed solo steering, jump, wall hit, blur, nitro, restart and debug checks.')
  await replay()
}

try {
  await alternate()
  await opening()
  await race()
  await solo()
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
