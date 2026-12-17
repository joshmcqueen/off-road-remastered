import assert from 'node:assert/strict'
import test from 'node:test'
import { nesCourses, snesCourses } from '../src/courses.ts'
import { createRace, stepRace } from '../src/race.ts'
import { Session, offer, shopOrder } from '../src/session.ts'
import { Setup } from '../src/setup.ts'

const idle = { left: false, right: false, throttle: false, nitro: false }
const [fandango, sidewinder] = nesCourses

test('placement awards and pickups settle just once and cash carries between courses', () => {
  const s = new Session()
  let cash = 0
  for (const [rank, prize] of [150000,100000,80000,70000].entries()) {
    const race = createRace(s)
    race.order = [1,2,3]
    race.order.splice(rank,0,0)
    race.cash = [50000,10000,0,20000]
    race.ticks = 4500
    assert.equal(s.settle(race), true)
    assert.deepEqual(s.result, { order: race.order, ticks: 4500, payout: prize + 50000 })
    assert.equal(s.settle(race), false)
    cash += prize + 50000
    assert.equal(s.cash, cash)
    s.selectCourse(nesCourses[rank + 1])
    assert.equal(s.result, undefined)
    assert.equal(s.settle(race), false)
    assert.equal(s.cash,cash)
  }
  assert.equal(s.number,5)
})

test('shop prices, caps, exact balances, and failed purchases', () => {
  for (const [i, item] of shopOrder.entries()) {
    const session = new Session()
    const { price, value, cap } = offer(session,item)
    assert.equal(price, [10000,80000,40000,100000,60000][i])
    assert.equal(cap, i === 0 ? 99 : 6)
    session.cash = price - 1
    assert.equal(session.buy(item),false)
    assert.equal(session.cash,price-1)
    session.cash = (cap-value)*price
    for (let n = value; n < cap; n++) assert.equal(session.buy(item),true)
    assert.equal(session.cash,0)
    session.cash = price
    assert.equal(session.buy(item),false)
    assert.equal(session.cash,price)
  }
})

test('the recorded shopping sequence leads through Level Select to an upgraded second grid', () => {
  const setup = new Setup()
  setup.scene = 'grid'
  const s = setup.session
  const race = createRace(s)
  race.order = [0,3,2,1]
  race.ticks = 4589
  race.cash[0] = 50000
  race.trucks[0].nitros = 21
  setup.finishRace(race)
  for (const scene of ['finish', 'podium', 'points']) {
    assert.equal(setup.scene,scene)
    setup.press('Enter')
  }
  setup.advance(50000)
  assert.equal(setup.scene,'upgrades')
  for (const k of ['Enter','ArrowRight','Enter','ArrowDown','Enter']) setup.press(k)
  assert.equal(s.cash,10000)
  assert.equal(s.result?.payout,200000)
  setup.press('ArrowDown')
  setup.press(' ')
  assert.equal(setup.scene, 'levels')
  setup.press('Enter')
  assert.equal(setup.scene,'grid')
  const next = createRace(s)
  assert.equal(next.number,2)
  assert.equal(next.trucks[0].nitros,22)
  assert.deepEqual(next.trucks[0].equipment, { tires:0, shocks:0, topSpeed:1, acceleration:1 })
  next.cash[0] = 10000
  next.trucks[0].nitros--
  assert.equal(createRace(s).trucks[0].nitros,22)
  assert.equal(s.cash,10000)
})

test('100-second timeout skips podium, preserves nitro and pays no cash or points', () => {
  const setup = new Setup()
  setup.scene = 'grid'
  const race = createRace(setup.session)
  race.grid = 0
  race.ticks = 5999
  race.cash[0] = 30000
  race.trucks[0].nitros = 4
  stepRace(race, idle)
  assert.deepEqual(race.order,[])
  setup.finishRace(race)
  assert.equal(setup.scene,'timeout')
  setup.advance(3000)
  assert.equal(setup.scene,'upgrades')
  assert.equal(setup.session.cash,0)
  assert.equal(setup.session.result?.payout,0)
  assert.equal(setup.session.nitros,4)
  setup.selectUpgrade(shopOrder.length)
  assert.equal(setup.scene, 'levels')
  assert.equal(setup.session.number, 1)
  setup.press('Enter')
  assert.equal(setup.session.number, 2)
  assert.equal(setup.session.course, fandango)
  assert.equal(setup.session.settle(race), false)
  assert.equal(setup.session.result, undefined)
  assert.equal(createRace(setup.session).trucks[0].nitros, 4)
})

test('reselecting the same course discards its old grid, even with the same race number', () => {
  const s = new Session()
  s.selectCourse(sidewinder)
  const stale = createRace(s)
  s.selectCourse(sidewinder)
  const current = createRace(s)
  assert.equal(stale.number, current.number)
  assert.notEqual(stale.gridId, current.gridId)
  stale.order = current.order = [1,0,2,3]
  assert.equal(s.settle(stale), false)
  assert.equal(s.settle(current), true)
  assert.equal(s.cash, 100000)
})

test('changing platforms discards the live attempt and keeps the last settled inventory', () => {
  const s = new Session()
  const first = createRace(s)
  first.order = [0,1,2,3]
  first.trucks[0].nitros = 19
  s.settle(first)
  s.buy('acceleration')
  s.selectCourse(fandango)
  const abandoned = createRace(s)
  abandoned.cash[0] = 50000
  abandoned.trucks[0].nitros = 2
  const snesFandango = snesCourses.find(c => c.name === fandango.name)!
  s.selectCourse(snesFandango)
  const next = createRace(s)
  assert.equal(next.course, snesFandango)
  assert.notEqual(next.course.id, abandoned.course.id)
  assert.equal(next.number, 2)
  assert.equal(next.catchUp, 40)
  assert.equal(next.trucks[0].nitros, 19)
  assert.equal(next.trucks[0].equipment.acceleration, 1)
  assert.equal(next.cash[0], 0)
  assert.equal(s.cash, 70000)
  abandoned.order = [0,1,2,3]
  assert.equal(s.settle(abandoned), false)

  next.order = [0,1,2,3]
  assert.equal(s.settle(next), true)
  assert.equal(s.result?.payout, 150000)
  assert.equal(s.cash, 220000)
  s.buy('tires')
  s.selectCourse(fandango)
  assert.equal(s.result, undefined)
  assert.equal(s.number, 3)
  assert.equal(s.cash, 180000)
  assert.equal(s.equipment.tires, 1)
})
