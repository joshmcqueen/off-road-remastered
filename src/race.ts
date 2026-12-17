import { resolveContacts } from './contacts.ts'
import type { Course } from './courses.ts'
import { adjustPace, cpuInput, rivalTarget } from './cpu.ts'
import { advanceLap, distanceToGate } from './laps.ts'
import { createState, step } from './physics.ts'
import { createPickups, updatePickups } from './pickups.ts'
import { Session } from './session.ts'
import { startingGrid, world } from './track.ts'
import type { Input, State } from './types.ts'

export interface Race {
  number: number
  gridId: number
  mode: Session['mode']
  course: Course
  difficulty: number
  trucks: State[]
  laps: number[]
  gates: number[]
  cash: number[]
  grid: number
  ticks: number
  pickups: ReturnType<typeof createPickups>
  pace: number[]
  catchUp: number
  order?: number[] // Empty on timeout. Present only once the race is frozen.
  contacts: number
}

const rival = { shocks: 6, tires: 6, acceleration: 6, topSpeed: 6 }

export function createRace(session = new Session(), seed = 1): Race {
  const difficulty = session.mode === 'free' ? 1 : session.number
  const trucks = startingGrid.map(({ x, y }, i) =>
    createState({ ...world, spawn: { x, y, heading: world.spawn.heading } },
      i ? rival : session.equipment, i ? 25 : session.nitros))
  return {
    number: session.number, gridId: session.gridId, mode: session.mode, course: session.course,
    difficulty, trucks,
    laps: trucks.map(() => 1),
    gates: trucks.map(() => 0),
    cash: trucks.map(() => 0),
    grid: 90, ticks: 0, pickups: createPickups(seed), contacts: 0,
    pace: [0, 48, 48, 48],
    catchUp: difficulty >= 15 ? 72 : session.catchUp,
  }
}

/** One 60 Hz tick. Identity, pause, input latching and audio live outside the race. */
export function stepRace(race: Race, input: Input) {
  if (race.order) return
  const { trucks, gates, laps } = race
  if (race.grid > 0) {
    race.grid--
    trucks[0].nitroHeld = input.nitro
    return
  }

  const previous = trucks.map(({ x, y }) => ({ x, y }))
  const inputs = trucks.map((_, i) => i === 0 ? input : cpuInput(i, trucks))
  adjustPace(race)
  trucks.forEach((truck, i) => step(truck, inputs[i], world, i ? rivalTarget(race, i) : undefined))
  race.contacts = resolveContacts(trucks)
  race.ticks++
  updatePickups(race)

  const finished: number[] = []
  trucks.forEach((truck, i) => {
    const next = advanceLap(gates[i], previous[i], truck)
    if (next < gates[i]) {
      if (laps[i] === race.course.laps) finished.push(i)
      else laps[i]++
    }
    gates[i] = next
  })
  if (finished.length) {
    // A same-tick finish is settled in controller order, like $CEE1.
    const others = trucks.map((_, i) => i).filter(i => !finished.includes(i))
    others.sort((a, b) => laps[b] - laps[a] || gates[b] - gates[a] ||
      distanceToGate(gates[a], trucks[a]) - distanceToGate(gates[b], trucks[b]) || a - b)
    race.order = [...finished, ...others]
  } else if (race.ticks >= 6000) race.order = []
}
