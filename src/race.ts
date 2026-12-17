import { resolveContacts } from './contacts.ts'
import { cpuInput } from './cpu.ts'
import { advanceLap } from './laps.ts'
import { createState, step } from './physics.ts'
import { moneyBag, startingGrid, world } from './track.ts'
import type { Input, State } from './types.ts'

export interface Race {
  trucks: State[]
  laps: number[]
  gates: number[]
  cash: number[]
  grid: number
  ticks: number
  bag: boolean
  contacts: number // Bit per truck involved in an audible impact this tick.
}

export function createRace(): Race {
  const trucks = startingGrid.map(({ x, y }) =>
    createState({ ...world, spawn: { x, y, heading: world.spawn.heading } }))
  return {
    trucks,
    laps: trucks.map(() => 1),
    gates: trucks.map(() => 0),
    cash: trucks.map(() => 0),
    grid: 90, ticks: 0, bag: false, contacts: 0,
  }
}

/** One 60 Hz tick. Identity, pause, input latching and audio live outside the race. */
export function stepRace(race: Race, input: Input) {
  const { trucks, gates } = race
  if (race.grid > 0) {
    race.grid--
    // A held accelerator is live at release. Nitro needs a fresh press.
    trucks[0].nitroHeld = input.nitro
    return
  }

  // Everyone chooses their controls from the same pre-move positions.
  const previous = trucks.map(({ x, y }) => ({ x, y }))
  const inputs = trucks.map((_, i) => i === 0 ? input : cpuInput(i, trucks))
  trucks.forEach((truck, i) => step(truck, inputs[i]))
  race.contacts = resolveContacts(trucks)
  race.ticks++
  if (race.ticks === moneyBag.tick) race.bag = true

  trucks.forEach((truck, i) => {
    const next = advanceLap(gates[i], previous[i], truck)
    if (next < gates[i]) race.laps[i]++
    gates[i] = next
    if (race.bag && truck.z - truck.ground <= 4 &&
        Math.hypot(truck.x - moneyBag.x, truck.y - moneyBag.y) <= 7) {
      race.cash[i] += moneyBag.amount
      race.bag = false
    }
  })
}
