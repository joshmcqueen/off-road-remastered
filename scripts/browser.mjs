import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import drive from '../tests/drive.json' with {type:'json'}
import { createState, step } from '../src/physics.ts'

const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const base = new URL(url)
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw Error('Use a loopback URL')

const name = "Ivan 'Ironman' Stewart's Super Off Road (USA).nes"
for (const path of [name, '@fs/' + resolve(name), '@fs/' + resolve(name) + '?raw']) {
  const res = await fetch(new URL(encodeURI(path), base))
  assert.equal(res.status, 404, 'Dev server must reject .nes URLs')
}
console.log('ROM blocked at direct and Vite filesystem URLs.')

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
const count = () => page.locator('output').textContent()
const stats = () => page.locator('pre').textContent()

// Change only the cadence of requestAnimationFrame in the test browser.
// The simulation receives ordinary keyboard events. No game hooks are used.
async function deterministicClock() {
  await page.addInitScript(() => {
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
  await page.evaluate(() => document.fonts.ready)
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

try {
  // First capture actual animation and resizing under the browser's own clock.
  await page.goto(url)
  await page.locator('.meter i').first().waitFor({timeout: 8000})
  await page.evaluate(() => document.fonts.ready)
  await shot('fandango-16x9')
  assert.equal(await count(), '25')
  await page.setViewportSize({width:1200, height:900})
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await shot('fandango-4x3')
  await press('f')
  assert.ok(await page.locator('aside').isVisible())
  await down('ArrowUp')
  await page.waitForFunction(() => /Speed +55 /.test(document.querySelector('pre').textContent))
  await up('ArrowUp')
  await shot('diagnostics')
  await press('Escape')
  const still = await stats()
  await shot('paused')
  assert.equal(await stats(), still)
  await press('Escape')
  await page.waitForFunction(() => /Speed +0 /.test(document.querySelector('pre').textContent))

  await page.setViewportSize({width:1600, height:900})
  await deterministicClock()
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
  assert.equal(await count(), '24')
  await up('Space')
  await press('f')
  assert.ok(await page.locator('aside').isHidden())
  await advance(20, 1)
  await shot('jump')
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
  assert.equal(await count(), '00')
  await press('r')
  await advance(0)
  assert.equal(await count(), '25')
  assert.match(await stats(), /XY +140\.00 +220\.00/)
  console.log('Passed controls, coasting, jump, wall hit, blur, nitro, restart, pause and debug checks.')
  await replay()
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
