import assert from 'node:assert/strict'
import test from 'node:test'
import { createRace, stepRace } from '../src/race.ts'
import { Session, offer, shopOrder } from '../src/session.ts'
import { Setup } from '../src/setup.ts'

const idle = { left: false, right: false, throttle: false, nitro: false }

test('single-player placement awards, cash and points settle once and survive later races', () => {
  const s = new Session()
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
  const setup = new Setup()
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
})
