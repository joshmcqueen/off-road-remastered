import { originalSequence, type Course } from './courses.ts'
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

function emptyTimes() {
  return Array.from({ length: 4 }, () => ({ best: Infinity, wins: 0, sum: 0 }))
}

/** Only settled results and purchases change the next grid's starting inventory. */
export class Session {
  readonly sequence: readonly Course[]
  mode: 'original' | 'free' = 'original'
  stage = 0
  course: Course
  number = 1
  // Retrying a timeout and changing tracks mid-race both reuse a race number.
  gridId = 0
  equipment = stock()
  nitros = 25
  cash = 0
  points = 0
  catchUp = 40
  times = emptyTimes()
  result?: { order: number[], payout: number, ticks: number }

  constructor(sequence: readonly Course[] = originalSequence) {
    if (!sequence.length) throw new Error('Original Game needs at least one course')
    this.sequence = sequence
    this.course = sequence[0]
  }

  get finalStage() {
    return this.mode === 'original' && this.stage === this.sequence.length - 1
  }

  get retry() {
    return this.mode === 'original' && this.result?.order.length === 0
  }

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
    if (!order.length) return true
    const time = this.times[order[0]]
    time.best = Math.min(time.best, ticks)
    time.sum += ticks
    time.wins++
    if (this.mode === 'original') {
      this.points += payout / 1000
      this.catchUp = order[0] === 0 ? Math.min(72, this.catchUp + 8) : this.number >= 15 ? 56 : 40
    }
    return true
  }

  nextRace() {
    if (this.mode !== 'original' || !this.result) return
    if (!this.retry) {
      if (this.finalStage) return
      this.stage++
      this.number++
      this.course = this.sequence[this.stage]
    }
    this.gridId++
    this.result = undefined
  }

  // Confirming a course abandons any live attempt without settling its pickups.
  selectCourse(course: Course) {
    if (this.result) this.number++
    this.mode = 'free'
    this.stage = 0
    this.course = course
    this.points = 0
    this.times = emptyTimes()
    this.catchUp = 40
    this.gridId++
    this.result = undefined
  }
}
