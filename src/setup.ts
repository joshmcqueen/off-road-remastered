import { Session, shopOrder } from './session.ts'
import { originalCourses } from './courses.ts'
import type { Race } from './race.ts'

export type Card = 'credits' | 'title' | 'players' | 'shop' | 'trophies' | 'country' | 'flag' | 'qualifying' | 'race1'
  | 'modes' | 'levels' | 'custom' | 'exitRun'
  | 'finish' | 'timeout' | 'podium' | 'points' | 'total' | 'upgrades' | 'ready' | 'nextRace'
type Scene = Card | 'grid'
export type Cue = 'move' | 'confirm' | 'error' | 'type' | 'back'

// Interactive cards have no timer. Only the first Original Game grid follows qualifying.
const screens: Record<Scene, { ms?: number, next?: Scene, back?: Card }> = {
  credits:    { ms: 3600, next: 'title' },
  title:      { ms: 4700, next: 'players' },
  players:    { next: 'shop', back: 'title' },
  shop:       { back: 'players' },
  trophies:   { ms: 1200, next: 'country', back: 'shop' },
  country:    { back: 'shop' },
  flag:       { ms: 1000, next: 'modes', back: 'country' },
  modes:      { back: 'country' },
  custom:     { back: 'modes' },
  levels:     { back: 'modes' },
  exitRun:    { back: 'levels' },
  qualifying: { ms: 4400, next: 'race1', back: 'modes' },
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
  session: Session
  private elapsed = 0
  private interrupted?: { scene: Scene, elapsed: number, menuIndex: number }
  name = ''
  country = 0
  cursor = 0
  menuIndex = 0
  courseIndex = 0

  constructor(session = new Session()) {
    this.session = session
  }

  get inRunPicker() {
    return !!this.interrupted && this.interrupted.scene !== 'custom'
  }

  // The shop and picker share menu music. A race or timed card keeps its
  // own audio position and clock while the player looks at the track list.
  get holdingRace() {
    return this.inRunPicker && this.interrupted?.scene !== 'upgrades'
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
    if (index === shopOrder.length) {
      if (this.session.mode === 'free') return this.openLevels()
      this.session.nextRace()
      this.show('ready')
      return 'confirm'
    }
    return this.session.buy(shopOrder[index]) ? 'confirm' : 'error'
  }

  private openLevels(): Cue {
    if (this.scene !== 'modes') {
      this.interrupted = { scene: this.scene, elapsed: this.elapsed, menuIndex: this.menuIndex }
    }
    if (this.inRunPicker) {
      this.courseIndex = Math.max(0, originalCourses.findIndex(c => c.id === this.session.course.id))
    }
    this.menuIndex = 0
    this.show('levels')
    return 'confirm'
  }

  private endRun() {
    this.interrupted = undefined
    this.session = new Session(this.session.sequence)
    this.cursor = finish
    this.menuIndex = this.courseIndex = 0
    this.show('modes')
  }

  private back(): Cue | undefined {
    const { back } = screens[this.scene]
    if (!back) return
    if (this.scene === 'levels' && this.interrupted) {
      // Return without resetting the shop cursor or restarting a timed card.
      this.scene = this.interrupted.scene
      this.elapsed = this.interrupted.elapsed
      this.menuIndex = this.interrupted.menuIndex
      this.interrupted = undefined
    } else {
      if (this.scene === 'levels' || this.scene === 'exitRun') this.menuIndex = 1
      if (this.scene === 'custom') this.menuIndex = 2
      this.show(back)
    }
    return 'back'
  }

  private get optionCount() {
    switch (this.scene) {
      case 'modes': return 3
      case 'levels': return this.inRunPicker ? 2 : 1
      case 'custom': return 1
      case 'exitRun': return 2
      default: return 0
    }
  }

  cycleCourse(delta: number): Cue | undefined {
    if (this.scene !== 'levels' || originalCourses.length < 2 || Math.abs(delta) !== 1) return
    this.courseIndex = (this.courseIndex + delta + originalCourses.length) % originalCourses.length
    this.menuIndex = 0
    return 'move'
  }

  selectOption(index: number): Cue | undefined {
    if (!Number.isInteger(index) || index < 0 || index >= this.optionCount) return
    switch (this.scene) {
      case 'modes':
        if (index === 1) return this.openLevels()
        this.menuIndex = 0
        this.show(index === 0 ? 'qualifying' : 'custom')
        break
      case 'custom': return this.back()
      case 'levels':
        if (index === 1) {
          this.menuIndex = 0
          this.show('exitRun')
        } else {
          this.session.selectCourse(originalCourses[this.courseIndex])
          this.interrupted = undefined
          this.show('grid')
        }
        break
      case 'exitRun':
        if (index === 0) return this.back()
        this.endRun()
        break
    }
    return 'confirm'
  }

  private show(scene: Scene) {
    if (scene === 'upgrades') this.cursor = 0
    this.scene = scene
    this.elapsed = 0
  }

  // A timer expiring and a player skipping a card must take the same route.
  private forward(next: Scene) {
    if (this.scene === 'total' && this.session.finalStage) this.endRun()
    else if (this.scene === 'points' && this.session.mode === 'free') this.show('upgrades')
    else this.show(next)
  }

  advance(ms: number) {
    const { ms: delay, next } = screens[this.scene]
    if (!delay || !next) return
    this.elapsed += ms
    if (this.elapsed + 1e-7 >= delay) this.forward(next)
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
    this.menuIndex = 0
    this.show('flag')
    return 'confirm'
  }

  press(key: string): Cue | undefined {
    const scene = this.scene
    const { next } = screens[scene]
    if (key === 'Escape') return this.back()
    if ((key === 'l' || key === 'L') && !['credits', 'title', 'players', 'shop', 'trophies', 'country',
      'flag', 'levels', 'exitRun'].includes(scene)) {
      return this.openLevels()
    }
    const arrow = key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight'
    const delta = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
    if (this.optionCount) {
      if (key === 'Enter' || key === ' ') return this.selectOption(this.menuIndex)
      if (scene === 'levels' && (key === 'ArrowLeft' || key === 'ArrowRight')) return this.cycleCourse(delta)
      if (arrow && this.optionCount > 1) {
        this.menuIndex = (this.menuIndex + delta + this.optionCount) % this.optionCount
        return 'move'
      }
    } else if (scene === 'upgrades') {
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
        this.forward(next)
        return 'confirm'
      }
    }
  }
}
