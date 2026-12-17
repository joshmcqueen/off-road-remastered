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
const option = index => page.locator(`[data-option="${index}"]`)

async function through(...scenes) {
  for (const next of scenes) {
    await press('Enter')
    await scene(next)
  }
}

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
  await page.keyboard.type('ml')
  await nameIs('ML')
  assert.equal(await page.getAttribute('#mute', 'aria-pressed'), 'false')
  await press('Backspace')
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
  await through('modes', 'qualifying')
  await press('Escape')
  await scene('modes')
  await press('Escape')
  await scene('country')
  assert.equal(await page.getAttribute('[data-country="3"]', 'aria-pressed'), 'true')
  await press('Escape')
  await nameIs('RFX')
  await press('Backspace')
  await press('Backspace')
  await nameIs('R')
  await key('FINISH').click()
  await through('country', 'flag', 'modes', 'qualifying', 'race1')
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
    // This seed places the first bag beside the lower-left turn.
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = a => a instanceof Uint32Array && a.length === 1 ? a.fill(1622) : random(a)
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

async function capture(name, checkLayout) {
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
    if (checkLayout) await checkLayout()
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

async function checkMenu() {
  const visible = await page.locator('#scene button, #course-preview canvas').evaluateAll(items =>
    items.every(item => {
      const box = item.getBoundingClientRect()
      return item.checkVisibility() && box.width > 0 && box.height > 0 &&
        box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight
    }))
  assert.ok(visible, 'Menu or course preview is clipped')
  assert.equal(await page.locator('[data-option][aria-current="true"]').count(), 1)
}

async function menus() {
  await scene('modes')
  assert.equal(await option(0).getAttribute('aria-current'), 'true')
  await page.mouse.click(2, 2)
  await advance(600)
  await scene('modes')
  await capture('modes', checkMenu)
  await press('ArrowDown')
  assert.equal(await option(1).getAttribute('aria-current'), 'true')
  await capture('modes-level-select', checkMenu)
  await press('Space')
  await scene('levels')
  await advance(600)
  assert.equal(await page.locator('[data-option]').count(), 1)
  assert.match(await option(0).textContent(), /Fandango/i)
  const preview = page.locator('#course-preview canvas')
  assert.ok(await preview.isVisible())
  assert.ok(await preview.evaluate(canvas => {
    const {width, height} = canvas
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
    return pixels.some((value, i) => i % 4 === 0 && value > 128)
  }), 'Missing course image')
  await capture('levels', checkMenu)
  await page.locator('[data-back]').click()
  await scene('modes')
  await option(2).click()
  await scene('custom')
  await page.mouse.move(0, 0)
  await advance(600)
  assert.match(await page.textContent('#scene'), /No custom tracks yet/i)
  await capture('custom', checkMenu)
  await press('Escape')
  await scene('modes')
  await option(0).click()
  await page.mouse.move(0, 0)
  await scene('qualifying')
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
  await menus()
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
  // Browsing takes no ticks from the existing 90-tick countdown.
  await down('l')
  await down('l')
  await up('l')
  await scene('levels')
  await advance(180)
  await capture('levels-in-run', checkMenu)
  await press('Escape')
  await scene('grid')
  await advance(0)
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
  await page.locator('#controls [data-levels]').click()
  await scene('levels')
  await advance(180)
  await press('Escape')
  await scene('race')
  await advance(0)
  assert.equal(await timer(), '0:01.00')
  assert.equal(await page.locator('kbd.down').count(), 0)

  // Open mid-drive. Space can activate a track but must never spend a nitro.
  await press('j')
  await jukebox.waitFor()
  await jukebox.locator('.pick').first().focus()
  await press('Space')
  await press('r')
  await press('l')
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
  await capture('moneybag')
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
  await capture('paused')
  const parked = await page.screenshot()
  await advance(180)
  assert.equal(await timer(), '0:13.00')
  assert.ok(parked.equals(await page.screenshot()), 'field moved while paused')
  await page.locator('#pause [data-levels]').click()
  await scene('levels')
  await option(1).click()
  await scene('exitRun')
  await page.mouse.move(0, 0)
  await capture('exit-run', checkMenu)
  await press('Escape')
  await scene('levels')
  await page.locator('[data-back]').click()
  await scene('race')
  await advance(0)
  await advance(60)
  assert.ok(await page.locator('#pause').isVisible())
  assert.equal(await timer(), '0:13.00')
  assert.equal(await page.textContent('#cash'), '$10,000')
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
  await capture('nitro-pickup')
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

async function checkPodium() {
  const lineup = await page.locator('.ceremony article').evaluateAll(cards => cards.map(card => {
    const portrait = card.querySelector('.portrait')
    const image = portrait.querySelector('img.podium-pair')
    const box = portrait.getBoundingClientRect()
    return {
      driver: Number(card.dataset.driver), pose: image.dataset.pose,
      name: card.querySelector('strong').textContent.trim().split(/\s+/).at(-1),
      flag: card.querySelector('.country-flag').getAttribute('aria-label'),
      visible: image.naturalWidth > 0 && image.checkVisibility() && box.width > 0 && box.height > 0 &&
        box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
    }
  }))
  assert.deepEqual(lineup.map(p => p.driver).sort(), [0,1,2,3])
  assert.deepEqual(lineup.map(p => p.pose), ['winner','placed','placed','placed'])
  for (const pair of lineup) {
    assert.ok(pair.visible, 'Missing or clipped podium pair for driver ' + pair.driver)
    assert.equal(pair.name, pair.driver ? 'IVAN' : 'JOSH')
    assert.equal(pair.flag, pair.driver ? 'Leland' : 'Italy')
  }
}

async function progression() {
  // Stop driving and let a real rival take the flag.
  for (let i = 0; i < 101 && await page.getAttribute('body','data-scene') === 'race'; i++) await advance(60,15)
  await scene('finish')
  await press('Enter')
  await scene('podium')
  assert.match(await page.locator('.ceremony strong').first().textContent(), /IVAN/)
  await capture('rival-podium', checkPodium)
  await through('points', 'total')
  await capture('total')
  await advance(181)
  await scene('modes')

  // Playwright-only fixture. Stage the last crossing and both modes' timeouts
  // without exposing cheats or alternate inputs in the production game.
  const match = u => u.pathname === '/race.ts'
  await page.route(match, async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('export function createRace(', 'function makeRace(')
    assert.ok(body.includes('function makeRace('))
    await route.fulfill({response, body:body + `
      export function createRace(...args) {
        const r = makeRace(...args)
        if (r.mode === 'free' && r.number === 1) {
          r.laps[0] = 4
          r.gates[0] = 12
          r.trucks[0].x = 122
          r.trucks[0].speed = 55
          r.trucks[0].nitros = 21
          r.ticks = 4589
          r.cash[0] = 50000
        }
        if (r.mode === 'original' || r.number === 3) r.ticks = 5999
        return r
      }`})
  })
  await page.reload()
  await advance(0)
  await through('title', 'players', 'shop')
  await page.keyboard.type('josh')
  await through('trophies', 'country', 'flag', 'modes')
  await option(1).click()
  await scene('levels')
  await option(0).click()
  await scene('grid')
  await identity('JOSH', 'Italy')
  await advance(0)
  await advance(91)
  await scene('finish')
  await capture('finish')
  await advance(120)
  await scene('podium')
  await capture('podium', checkPodium)
  assert.match(await page.locator('.ceremony strong').first().textContent(), /JOSH/)
  await hide(true)
  await advance(500)
  await hide(false)
  await scene('podium')
  await press('j')
  await advance(500)
  await press('j')
  await advance(0)
  await scene('podium')
  await advance(421)
  await scene('points')
  assert.match(await page.textContent('.points-card'), /Wins 200 points/)
  await capture('points')
  await advance(181)
  await scene('upgrades')
  const balance = () => page.locator('.shop-cash > span').first().textContent()
  assert.equal(await balance(), '200000')
  await capture('speed-shop')
  await press('Enter')
  assert.equal(await balance(), '190000')
  await press('ArrowRight')
  await press('Space')
  assert.equal(await balance(), '110000')
  await page.locator('[data-part="3"]').click()
  assert.equal(await balance(), '10000')
  await press('Enter')
  assert.equal(await balance(), '10000')
  await capture('upgrades')
  await press('ArrowDown')
  assert.equal(await page.getAttribute('[data-part="5"]', 'aria-label'), 'Level Select')
  await through('levels')
  await press('Escape')
  await scene('upgrades')
  assert.equal(await balance(), '10000')
  await press('l')
  await scene('levels')
  await through('grid')
  await advance(0)
  await capture('second-grid')
  assert.equal(await count(),22)
  await press('f')
  await down('w')
  await advance(91)
  assert.match(await stats(), /Speed +2 /)
  await up('w')
  await press('Space')
  await advance(1)
  assert.equal(await count(),21)
  await press('r')
  await advance(0)
  assert.equal(await count(),22)
  await press('f')
  await advance(90)
  await press('Space')
  await advance(1)
  assert.equal(await count(),21)
  // Confirming the same track must create a fresh grid from the settled
  // inventory. Advancing to race 3 prematurely would trigger the timeout.
  await press('l')
  await scene('levels')
  await through('grid')
  await advance(0)
  assert.equal(await count(),22)
  assert.equal(await timer(), '0:00.00')
  await advance(90)
  for (let i = 0; i < 101 && await page.getAttribute('body','data-scene') === 'race'; i++) await advance(60,15)
  await scene('finish')
  await through('podium','points','upgrades')
  await page.locator('[data-part="5"]').click()
  await scene('levels')
  await through('grid')
  await advance(0)
  await advance(91)
  await scene('timeout')
  await capture('timeout')
  await advance(181)
  await scene('upgrades')
  assert.equal(await page.locator('.parts').count(),1)
  await press('l')
  await scene('levels')
  await press('ArrowDown')
  await through('exitRun')
  await option(1).click()
  await scene('modes')
  await option(0).click()
  await scene('qualifying')
  await through('race1','grid')
  await advance(0)
  await identity('JOSH', 'Italy')
  assert.equal(await count(),25)
  await advance(91)
  await scene('timeout')
  await through('upgrades')
  assert.equal(await balance(), '0')
  assert.equal(await page.getAttribute('[data-part="5"]', 'aria-label'), 'Retry')
  await capture('retry')
  await page.locator('.speed-shop [data-levels]').click()
  await scene('levels')
  await press('Escape')
  await scene('upgrades')
  await page.locator('[data-part="5"]').click()
  await scene('ready')
  await advance(61)
  await scene('nextRace')
  assert.ok(await page.getByRole('img', {name:'Race 1', exact:true}).isVisible())
  await through('grid')
  await press('l')
  await scene('levels')
  await through('grid')
  await advance(0)
  await advance(91)
  await scene('finish') // Free play wins the staged race. Original would time out.
  await page.unroute(match)
  console.log('Original completion, free play, upgrades, inventory reset, timeout, retry and mode switching passed.')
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
  await progression()
  await solo()
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
