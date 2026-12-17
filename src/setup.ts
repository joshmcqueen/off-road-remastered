import { Session, shopOrder } from './session.ts'
import type { Race } from './race.ts'

export type Card = 'credits' | 'title' | 'players' | 'shop' | 'trophies' | 'country' | 'flag' | 'qualifying' | 'race1'
  | 'finish' | 'timeout' | 'podium' | 'points' | 'total' | 'upgrades' | 'ready' | 'nextRace'
type Scene = Card | 'grid'
export type Cue = 'move' | 'confirm' | 'error' | 'type' | 'back'

// Name entry and country choice require explicit selections before advancing.
const screens: Record<Scene, { ms?: number, next?: Scene, back?: Card }> = {
  credits:    { ms: 3600, next: 'title' },
  title:      { ms: 4700, next: 'players' },
  players:    { next: 'shop', back: 'title' },
  shop:       { back: 'players' },
  trophies:   { ms: 1200, next: 'country', back: 'shop' },
  country:    { back: 'shop' },
  flag:       { ms: 1000, next: 'qualifying', back: 'country' },
  qualifying: { ms: 4400, next: 'race1', back: 'country' },
  race1:      { ms: 4700, next: 'grid', back: 'qualifying' },
  grid:       {},
  finish:     { ms: 2000, next: 'podium' },
  timeout:    { ms: 3000, next: 'upgrades' },
  podium:     { ms: 7000, next: 'points' },
  points:     { ms: 3000, next: 'total' },
  total:      { ms: 3000, next: 'upgrades' },
  upgrades:   {},
  ready:      { ms: 1000, next: 'nextRace' },
  nextRace:   { ms: 4700, next: 'grid' },
}

export const countries = ['Italy', 'France', 'Japan', 'Canada', 'USA', 'Britain', 'Australia', 'Germany']
export const maxNameLength = 4
export const keys = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '←', 'FINISH']

export function canFinishName(name: string) {
  return name.length > 0 && name.length <= maxNameLength
}

// Y and Z, delete and FINISH are centered beneath the full rows.
const rows = [[0,1,2,3], [4,5,6,7], [8,9,10,11], [12,13,14,15], [16,17,18,19],
  [20,21,22,23], [24,25], [26], [27]]
const finish = keys.indexOf('FINISH')

function adjacent(cursor: number, key: string) {
  const index = rows.findIndex(row => row.includes(cursor))
  const row = rows[index]
  const col = row.indexOf(cursor)
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    return row[(col + (key === 'ArrowLeft' ? -1 : 1) + row.length) % row.length]
  }
  const target = rows[(index + (key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length]
  const offset = row.length === 1 ? 0 : Math.floor((target.length - row.length) / 2)
  return target[Math.max(0, Math.min(target.length - 1, col + offset))]
}

/** Menu state only. A fresh key or pointer action can cross at most one screen. */
export class Setup {
  scene: Scene = 'credits'
  readonly session = new Session()
  private elapsed = 0
  name = ''
  country = 0
  cursor = 0

  get remaining() {
    return (screens[this.scene].ms ?? Infinity) - this.elapsed
  }

  finishRace(race: Race) {
    if (this.scene !== 'grid' || !race.order) return
    this.session.settle(race)
    this.show(race.order.length ? 'finish' : 'timeout')
  }

  selectUpgrade(index: number): Cue {
    if (this.scene !== 'upgrades' || !Number.isInteger(index) || index < 0 || index > shopOrder.length) return 'error'
    if (index === shopOrder.length) {
      this.session.nextRace()
      this.show('ready')
      return 'confirm'
    }
    this.cursor = index
    return this.session.buy(shopOrder[index]) ? 'confirm' : 'error'
  }

  private show(scene: Scene) {
    if (scene === 'upgrades') this.cursor = 0
    this.scene = scene
    this.elapsed = 0
  }

  advance(ms: number) {
    const { ms: delay, next } = screens[this.scene]
    if (!delay || !next) return
    this.elapsed += ms
    if (this.elapsed + 1e-7 >= delay) this.show(next)
  }

  private append(char: string, typed: boolean): Cue {
    if (this.name.length >= maxNameLength) return 'error'
    this.name += char
    if (typed || this.name.length === maxNameLength) this.cursor = finish
    return 'type'
  }

  selectKey(index: number): Cue {
    const key = keys[index]
    if (!key) return 'error'
    this.cursor = index
    if (index === finish) {
      if (!canFinishName(this.name)) return 'error'
      this.show('trophies')
      return 'confirm'
    }
    if (key === '←') return this.erase()
    return this.append(key, false)
  }

  private erase(): Cue {
    if (!this.name) return 'error'
    this.name = this.name.slice(0, -1)
    return 'back'
  }

  selectCountry(index: number): Cue {
    if (!countries[index]) return 'error'
    this.country = index
    this.show('flag')
    return 'confirm'
  }

  press(key: string): Cue | undefined {
    const scene = this.scene
    const { back, next } = screens[scene]
    if (key === 'Escape' && back) {
      this.show(back)
      return 'back'
    }
    const arrow = key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight'
    if (scene === 'upgrades') {
      if (arrow) {
        if (key === 'ArrowLeft' || key === 'ArrowRight') this.cursor ^= 1
        else this.cursor = (this.cursor + (key === 'ArrowDown' ? 2 : 4)) % 6
        return 'move'
      }
      if (key === 'Enter' || key === ' ') return this.selectUpgrade(this.cursor)
    } else if (scene === 'shop') {
      if (arrow) {
        this.cursor = adjacent(this.cursor, key)
        return 'move'
      }
      if (key === 'Enter') return this.selectKey(this.cursor)
      if (key === 'Backspace') return this.erase()
      if (key === ' ' || key === '_') return 'error'
      if (/^[a-zA-Z]$/.test(key)) return this.append(key.toUpperCase(), true)
    } else if (scene === 'country' && arrow) {
      const delta = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
      this.country = (this.country + delta + countries.length) % countries.length
      return 'move'
    } else if (key === 'Enter' || key === ' ') {
      if (scene === 'country') return this.selectCountry(this.country)
      if (next) {
        this.show(next)
        return 'confirm'
      }
    }
  }
}
