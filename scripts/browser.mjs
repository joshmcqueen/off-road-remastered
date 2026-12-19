import { chromium } from 'playwright'
import { mkdir, realpath } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import pkg from '../package.json' with {type:'json'}
import drive from '../tests/drive.json' with {type:'json'}
import effects from '../src/generated/effects.json' with {type:'json'}
import { createState, step } from '../src/physics.ts'
import { getCircuit } from '../src/circuit.ts'
import { nesCourses, snesCourses } from '../src/courses.ts'

const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const base = new URL(url)
const version = pkg.version.replace(/\.0$/, '')
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw Error('Use a loopback URL')

for (const name of [
  "Ivan 'Ironman' Stewart's Super Off Road (USA).nes",
  "roms/Ivan 'Ironman' Stewart's Super Off Road (USA).nes",
  'roms/Super Off Road (USA).sfc', 'roms/test.SFC', 'roms/test.smc', 'roms/test.SMC',
  'reference-assets/nes-gameplay.mov', 'reference-assets/snes-gameplay.mov', 'gameplay.mov',
]) {
  const paths = new Set([resolve(name), await realpath(name).catch(() => resolve(name))])
  const routes = [name, ...Array.from(paths, path => '@fs/' + path)]
  for (const route of routes) {
    for (const suffix of ['', '?raw']) {
      const res = await fetch(new URL(encodeURI(route) + suffix, base))
      assert.equal(res.status, 404, 'Dev server must reject ' + route + suffix)
    }
  }
}
console.log('NES, SNES and source videos blocked at direct and Vite filesystem URLs.')

const browser = await chromium.launch({channel:'chrome'})
const page = await browser.newPage({viewport: {width:1600, height:900}})
const errors = []
page.on('console', msg => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('request', req => assert.equal(new URL(req.url()).origin, base.origin))
page.on('pageerror', e => errors.push(e.message))
await mkdir('artifacts/courses', {recursive:true})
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
const about = page.locator('#about-game[open]')
const platform = id => page.locator(`[data-platform="${id}"]`)
const choices = page.locator('#scene [data-course]')
const card = course => page.locator(`#scene [data-course="${course.id}"]`)

async function sharePreview() {
  const meta = key => page.locator(`meta[property="${key}"], meta[name="${key}"]`).getAttribute('content')
  const site = new URL(await meta('og:url'))
  const image = new URL(await meta('og:image'))
  assert.equal(site.protocol, 'https:')
  assert.equal(image.origin, site.origin)
  assert.equal(await meta('twitter:card'), 'summary_large_image')
  assert.equal(await meta('twitter:image'), image.href)
  // Test the local file without contacting the live site.
  const size = await page.evaluate(async path => {
    const img = new Image()
    img.src = path
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }, image.pathname)
  assert.deepEqual(size, [Number(await meta('og:image:width')), Number(await meta('og:image:height'))])
}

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
  // Hold back a course cue. An early start must wait for it, then count once.
  const gate = Promise.withResolvers()
  const delayed = '**/music/03-fandango.wav'
  await page.route(delayed, async route => { await gate.promise; await route.continue() })
  const sounds = []
  const record = req => {
    if (req.resourceType() === 'fetch' && req.url().endsWith('.wav')) sounds.push(req.url())
  }
  page.on('request', record)
  await page.goto(url)
  await page.waitForFunction(() => {
    const progress = document.querySelector('#load-progress')
    return progress.max > 1 && progress.value === progress.max - 1
  })
  await scene('loading')
  await sharePreview()
  assert.equal(await page.textContent('#loading .version'), 'Version ' + version)
  assert.equal(new Set(sounds).size, 19 + 10)
  assert.ok(await page.locator('#start').isHidden())
  for (const width of [1200, 1600]) {
    await page.setViewportSize({width, height:900})
    await shot(width === 1200 ? 'loading-4x3' : 'loading-16x9')
  }
  // Observe real Web Audio starts on this page only. The next reload clears the probe.
  await page.evaluate(() => {
    window.played = []
    window.themes = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      if (!this.loop) window.played.push(this.buffer)
      else if (this.loopEnd) window.themes.push(Math.round(this.buffer.duration))
    }
  })
  await press('Space')
  await scene('loading')
  gate.resolve()
  await page.locator('#scene .credits').waitFor()
  await page.unroute(delayed)
  await down('Enter')
  await down('Enter') // auto-repeat mustn't skip the next screen
  await up('Enter')
  await scene('title')
  assert.deepEqual(await page.evaluate(() => window.themes), [88])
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
  await page.keyboard.type('mli')
  await nameIs('MLI')
  await page.locator('#about').click()
  await about.waitFor()
  await press('i')
  await about.waitFor({state:'hidden'})
  await nameIs('MLI')
  assert.equal(await page.getAttribute('#mute', 'aria-pressed'), 'false')
  await press('Backspace')
  await press('Backspace')
  await press('Backspace')
  await page.keyboard.type('rfwadx')
  await nameIs('RFWAD')
  assert.ok(await page.locator('aside').isHidden())
  await press('Backspace')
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
  await through('levels')
  await press('Escape')
  await scene('country')
  assert.equal(await page.getAttribute('[data-country="3"]', 'aria-pressed'), 'true')
  await press('Escape')
  await nameIs('RFX')
  await press('Backspace')
  await press('Backspace')
  await nameIs('R')
  await key('FINISH').click()
  await through('country', 'flag', 'levels')
  await down('Space')
  await scene('grid')
  assert.equal(await page.getAttribute('#play canvas', 'data-course'), snesCourses[0].id)
  assert.deepEqual(await page.evaluate(() => window.themes), [88, 74])
  page.off('request', record)
  assert.equal(sounds.length, 29, 'Playback fetched audio again after loading')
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

  // Compare against fresh decodes at the preloaded buffers' native sample rate.
  const expected = ['confirm', 'move', 'type', 'launch', 'nitro']
  const played = await page.evaluate(async clips => {
    if (!window.played.length) return []
    const context = new OfflineAudioContext(1, 1, window.played[0].sampleRate)
    const names = []
    for (const {name, file} of clips) {
      const bytes = await (await fetch('./generated/effects/' + file)).arrayBuffer()
      const reference = (await context.decodeAudioData(bytes)).getChannelData(0)
      if (window.played.some(buffer => {
        if (buffer.length !== reference.length) return false
        return buffer.getChannelData(0).every((v, i) => v === reference[i])
      })) names.push(name)
    }
    return names
  }, effects.filter(effect => expected.includes(effect.name)))
  for (const name of expected) assert.ok(played.includes(name), 'Missing NES effect: ' + name)
  console.log('Preloading, title and grid cues, pointer, skip, edit, back, key isolation, launch and NES effects passed.')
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
  await page.locator('#start').waitFor()
  await capture('ready')
  await page.locator('#start').click()
  await scene('credits')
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

