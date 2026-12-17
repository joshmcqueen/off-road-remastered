import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keys, Setup } from '../src/setup.ts'
import { createRace } from '../src/race.ts'
import { nesCourses, snesCourses, customCourses } from '../src/courses.ts'
import { shopOrder } from '../src/session.ts'

function shop() {
  const setup = new Setup()
  for (const key of ['Enter', ' ', 'Enter']) setup.press(key)
  assert.equal(setup.scene, 'shop')
  return setup
}

test('attract cards advance, interactive screens wait, one action advances one card', () => {
  const s = new Setup()
  s.advance(3599)
  assert.equal(s.scene, 'credits')
  s.advance(1)
  assert.equal(s.scene, 'title')
  s.advance(4700)
  s.advance(60000)
  assert.equal(s.scene, 'players')
  s.press(' ')
  s.advance(60000)
  assert.equal(s.scene, 'shop')
  for (const c of 'jOsie') s.press(c)
  assert.equal(s.press('x'), 'error')
  assert.equal(s.name, 'JOSIE')
  s.press('Enter')
  assert.equal(s.scene, 'trophies')
  s.advance(1200)
  s.advance(60000)
  assert.equal(s.scene, 'country')
  s.press('Enter')
  assert.equal(s.scene, 'flag')
  assert.equal(s.country, 0)
  s.advance(1000)
  s.advance(60000)
  assert.equal(s.scene, 'levels')
  assert.equal(s.collection.id, 'snes')
  assert.equal(s.courseIndex, 0)
  s.press('Enter')
  assert.equal(s.scene, 'grid')
  assert.equal(s.session.course, snesCourses[0])
})

test('direct keys, backtracking and alternate country', () => {
  const s = shop()
  for (const key of ['R','f','w','a','Backspace','D']) s.press(key)
  assert.equal(s.name, 'RFWD')
  s.press('Enter')
  s.press(' ')
  s.press('ArrowUp')
  assert.equal(s.country, 7)
  s.press('ArrowRight')
  s.press('ArrowDown')
  s.press('Enter')
  s.press('Enter')
  assert.equal(s.scene, 'levels')
  for (const scene of ['country','shop','players']) {
    s.press('Escape')
    assert.equal(s.scene, scene)
  }
  s.press('Enter')
  assert.equal(s.name, 'RFWD')
  assert.equal(s.country, 1)
})

function levels() {
  const s = shop()
  for (const key of ['l', 'Enter', 'Enter', 'ArrowDown', 'Enter', 'Enter']) s.press(key)
  assert.equal(s.scene, 'levels')
  assert.equal(s.name, 'L')
  assert.equal(s.country, 1)
  return s
}

test('every course starts its own grid and reopens on the active card', () => {
  assert.equal(nesCourses.length, 8)
  assert.equal(snesCourses.length, 16)
  const s = levels()
  for (const [tab, courses] of [snesCourses, nesCourses].entries()) {
    assert.equal(s.selectCollection(tab), 'move')
    assert.equal(s.collection.courses, courses)
    assert.equal(s.selectCourse(courses.length), undefined)
    for (const [index, course] of courses.entries()) {
      assert.equal(s.selectCourse(index), 'confirm')
      assert.equal(s.scene, 'grid')
      assert.equal(s.session.course, course)
      assert.equal(s.session.number, 1)
      assert.equal(s.selectCourse(0), undefined)
      s.press('l')
      assert.equal(s.scene, 'levels')
      assert.equal(s.collectionIndex, tab)
      assert.equal(s.courseIndex, index)
      assert.equal(s.onTabs, false)
    }
  }
})

test('arrow keys navigate rows, wrap through tabs and confirm the selected SNES track', () => {
  const s = levels()
  s.press('ArrowDown')
  assert.equal(s.courseIndex, 4)
  s.press('ArrowUp')
  s.press('ArrowUp')
  assert.equal(s.onTabs, true)
  s.press('ArrowLeft')
  assert.equal(s.collection.id, 'custom')
  s.press('ArrowLeft')
  assert.equal(s.collection.courses, nesCourses)
  s.press('ArrowLeft')
  assert.equal(s.collection.id, 'snes')
  s.press('ArrowDown')
  assert.equal(s.onTabs, false)
  s.press('ArrowLeft')
  assert.equal(s.courseIndex, 15)
  s.press('ArrowUp')
  assert.equal(s.courseIndex, 11)
  s.press('ArrowRight')
  assert.equal(s.press(' '), 'confirm')
  assert.equal(s.session.course, snesCourses[12])
})

test('tab shortcuts and empty custom tracks preserve the driver and cannot start an invalid grid', () => {
  const s = levels()
  assert.equal(s.selectCollection(-1), undefined)
  assert.equal(s.selectCourse(1.5), undefined)
  s.press('D')
  assert.equal(s.collection.courses, nesCourses)
  assert.equal(s.onTabs, false)
  s.press('d')
  assert.equal(s.collection.id, 'custom')
  assert.equal(s.collection.courses, customCourses)
  assert.deepEqual(customCourses, [])
  assert.equal(s.selectCourse(0), undefined)
  for (const key of ['Enter', ' ', 'ArrowDown', 'l']) s.press(key)
  s.advance(60000)
  assert.equal(s.scene, 'levels')
  assert.equal(s.session.gridId, 0)
  s.press('a')
  assert.equal(s.collection.courses, nesCourses)
  s.press('Escape')
  assert.equal(s.scene, 'country')
  s.press('Escape')
  assert.equal(s.scene, 'shop')
  assert.equal(keys[s.cursor], 'FINISH')
  assert.equal(s.name, 'L')
  assert.equal(s.country, 1)
})

