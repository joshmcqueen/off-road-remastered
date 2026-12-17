import { Session, shopOrder } from './session.ts'
import { nesCourses, snesCourses, customCourses } from './courses.ts'
import type { Race } from './race.ts'

export type Card = 'credits' | 'title' | 'players' | 'shop' | 'trophies' | 'country' | 'flag' | 'levels'
  | 'finish' | 'timeout' | 'podium' | 'points' | 'upgrades'
type Scene = Card | 'grid'
export type Cue = 'move' | 'confirm' | 'error' | 'type' | 'back'

// Interactive cards have no timer. The picker is the only path to a new grid.
const screens: Record<Scene, { ms?: number, next?: Scene, back?: Card }> = {
  credits:    { ms: 3600, next: 'title' },
  title:      { ms: 4700, next: 'players' },
  players:    { next: 'shop', back: 'title' },
  shop:       { back: 'players' },
  trophies:   { ms: 1200, next: 'country', back: 'shop' },
  country:    { back: 'shop' },
  flag:       { ms: 1000, next: 'levels', back: 'country' },
  levels:     { back: 'country' },
  grid:       {},
  finish:     { ms: 2000, next: 'podium' },
  timeout:    { ms: 3000, next: 'upgrades' },
  podium:     { ms: 7000, next: 'points' },
  points:     { ms: 3000, next: 'upgrades' },
  upgrades:   {},
}

export const collections = [
  { id: 'snes', name: 'SNES Tracks', courses: snesCourses, columns: 4 },
  { id: 'nes', name: 'NES Tracks', courses: nesCourses, columns: 2 },
  { id: 'custom', name: 'Custom', courses: customCourses, columns: 2 },
] as const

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
  session: Session
  private elapsed = 0
  private interrupted?: { scene: Scene, elapsed: number }
  name = ''
  country = 0
  cursor = 0
  collectionIndex = 0
  courseIndex = 0
  onTabs = false

  constructor(session = new Session()) {
    this.session = session
  }

  get collection() {
    return collections[this.collectionIndex]
  }

  // The shop and picker share menu music. A race or timed card keeps its
  // own audio position and clock while the player looks at the track list.
  get holdingRace() {
    return !!this.interrupted && this.interrupted.scene !== 'upgrades'
  }

  get remaining() {
    return (screens[this.scene].ms ?? Infinity) - this.elapsed
  }

  finishRace(race: Race) {
    if (this.scene !== 'grid' || !race.order || !this.session.settle(race)) return
    this.show(race.order.length ? 'finish' : 'timeout')
  }

  selectUpgrade(index: number): Cue {
    if (this.scene !== 'upgrades' || !Number.isInteger(index) || index < 0 || index > shopOrder.length) return 'error'
    this.cursor = index
    if (index === shopOrder.length) return this.openLevels()
    return this.session.buy(shopOrder[index]) ? 'confirm' : 'error'
  }

  private openLevels(): Cue {
    this.interrupted = { scene: this.scene, elapsed: this.elapsed }
    const active = this.session.course.id
    this.collectionIndex = Math.max(0, collections.findIndex(group => group.courses.some(c => c.id === active)))
    this.courseIndex = Math.max(0, this.collection.courses.findIndex(c => c.id === active))
    this.onTabs = false
    this.show('levels')
    return 'confirm'
  }

  private back(): Cue | undefined {
    const { back } = screens[this.scene]
    if (!back) return
    if (this.scene === 'levels' && this.interrupted) {
      // Return without resetting the shop cursor or restarting a timed card.
      this.scene = this.interrupted.scene
      this.elapsed = this.interrupted.elapsed
      this.interrupted = undefined
    } else {
      this.show(back)
    }
    return 'back'
  }

  selectCollection(index: number, onTabs = false): Cue | undefined {
    if (this.scene !== 'levels' || !Number.isInteger(index) || !collections[index]) return
    // Shared tracks occupy matching slots so switching consoles compares
    // the same track. SNES exclusives have no corresponding NES slot.
    if (!collections[index].courses[this.courseIndex]) this.courseIndex = 0
    this.collectionIndex = index
    this.onTabs = onTabs || !this.collection.courses.length
    return 'move'
  }

  selectCourse(index: number): Cue | undefined {
    const course = this.collection.courses[index]
    if (this.scene !== 'levels' || !Number.isInteger(index) || !course) return
    this.session.selectCourse(course)
    this.interrupted = undefined
    this.show('grid')
    return 'confirm'
  }

  private browse(key: string): Cue | undefined {
    const { columns, courses } = this.collection
    const count = courses.length
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const shortcut = key.toLowerCase() === 'a' || key.toLowerCase() === 'd'
    const delta = key === 'ArrowLeft' || key.toLowerCase() === 'a' ? -1 : 1
    if (shortcut || this.onTabs && horizontal) {
      const index = (this.collectionIndex + delta + collections.length) % collections.length
      return this.selectCollection(index, !shortcut)
    }
    if (!count) return
    if (key === 'Enter' || key === ' ') {
      if (!this.onTabs) return this.selectCourse(this.courseIndex)
      this.onTabs = false
    } else if (horizontal) {
      this.courseIndex = (this.courseIndex + count + delta) % count
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      const up = key === 'ArrowUp'
      if (this.onTabs) {
        this.courseIndex = up ? count - columns + this.courseIndex % columns : this.courseIndex % columns
        this.onTabs = false
      } else {
        const next = this.courseIndex + (up ? -columns : columns)
        if (next < 0 || next >= count) this.onTabs = true
        else this.courseIndex = next
      }
    } else return
    return 'move'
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
    const { next } = screens[scene]
    if (key === 'Escape') return this.back()
    if (scene === 'levels') return this.browse(key)
    if ((key === 'l' || key === 'L') && ['grid', 'finish', 'timeout', 'podium', 'points', 'upgrades'].includes(scene)) {
      return this.openLevels()
    }
    const arrow = key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight'
    const delta = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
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