async function readAbout() {
  await down('i')
  await down('i') // auto-repeat must leave the page open
  await up('i')
  await about.waitFor()
  assert.equal(await about.locator('.about-bar span').textContent(), 'About · v' + version)
  await press('j')
  assert.ok(await jukebox.isHidden())
  await capture('about', async () => {
    assert.ok(await about.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth))
  })
  await advance(360)
  await scene('title')
  await page.locator('#close-about').click()
  await about.waitFor({state:'hidden'})
  await advance(0)
  await scene('title')
}

async function previewMusic() {
  await page.locator('#music').click()
  await jukebox.waitFor()
  await press('i')
  assert.ok(await about.isHidden())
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
  const visible = await page.locator('#scene button, #course-preview img').evaluateAll(items =>
    items.every(item => {
      const box = item.getBoundingClientRect()
      return item.checkVisibility() && box.width > 0 && box.height > 0 &&
        box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight
    }))
  assert.ok(visible, 'Menu or course preview is clipped')
  assert.equal(await page.locator('[data-platform][aria-selected="true"]').count(), 1)
}

async function checkCatalog(courses, selected) {
  const system = courses[0].platform
  assert.equal(await platform(system).getAttribute('aria-selected'), 'true')
  assert.deepEqual(await choices.evaluateAll(items => items.map(item => item.dataset.course)),
    courses.map(course => course.id))
  assert.equal(await page.locator('[data-course][aria-current="true"]').count(), 1)
  assert.equal(await card(selected).getAttribute('aria-current'), 'true')
  assert.equal(await card(selected).getAttribute('aria-label'), selected.name)
  const preview = page.locator('#course-preview img')
  await preview.evaluate(img => img.decode())
  assert.ok(await preview.isVisible())
  const src = await preview.getAttribute('src')
  assert.ok(src.includes(`/${system}-${selected.index}.png`), 'Wrong preview for ' + selected.id)
  assert.equal(await card(selected).locator('img').getAttribute('src'), src)
}

