import type { Circuit } from './circuit.ts'
import type { Race } from './race.ts'

export interface Pickup {
  site: Circuit['pickupSites'][number]
  kind: 'cash' | 'nitro'
  amount: number
}

export function createPickups(seed: number) {
  return {
    seed, cash: 1, nitro: 1,
    active: null as Pickup | null,
    collected: null as (Pickup & { driver: number, tick: number }) | null,
  }
}

// Use a race-local random stream in place of the NES's shared random bytes.
function random(p: ReturnType<typeof createPickups>) {
  p.seed = (Math.imul(1664525, p.seed) + 1013904223) >>> 0
  return p.seed >>> 24
}

export function updatePickups(race: Race) {
  const p = race.pickups
  if (p.collected) {
    // $837B counts down 50 times, once per driver every eighth frame.
    if (race.ticks - p.collected.tick < 100) return
    p.collected = null
  }
  if (!p.active) {
    const { pickupSites } = race.circuit
    if (race.ticks % 8 || !pickupSites.length) return
    const b = random(p)
    if (b < 250) return
    const a = random(p)
    // The NES has eight sites, the SNES has four. Keep Fandango's seed stream.
    const site = pickupSites[((a + b + 1) >> 1) % pickupSites.length]
    const roll = ((a - b - 1) ^ Math.floor(race.ticks / 8)) & 15
    if (!roll) return
    const kind = roll < 8 ? 'cash' : 'nitro'
    const amount = p[kind]
    p[kind] = Math.min(kind === 'cash' ? 5 : 9, amount + 1)
    p.active = { site, kind, amount: kind === 'cash' ? amount * 10_000 : amount }
    return
  }

  // Bank 2 $8308 compares integer sprite coordinates and vertical clearance.
  const { site, kind, amount } = p.active
  for (const [driver, truck] of race.trucks.entries()) {
    // SNES banks can have fractional elevations even with both wheels down.
    if (truck.z < truck.ground || truck.z >= truck.ground + 8) continue
    const z = Math.floor(truck.z)
    const dx = Math.floor(truck.x) - site.left
    const dy = Math.floor(truck.y) - z - site.top
    if (dx < -6 || dx >= 14 || dy < -6 || dy >= 14) continue
    if (kind === 'cash') race.cash[driver] += amount
    else truck.nitros = Math.min(99, truck.nitros + amount)
    p.collected = { ...p.active, driver, tick: race.ticks }
    p.active = null
    return
  }
}