test('switching consoles keeps the matching preview or falls back to Fandango', () => {
  const s = levels()
  s.press('d')
  s.press('ArrowLeft')
  const shared = nesCourses.at(-1)!
  s.press('a')
  const preview = s.collection.courses[s.courseIndex]
  assert.equal(preview.platform, 'snes')
  assert.equal(preview.name, shared.name)
  assert.notEqual(preview.id, shared.id)
  s.press('d')
  assert.equal(s.collection.courses[s.courseIndex], shared)
  s.press('a')
  s.press('ArrowRight')
  s.press('d')
  assert.equal(s.collection.courses[s.courseIndex], nesCourses[0])
})

test('browsing during results restores each clock and payout before the shop', () => {
  for (const timeout of [false, true]) {
    const s = levels()
    s.press('Enter')
    const race = createRace(s.session)
    race.order = timeout ? [] : [1,0,2,3]
    s.finishRace(race)
    const balance = s.session.cash
    for (const scene of timeout ? ['timeout'] : ['finish', 'podium', 'points']) {
      assert.equal(s.scene, scene)
      const duration = s.remaining
      s.advance(700)
      s.press('L')
      assert.equal(s.holdingRace, true)
      s.advance(50000)
      s.press('Escape')
      assert.equal(s.scene, scene)
      assert.equal(s.remaining, duration - 700)
      s.advance(s.remaining)
    }
    assert.equal(s.scene, 'upgrades')
    assert.equal(s.session.cash, balance)
    assert.equal(s.country, 1)
    assert.equal(s.name, 'L')
  }
})

test('the shop keeps purchases through picker cancellation, then commits one new race', () => {
  const s = levels()
  s.press(' ')
  assert.equal(s.scene, 'grid')
  const race = createRace(s.session)
  assert.equal(race.course, snesCourses[0])
  race.order = [0,1,2,3]
  s.finishRace(race)
  for (const scene of ['finish', 'podium', 'points']) {
    assert.equal(s.scene, scene)
    s.press('Enter')
  }
  assert.equal(s.scene, 'upgrades')
  s.selectUpgrade(1)
  const result = s.session.result
  s.selectUpgrade(shopOrder.length)
  assert.equal(s.scene, 'levels')
  assert.equal(s.holdingRace, false)
  s.press('d')
  s.press('Escape')
  assert.equal(s.scene, 'upgrades')
  assert.equal(s.cursor, shopOrder.length)
  assert.equal(s.session.result, result)
  assert.equal(s.session.number, 1)
  s.press('Enter')
  assert.equal(s.collection.id, 'snes')
  s.press('d')
  s.press('Enter')
  assert.equal(s.scene, 'grid')
  assert.equal(s.session.course, nesCourses[0])
  assert.equal(s.session.number, 2)
  assert.equal(s.session.cash, 70000)
  assert.equal(s.session.equipment.acceleration, 1)
  assert.equal(s.session.result, undefined)
})

test('escape resumes the same grid, changing consoles only replaces the live attempt', () => {
  const s = levels()
  s.selectCourse(1)
  s.session.cash = 10000
  s.session.nitros = 6
  const gridId = s.session.gridId
  s.press('l')
  s.press('d')
  assert.equal(s.holdingRace, true)
  s.press('Escape')
  assert.equal(s.scene, 'grid')
  assert.equal(s.session.gridId, gridId)
  assert.equal(s.session.course, snesCourses[1])
  s.press('l')
  assert.equal(s.collection.id, 'snes')
  assert.equal(s.courseIndex, 1)
  s.press('d')
  s.selectCourse(1)
  assert.equal(s.scene, 'grid')
  assert.equal(s.holdingRace, false)
  assert.equal(s.session.gridId, gridId + 1)
  assert.equal(s.session.course, nesCourses[1])
  assert.equal(s.session.cash, 10000)
  assert.equal(s.session.nitros, 6)
  assert.equal(s.name, 'L')
  assert.equal(s.country, 1)
})

test('FINISH accepts one to five letters without padding', () => {
  for (const name of ['j', 'jo', 'joS', 'joSh', 'joSie']) {
    const s = shop()
    for (const c of name) s.press(c)
    assert.equal(s.press('Enter'), 'confirm')
    assert.equal(s.scene, 'trophies')
    assert.equal(s.name, name.toUpperCase())
  }
})

test('FINISH rejects an empty name and accepts a shortened name', () => {
  const s = shop()
  for (const key of [' ', '_', '2']) s.press(key)
  assert.equal(s.selectKey(keys.indexOf('FINISH')), 'error')
  s.press('j')
  s.press('Backspace')
  assert.equal(s.press('Enter'), 'error')
  assert.equal(s.scene, 'shop')
  for (const c of 'josh') s.press(c)
  s.press('Backspace')
  assert.equal(s.press('Enter'), 'confirm')
  assert.equal(s.name, 'JOS')
  assert.equal(s.scene, 'trophies')
})

test('grid navigation reaches letters, back arrow and FINISH', () => {
  const s = shop()
  s.press('ArrowLeft')
  s.press('Enter')
  for (let i = 0; i < 6; i++) s.press('ArrowDown')
  s.press('Enter')
  s.press('ArrowDown')
  s.press('Enter')
  assert.equal(s.name, 'D')
  s.press('ArrowDown')
  s.press('ArrowDown')
  s.press('Enter')
  s.press('ArrowRight')
  s.press('Enter')
  s.press('ArrowRight')
  s.press('Enter')
  assert.equal(s.name, 'DABC')
  assert.equal(keys[s.cursor], 'C')
  s.press('ArrowRight')
  s.press('Enter')
  assert.equal(s.name, 'DABCD')
  assert.equal(keys[s.cursor], 'FINISH')
  s.press('Enter')
  assert.equal(s.scene, 'trophies')
})