async function menus() {
  await scene('levels')
  assert.equal(nesCourses.length, 8)
  assert.equal(snesCourses.length, 16)
  assert.doesNotMatch(await page.textContent('#scene'), /Original Game|Game Mode/i)
  const tabs = page.locator('#scene [role="tab"]')
  assert.deepEqual(await tabs.evaluateAll(items => items.map(item => item.dataset.platform)), ['snes', 'nes', 'custom'])
  assert.deepEqual((await tabs.allTextContents()).map(label => label.trim()), ['SNES TRACKS', 'NES TRACKS', 'CUSTOM'])
  await page.mouse.click(2, 2)
  await advance(600)
  await scene('levels')
  await checkCatalog(snesCourses, snesCourses[0])
  await capture('levels', checkMenu)
  await press('ArrowUp')
  await press('ArrowRight')
  await press('ArrowDown')
  await press('ArrowRight')
  await checkCatalog(nesCourses, nesCourses[1])
  await capture('levels-nes', checkMenu)
  await press('a')
  await checkCatalog(snesCourses, snesCourses[1])
  await capture('levels-snes', checkMenu)
  const blaster = snesCourses.find(course => course.id === 'snes-blaster')
  await card(blaster).hover()
  await page.mouse.move(0, 0)
  await checkCatalog(snesCourses, blaster)
  assert.equal(await choices.locator('.blaster-map').count(), 1)
  // Both sponsor panels need readable ink on enamel. The two corner
  // sections should have dark seating and leave the track unobstructed.
  const details = await page.locator('#course-preview canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d'), scale = canvas.width / 256
    function sample(x, y, w, h) {
      const { data } = ctx.getImageData(x * scale, y * scale, w * scale, h * scale)
      let dark = 0, light = 0, clear = 0
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i + 3]) clear++
        else if (data[i + 1] < 105) dark++
        else if (data[i + 1] > 190) light++
      }
      const n = data.length / 4
      return { dark: dark / n, light: light / n, clear: clear / n }
    }
    return {
      signs: [sample(39, 1, 62, 9), sample(158, 1, 76, 9)],
      stands: [sample(2, 3, 10, 12), sample(244, 177, 10, 12)],
      road: sample(100, 40, 60, 100),
    }
  })
  for (const sign of details.signs) assert.ok(sign.dark > .15 && sign.light > .3)
  for (const stand of details.stands) assert.ok(stand.dark > .5)
  assert.equal(details.road.clear, 1)
  await capture('levels-blaster', async () => {
    await checkMenu()
    for (const view of [card(blaster), page.locator('#course-preview')]) {
      const flags = view.locator('.blaster-map svg')
      assert.equal(await flags.locator('polygon').count(), 4 * 6)
      assert.deepEqual(await flags.boundingBox(), await view.locator('img').boundingBox())
    }
  })
  await card(snesCourses.at(-1)).hover()
  await checkCatalog(snesCourses, snesCourses.at(-1))
  assert.equal(await page.locator('#course-preview .blaster-map').count(), 0)
  await platform('custom').click()
  await page.mouse.move(0, 0)
  await press('Enter')
  await advance(600)
  await scene('levels')
  assert.equal(await platform('custom').getAttribute('aria-selected'), 'true')
  assert.equal(await choices.count(), 0)
  assert.match(await page.textContent('#scene'), /No custom tracks yet/i)
  await capture('custom', checkMenu)
  await platform('nes').click()
  await checkCatalog(nesCourses, nesCourses[0])
  await page.mouse.move(0, 0)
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
  await readAbout()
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
  await page.keyboard.type('ie')
  await nameIs('JOSIE')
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
  await press('Space')
  await scene('grid')
  await advance(0)
  console.log('Opening, hidden timers, mute, JOSIE and Italy passed.')
}

