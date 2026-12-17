import assert from 'node:assert/strict'
import test from 'node:test'
import { originalCourses } from '../src/courses.ts'
import { createRace, stepRace } from '../src/race.ts'
import { Session, offer, shopOrder } from '../src/session.ts'
import { Setup } from '../src/setup.ts'

const idle = { left: false, right: false, throttle: false, nitro: false }
const [fandango] = originalCourses

test('single-player placement awards, cash and points settle once and survive later races', () => {
  const s = new Session(Array(5).fill(fandango))
  let cash = 0
  for (const [rank, prize] of [150000,100000,80000,70000].entries()) {
    const race = createRace(s)
    race.order = [1,2,3]
    race.order.splice(rank,0,0)
    race.cash = [50000,10000,0,20000]
    race.ticks = 4500
    s.settle(race)
    s.settle(race)
    cash += prize + 50000
    assert.equal(s.cash, cash)
    assert.equal(s.points, cash / 1000)
    assert.equal(s.catchUp, rank === 0 ? 48 : 40)
    s.nextRace()
    s.settle(race)
    assert.equal(s.cash,cash)
  }
  assert.equal(s.number,5)
  assert.deepEqual(s.times[1], { wins:3, best:4500, sum:13500 })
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

test('the recorded shopping sequence leads to an upgraded Race 2 with reversible retries', () => {
  const setup = new Setup(new Session([fandango, fandango]))
  setup.scene = 'grid'
  const s = setup.session
  const race = createRace(s)
  race.order = [0,3,2,1]
  race.ticks = 4589
  race.cash[0] = 50000
  race.trucks[0].nitros = 21
  setup.finishRace(race)
  for (const scene of ['finish', 'podium', 'points', 'total']) {
    assert.equal(setup.scene,scene)
    setup.press('Enter')
  }
  setup.advance(50000)
  assert.equal(setup.scene,'upgrades')
  for (const k of ['Enter','ArrowRight','Enter','ArrowDown','Enter']) setup.press(k)
  assert.equal(s.cash,10000)
  assert.equal(s.points,200)
  setup.press('ArrowDown')
  setup.press(' ')
  setup.advance(1000)
  setup.advance(4700)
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
  const race = createRace()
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
  assert.equal(setup.session.points,0)
  assert.equal(setup.session.nitros,4)
  assert.equal(setup.session.retry, true)
  setup.selectUpgrade(shopOrder.length)
  assert.equal(setup.session.retry, false)
  assert.equal(setup.session.number, 1)
  assert.equal(setup.session.stage, 0)
  assert.equal(setup.session.course, fandango)
  assert.equal(setup.session.settle(race), false)
  assert.equal(setup.session.result, undefined)
  assert.equal(createRace(setup.session).trucks[0].nitros, 4)
})

test('Original Game follows the stage list through a CPU win and stops on the final course', () => {
  const last = { ...fandango, id: 'test-finale', laps: 2 }
  const s = new Session([fandango, last])
  const first = createRace(s)
  assert.equal(first.mode, 'original')
  assert.equal(first.course, fandango)
  assert.equal(s.finalStage, false)
  first.order = [1,0,2,3]
  s.settle(first)
  s.nextRace()
  const final = createRace(s)
  assert.equal(final.course, last)
  assert.equal(s.stage, 1)
  assert.equal(s.finalStage, true)
  final.order = [0,1,2,3]
  s.settle(final)
  s.nextRace()
  assert.equal(s.number, 2)
  assert.equal(s.course, last)
  assert.equal(s.result?.payout, 150000)
})

test('changing tracks discards only the live attempt and resets campaign standings', () => {
  const s = new Session([fandango, fandango])
  const first = createRace(s)
  first.order = [0,1,2,3]
  first.trucks[0].nitros = 19
  s.settle(first)
  s.buy('acceleration')
  s.nextRace()
  const abandoned = createRace(s)
  abandoned.cash[0] = 50000
  abandoned.trucks[0].nitros = 2
  s.selectCourse(fandango)
  const next = createRace(s)
  assert.equal(next.mode, 'free')
  assert.equal(next.number, 2)
  assert.equal(next.catchUp, 40)
  assert.equal(next.trucks[0].nitros, 19)
  assert.equal(next.trucks[0].equipment.acceleration, 1)
  assert.equal(next.cash[0], 0)
  assert.equal(s.cash, 70000)
  assert.equal(s.points, 0)
  assert.equal(s.times[0].wins, 0)
  abandoned.order = [0,1,2,3]
  assert.equal(s.settle(abandoned), false)

  next.order = [0,1,2,3]
  assert.equal(s.settle(next), true)
  assert.equal(s.result?.payout, 150000)
  assert.equal(s.cash, 220000)
  assert.equal(s.points, 0)
  assert.equal(s.catchUp, 40)
  s.buy('tires')
  s.selectCourse(fandango)
  assert.equal(s.result, undefined)
  assert.equal(s.number, 3)
  assert.equal(s.cash, 180000)
  assert.equal(s.equipment.tires, 1)
  assert.equal(s.times[0].wins, 0)
})
