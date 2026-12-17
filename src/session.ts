import { nesCourses, type Course } from './courses.ts'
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
  course: Course = nesCourses[0]
  number = 1
  // A mid-race selection starts a fresh grid with the same race number.
  gridId = 0
  equipment = stock()
  nitros = 25
  cash = 0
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
    if (!race.order || this.result || race.gridId !== this.gridId || race.number !== this.number) return false
    const { order, ticks } = race
    const payout = order.length ? economy.prizes[order.indexOf(0)] + race.cash[0] : 0
    this.result = { order, ticks, payout }
    this.nitros = race.trucks[0].nitros
    this.cash += payout
    return true
  }

  // Confirming a course abandons any live attempt without settling its pickups.
  selectCourse(course: Course) {
    if (this.result) this.number++
    this.course = course
    this.gridId++
    this.result = undefined
  }
}