async function race() {
  await advance(18)
  await identity('JOSIE', 'Italy')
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
  await page.locator('#about').click()
  await about.waitFor()
  await press('r')
  await press('l')
  await press('Space')
  await advance(180)
  await scene('race')
  assert.equal(await timer(), '0:01.00')
  assert.equal(await page.locator('kbd.down').count(), 0)
  await press('Escape')
  await about.waitFor({state:'hidden'})
  await advance(0)
  assert.ok(await page.locator('#pause').isHidden())
  assert.equal(await count(), 25)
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
  await press('a')
  assert.equal(await platform('snes').getAttribute('aria-selected'), 'true')
  await page.locator('[data-back]').click()
  await scene('race')
  await advance(0)
  await advance(60)
  assert.ok(await page.locator('#pause').isVisible())
  assert.equal(await timer(), '0:13.00')
  assert.equal(await page.textContent('#cash'), '$10,000')
  await press('i')
  await about.waitFor()
  await press('Escape')
  await about.waitFor({state:'hidden'})
  await advance(0)
  await advance(60)
  assert.ok(await page.locator('#pause').isVisible())
  assert.equal(await timer(), '0:13.00')
  await press('j')
  await jukebox.waitFor()
  await press('j')
  await jukebox.waitFor({state:'hidden'})
  await advance(0)
  await advance(60)
  assert.ok(await page.locator('#pause').isVisible())
  assert.equal(await timer(), '0:13.00')
  console.log('About, jukebox playback, frozen title and race, input isolation and prior pause passed.')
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
  await identity('JOSIE', 'Italy')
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
    assert.equal(pair.name, pair.driver ? 'IVAN' : 'JOSIE')
    assert.equal(pair.flag, pair.driver ? 'Leland' : 'Italy')
  }
}

// Sample the track area independently of the DOM HUD. A new name on the same
// scene (or a blank WebGL drawing buffer) must not pass the course sweep.
async function fieldSample() {
  return page.evaluate(() => {
    const field = document.querySelector('#play canvas')
    const sample = document.createElement('canvas')
    sample.width = 40
    sample.height = 30
    const context = sample.getContext('2d')
    window.paint(0)
    context.drawImage(field, field.width * .22, field.height * .2,
      field.width * .56, field.height * .56, 0, 0, sample.width, sample.height)
    return Array.from(context.getImageData(0, 0, sample.width, sample.height).data)
  })
}

async function checkHeading() {
  const label = page.locator('.hud-course h1')
  const fits = await label.evaluate(title => {
    const range = document.createRange()
    range.selectNodeContents(title)
    const box = range.getBoundingClientRect(), parent = title.parentElement.getBoundingClientRect()
    return box.width > 0 && box.left >= parent.left && box.right <= parent.right &&
      box.top >= parent.top && box.bottom <= parent.bottom
  })
  assert.ok(fits, 'Clipped HUD label: ' + await label.textContent())
}

// The preview and race share a source image, but the race also filters
// the paint into a beveled texture. Check the finished panels before lighting.
async function checkRail(course, points) {
  const samples = await page.locator('#course-preview img').evaluate(async (img, {course, points}) => {
    const {getCircuit} = await import('/circuit.ts')
    const {paintTrack} = await import('/trackTexture.ts')
    const {texture} = paintTrack(img, getCircuit(course))
    const ctx = texture.image.getContext('2d'), scale = texture.image.width / 256
    const samples = points.map(([x, y]) =>
      Array.from(ctx.getImageData((x + .5) * scale, (y + .5) * scale, 1, 1).data))
    texture.dispose()
    return samples
  }, {course, points})
  for (const [i, [x, y, ink]] of points.entries()) {
    const [r, g, b] = samples[i]
    const matches = ink === 'red' ? r > 140 && g < 80 && b < 80 : r > 160 && g > 140 && b > 120
    assert.ok(matches, `${course.name} missing ${ink} rail at (${x}, ${y}): ${samples[i]}`)
  }
}

