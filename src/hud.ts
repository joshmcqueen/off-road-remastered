import { flag } from './country.ts'
import { truckIcon } from './icon.ts'
import type { Race } from './race.ts'
import { raceTime } from './raceTime.ts'
import './hud.css'

const teams = ['#ff54a8', '#ffdc27', '#bf7cff', '#c7d1df']

function setLabel(element: Element, value: string) {
  if (element.textContent !== value) element.textContent = value
}

export class Hud {
  private course: HTMLElement
  private driver: HTMLElement
  private badge: HTMLElement
  private cash: HTMLElement
  private timer: HTMLElement
  private laps: HTMLElement[]
  private nitros: HTMLElement[]
  private country = -1
  private prize = -1
  private ticks = -1

  constructor(root: HTMLElement) {
    root.classList.add('race-hud')
    const column = (color: string, i: number) => `
      <div class="hud-column" style="--team:${color}">
        <span data-lap="${i}" aria-label="Truck ${i + 1} lap"></span>
        <span data-nitro="${i}" aria-label="Truck ${i + 1} nitros remaining"></span>
      </div>`
    root.innerHTML = `
      <div class="hud-pennant">
        <div class="hud-course">
          <div class="hud-trucks">${truckIcon('#ff138d').repeat(3)}</div>
          <h1></h1>
        </div>
        <div class="hud-id">
          <div class="hud-badge"></div>
          <span id="driver"></span>
          <span id="cash" hidden></span>
        </div>
      </div>
      <div class="hud-board hud-case">
        <div class="hud-legend"><span>Lap</span><span>Nitro</span></div>
        ${teams.map(column).join('')}
      </div>
      <div class="hud-clock hud-case">
        <span role="timer" id="timer" aria-label="Elapsed minutes, seconds and hundredths"></span>
      </div>`
    const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
    this.course = get('.hud-course h1')
    this.driver = get('#driver')
    this.badge = get('.hud-badge')
    this.cash = get('#cash')
    this.timer = get('#timer')
    this.laps = teams.map((_, i) => get(`[data-lap="${i}"]`))
    this.nitros = teams.map((_, i) => get(`[data-nitro="${i}"]`))
  }

  update(race: Race, name: string, country: number) {
    if (this.course.textContent !== race.course.name) {
      this.course.textContent = race.course.name
      this.course.style.fontSize = Math.min(1.84, 18.5 / race.course.name.length) + 'em'
    }
    setLabel(this.driver, name)
    if (this.country !== country) {
      this.country = country
      this.badge.innerHTML = flag(country)
    }
    if (this.prize !== race.cash[0]) {
      this.prize = race.cash[0]
      this.cash.hidden = this.prize === 0
      this.cash.textContent = '$' + this.prize.toLocaleString('en-US')
    }
    for (let i = 0; i < teams.length; i++) {
      setLabel(this.laps[i], String(race.laps[i]))
      setLabel(this.nitros[i], String(race.trucks[i].nitros))
    }
    if (this.ticks !== race.ticks) {
      this.ticks = race.ticks
      const value = raceTime(this.ticks)
      // The display type has proportional figures. Fixed slots prevent the
      // seconds readout shifting as the hundredths roll through narrow 1s.
      if (this.timer.childElementCount !== value.length) {
        // The colon and decimal point together occupy one full digit slot.
        this.timer.style.setProperty('--slots', String(value.length - 1))
        this.timer.replaceChildren(...Array.from(value, () => document.createElement('span')))
      }
      for (let i = 0; i < value.length; i++) {
        setLabel(this.timer.children[i], value[i])
      }
    }
  }
}
