import { economy } from './data.ts'
import { stock } from './physics.ts'
import type { Race } from './race.ts'

// ROM equipment order starts at offset $0E in each driver's record.
export const items = ['shocks', 'tires', 'nitros', 'acceleration', 'topSpeed'] as const
export type Item = typeof items[number]
export const shopOrder: Item[] = ['nitros', 'acceleration', 'tires', 'topSpeed', 'shocks']

export function offer(session: Session, item: Item) {
  const index = items.indexOf(item)
  const price = economy.prices[index], cap = economy.caps[index]
  const value = item === 'nitros' ? session.nitros : session.equipment[item]
  const error = value >= cap ? 'Max' : session.cash < price ? 'Need cash' : ''
  return { price, cap, value, error }
}

/** Only settled results and purchases change the next grid's starting inventory. */
export class Session {
  number = 1
  equipment = stock()
  nitros = 25
  cash = 0
  points = 0
  catchUp = 40
  times = Array.from({ length: 4 }, () => ({ best: Infinity, wins: 0, sum: 0 }))
  result?: { order: number[], payout: number, ticks: number }

  buy(item: Item) {
    const { price, error } = offer(this, item)
    if (error) return false
    this.cash -= price
    if (item === 'nitros') this.nitros++
    else this.equipment[item]++
    return true
  }

  settle(race: Race) {
    if (!race.order || this.result || race.number !== this.number) return
    const { order, ticks } = race
    const payout = order.length ? economy.prizes[order.indexOf(0)] + race.cash[0] : 0
    this.result = { order, ticks, payout }
    this.nitros = race.trucks[0].nitros
    this.cash += payout
    this.points += payout / 1000
    if (!order.length) return
    const time = this.times[order[0]]
    time.best = Math.min(time.best, ticks)
    time.sum += ticks
    time.wins++
    this.catchUp = order[0] === 0 ? Math.min(72, this.catchUp + 8) : this.number >= 15 ? 56 : 40
  }

  nextRace() {
    if (!this.result) return
    this.number++
    this.result = undefined
  }
}