// Render legal wall contacts through the real camera and depth buffer.
// Sample the same part of a white panel that a tire would otherwise cover.
async function checkOcclusion() {
  const pixels = await page.evaluate(async () => {
    const {createRenderer} = await import('/renderer.ts')
    const {createRace} = await import('/race.ts')
    const {Session} = await import('/session.ts')
    const {originalCourses} = await import('/courses.ts')
    const {courseImage} = await import('/courseImage.ts')
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'width:1600px;height:900px;visibility:hidden'
    document.body.appendChild(canvas)
    const view = createRenderer(canvas)
    const session = new Session()
    const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently:true})
    const samples = {}
    async function sample(id, x, y, points, lift = 0) {
      const course = originalCourses.find(c => c.id === id)
      session.selectCourse(course)
      // Ensure the artwork is ready for the very first frame of this pose.
      const image = new Image()
      image.src = courseImage(course)
      await image.decode()
      const race = createRace(session)
      if (!race.circuit.isDrivable(x, y)) throw Error('Off-road test position on ' + id)
      const ground = race.circuit.elevation(x, y)
      Object.assign(race.trucks[0], {x, y, ground, z:ground + lift, airborne:!!lift, facing:0, travel:0})
      view.render(race, 1/60, false)
      const snes = course.platform === 'snes'
      const sy = canvas.height / (snes ? 242 : 228), sx = sy * (snes ? 1.22 : 1.16)
      for (const [name, [u, row]] of Object.entries(points)) {
        const left = canvas.width / 2 + (u - 128) * sx
        const top = (row + (snes ? 32 : 30)) * sy
        ctx.drawImage(canvas, Math.floor(left) - 1, Math.floor(top) - 1, 3, 3, 0, 0, 1, 1)
        samples[name] = Array.from(ctx.getImageData(0, 0, 1, 1).data)
      }
    }
    await sample('snes-wipeout', 112, 57.75, {divider:[117.5, 35.5], hood:[108.5, 29.5]})
    await sample('snes-wipeout', 112, 92.25, {inFront:[116.5, 55.5]})
    await sample('snes-wipeout', 112, 57.75, {airborne:[112, 27]}, 6)
    await sample('snes-huevos-grande', 128, 122.5, {bank:[132.5, 68.5]})
    await sample('fandango', 86, 121.75, {straight:[82.5, 25.5]})
    await sample('wipeout', 112, 111.25, {dip:[107.5, 34.5]})
    canvas.remove()
    return samples
  })
  for (const key of ['divider', 'bank', 'straight', 'dip']) {
    const [r,g,b] = pixels[key]
    assert.ok(r > 150 && g > 130 && b > 110, `Expected white rail at ${key}, got ${pixels[key]}`)
  }
  for (const key of ['hood', 'inFront', 'airborne']) {
    const [r,g,b] = pixels[key]
    assert.ok(r > 150 && g < 75 && b > 70, `Expected visible pink truck at ${key}, got ${pixels[key]}`)
  }
  console.log('NES and SNES rail occlusion, near-side visibility and jump clearance passed.')
}

async function courses() {
  const samples = new Set()
  await press('l')
  await scene('levels')
  for (const list of [nesCourses, snesCourses]) {
    await platform(list[0].platform).click()
    for (const course of list) {
      await card(course).click()
      await scene('grid')
      await advance(0)
      await page.evaluate(() => Promise.all(document.querySelector('#play').getAnimations().map(a => a.finished)))
      assert.equal(await page.textContent('.hud-course h1'), course.name)
      assert.equal(await page.getAttribute('#play canvas', 'data-course'), course.id)
      assert.equal(await timer(), '0:00.00')
      assert.deepEqual(await page.locator('[data-lap]').allTextContents(), ['1','1','1','1'])
      await shot('courses/' + course.id)
      await checkHeading()
      const pixels = await fieldSample()
      assert.ok(new Set(pixels).size > 32, 'Missing track surface: ' + course.id)
      const sample = Buffer.from(pixels).toString('base64')
      assert.ok(!samples.has(sample), 'Repeated track surface: ' + course.id)
      samples.add(sample)
      if (['blaster', 'big-dukes', 'snes-blaster', 'snes-fandango', 'snes-hurricane-gulch',
        'snes-volcano-valley', 'snes-cuttoff-pass', 'snes-huevos-grande'].includes(course.id)) {
        await capture(course.id, checkHeading)
      }
      await press('f')
      await advance(0)
      const { x, y, heading } = getCircuit(course).world.spawn
      const facing = heading === 96 ? 'right' : 'left'
      assert.ok((await page.getAttribute('#play canvas', 'aria-label')).includes('facing ' + facing))
      const spawn = 'XY     ' + x.toFixed(2) + '  ' + y.toFixed(2)
      const grid = await stats()
      assert.ok(grid.includes(spawn), 'Wrong grid coordinates: ' + course.id)
      assert.ok(grid.includes('Nose   ' + heading + ' '), 'Wrong grid direction: ' + course.id)
      if (course.id === 'snes-blaster') await capture('snes-diagnostics')
      await down('w')
      await advance(120)
      await up('w')
      await scene('race')
      assert.equal(await timer(), '0:00.50')
      const driving = await stats()
      assert.doesNotMatch(driving, /NaN|Infinity/)
      assert.match(driving, /^XY +[\d.-]+ +[\d.-]+$/m)
      assert.ok(!driving.includes(spawn), 'Truck did not leave grid: ' + course.id)
      await press('f')
      await press('l')
      await scene('levels')
      await checkCatalog(list, course)
      if (course.id === 'snes-cuttoff-pass') {
        await checkRail(course, [[102,38,'red'], [107,30,'white'], [113,29,'red'], [124,38,'white']])
        await capture('levels-cuttoff-pass', checkMenu)
      } else if (course.id === 'snes-huevos-grande') {
        await checkRail(course, [[190,87,'red'], [196,88,'white'], [201,89,'white'], [206,90,'red']])
      }
    }
  }
  console.log('All 24 course grids, layouts, HUD names, launches and active course previews passed.')
  await checkOcclusion()
}

async function progression() {
  // Stop driving and let a real rival take the flag.
  for (let i = 0; i < 101 && await page.getAttribute('body','data-scene') === 'race'; i++) await advance(60,15)
  await scene('finish')
  await press('Enter')
  await scene('podium')
  assert.match(await page.locator('.ceremony strong').first().textContent(), /IVAN/)
  await capture('rival-podium', checkPodium)
  await through('points', 'upgrades')
  await courses()

  // Playwright-only fixture. Stage the last crossing and a later timeout
  // without exposing cheats or alternate inputs in the production game.
  const match = u => u.pathname === '/race.ts'
  await page.route(match, async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('export function createRace(', 'function makeRace(')
    assert.ok(body.includes('function makeRace('))
    await route.fulfill({response, body:body + `
      export function createRace(...args) {
        const r = makeRace(...args)
        if (r.number === 1) {
          r.laps[0] = 4
          r.gates[0] = 12
          r.trucks[0].x = 122
          r.trucks[0].speed = 55
          r.trucks[0].nitros = 21
          r.ticks = 4589
          r.cash[0] = 50000
        }
        if (r.number === 3) r.ticks = 5999
        return r
      }`})
  })
  await page.reload()
  await page.locator('#start').waitFor()
  await press('Enter')
  await scene('credits')
  await advance(0)
  await through('title', 'players', 'shop')
  await page.keyboard.type('josie')
  await through('trophies', 'country', 'flag', 'levels')
  await platform('nes').click()
  await card(nesCourses[0]).click()
  await scene('grid')
  await identity('JOSIE', 'Italy')
  await advance(0)
  await advance(91)
  await scene('finish')
  await capture('finish')
  await advance(120)
  await scene('podium')
  await capture('podium', checkPodium)
  assert.match(await page.locator('.ceremony strong').first().textContent(), /JOSIE/)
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
  // Cross the platform boundary and come back without settling either race.
  // Advancing to race 3 prematurely would trigger the staged timeout.
  await press('l')
  await scene('levels')
  await platform('snes').click()
  await card(snesCourses[1]).click()
  await scene('grid')
  await advance(0)
  assert.equal(await count(),22)
  await advance(91)
  await scene('race')
  await press('l')
  await scene('levels')
  await platform('nes').click()
  await card(nesCourses[0]).click()
  await scene('grid')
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
  assert.equal(await page.getAttribute('[data-part="5"]', 'aria-label'), 'Level Select')
  const cash = await balance()
  await page.locator('[data-part="5"]').click()
  await scene('levels')
  await press('Escape')
  await scene('upgrades')
  assert.equal(await balance(), cash)
  await press('l')
  await scene('levels')
  await through('grid')
  await advance(0)
  await identity('JOSIE', 'Italy')
  await advance(91)
  await scene('race')
  await page.unroute(match)
  console.log('Rival and player results, upgrades, inventory carryover, timeout and track switching passed.')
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
