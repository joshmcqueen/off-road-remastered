import { offer, shopOrder, type Item } from './session.ts'
import type { Setup } from './setup.ts'
import { garageArt } from './garage.ts'
import { truckIcon } from './icon.ts'
import { trophyArt } from './trophy.ts'
import { canFinishName, keys, maxNameLength } from './setup.ts'
import './shop.css'

function nameEntry(name: string, cursor: number) {
  const buttons = keys.map((key, i) => {
    const label = key === '←' ? 'Delete' : key
    const finish = key === 'FINISH' ? `class="shop-finish" aria-disabled="${!canFinishName(name)}"` : ''
    return `<button type="button" data-key="${i}" aria-label="${label}" ${finish}
      tabindex="${i === cursor ? 0 : -1}" aria-current="${i === cursor}">${key}</button>`
  })
  const slots = Array.from({ length: maxNameLength }, (_, i) => `<span>${name[i] ?? ''}</span>`)
  return `<div class="shop-entry" role="group" aria-label="Enter your name using 1 to ${maxNameLength} letters">
    <div class="shop-keys">${buttons.join('')}</div>
    <div id="driver-name" aria-live="polite" aria-atomic="true">“${slots.join('')}”</div>
  </div>`
}

function podium(i: number) {
  return `<div class="shop-podium">${trophyArt(i)}</div>`
}

export function finishShop() {
  document.querySelector('.shop-entry')!.outerHTML = podium(0)
}

export function shopArt(s: Setup): string {
  const entry = s.scene === 'shop' ? nameEntry(s.name, s.cursor) :
    s.scene === 'ready' ? podium(0) : parts(s)
  const lives = `<div class="shop-lives" aria-label="3 trucks">${truckIcon('#e92b13').repeat(3)}</div>`
  const bays = [0, 1, 2, 3].map(i => `
    <div class="shop-bay">
      <div class="shop-cash">
        <div>CASH</div><span>${i ? 0 : s.session.cash}</span>
        ${i === 0 ? lives : ''}
      </div>
      ${i === 0 ? entry : podium(i)}
    </div>`)
  const levels = s.scene === 'upgrades' && s.session.mode === 'original'
    ? '<button type="button" data-levels aria-label="Level Select" aria-keyshortcuts="L"><kbd>L</kbd> Level Select</button>'
    : ''
  return `<section class="speed-shop" aria-label="Ironman's Speed Shop">
    <div class="shop-garage">${garageArt()}</div>
    <div class="shop-bays">${bays.join('')}</div>
    ${levels}
  </section>`
}

// Keep the garage and trophy animations running through edits.
export function updateShop(name: string, cursor: number): void {
  const entry = document.querySelector('.shop-entry')!
  entry.querySelectorAll('#driver-name span').forEach((slot, i) => {
    slot.textContent = name[i] ?? ''
  })
  entry.querySelector('.shop-finish')!.ariaDisabled = String(!canFinishName(name))
  const previous = entry.querySelector<HTMLButtonElement>('[aria-current="true"]')!
  const current = entry.querySelector<HTMLButtonElement>(`[data-key="${cursor}"]`)!
  if (previous !== current) {
    previous.setAttribute('aria-current', 'false')
    previous.tabIndex = -1
    current.setAttribute('aria-current', 'true')
    current.tabIndex = 0
  }
  if (entry.contains(document.activeElement)) current.focus({ preventScroll: true })
}

// Small enamel badges sized for the two-column parts counter.
const icons: Record<Item, string> = {
  nitros: `<path fill="#253144" d="M27 10V5H20V1H44V5H37V10Z"/>
    <rect fill="#0f67d8" x="18" y="10" width="28" height="36" rx="8"/>
    <path fill="#ffe64a" d="M33 13L22 31H31L28 44L43 23H34L39 13Z"/>`,
  acceleration: `<path fill="#303044" d="M3 20H61V38H50V45H13V38H3Z"/>
    <path fill="#dce4f4" d="M6 17H58V24H6ZM19 17V9H45V17Z"/>
    <rect fill="#fc3826" x="13" y="3" width="38" height="7" rx="3"/>
    <path fill="none" stroke="#fff9dc" stroke-width="5" d="M13 27V39M25 27V39M37 27V39M49 27V39"/>`,
  tires: `<circle cx="32" cy="24" r="22" fill="#191525"/>
    <circle cx="32" cy="24" r="19" fill="none" stroke="#7e8299" stroke-width="4" stroke-dasharray="6 4"/>
    <circle cx="32" cy="24" r="13" fill="#fff1cc"/>
    <circle cx="32" cy="24" r="8" fill="none" stroke-width="5" stroke-dasharray="5 5"/>`,
  topSpeed: `<circle cx="32" cy="24" r="22" fill="#151228"/>
    <path d="M15 32A19 19 0 1 1 49 32" fill="none" stroke="#fffbd3" stroke-width="6" stroke-dasharray="3 3"/>
    <path fill="#ff4528" stroke="none" d="M23 30L49 10 31 37Z"/><circle cx="32" cy="29" r="4" fill="#ffc230"/>`,
  shocks: `<path fill="#eeeefa" d="M28 2H36V46H28Z"/>
    <path fill="#31314e" d="M17 7H47V12H17ZM17 37H47V42H17Z"/>
    <path fill="none" stroke-width="6" d="M20 13L44 18 20 22 44 27 20 31 44 36"/>
    <path fill="none" stroke="#ffbe14" stroke-width="3" d="M20 13L44 18 20 22 44 27 20 31 44 36"/>`,
}
const labels: Record<Item, string> = {
  nitros: 'Nitro', acceleration: 'Accel', tires: 'Tires', topSpeed: 'T. Spd', shocks: 'Shks.',
}
const tips: Record<Item, string> = {
  nitros: '+1 boost', acceleration: 'Accelerate faster', tires: 'Reduce sliding',
  topSpeed: 'Raise speed limit', shocks: 'Shorter jumps',
}

function parts(s: Setup) {
  const buttons = shopOrder.map((item, i) => {
    const { price, value, cap, error } = offer(s.session, item)
    const meter = item === 'nitros' ? value + ' / 99' :
      Array.from({length: cap}, (_, n) => `<i class="${n < value ? 'filled' : ''}"></i>`).join('')
    return `<button type="button" data-part="${i}" aria-current="${i === s.cursor}"
      tabindex="${i === s.cursor ? 0 : -1}" aria-disabled="${!!error}" title="${tips[item]}"
      aria-label="${item === 'topSpeed' ? 'Top speed' : item}, $${price}, ${value} of ${cap}">
      ${labels[item]}<span>${value === cap ? 'Max' : price / 1000 + 'K'}</span>
      <svg viewBox="0 0 64 48" fill="#fff" stroke="#140d23" stroke-width="2" stroke-linejoin="round">${icons[item]}</svg>
      <small>${meter}</small>
    </button>`
  })
  const free = s.session.mode === 'free'
  const action = free ? 'Level Select' : s.session.retry ? 'Retry' : 'Next Race'
  const tip = free ? 'Choose a track (L)' : s.session.retry ? 'Retry ' + s.session.course.name : 'Race ' + (s.session.number + 1)
  const current = shopOrder[s.cursor]
  return `<div class="parts" role="group" aria-label="Upgrade truck">
    ${buttons.join('')}
    <button type="button" data-part="5" aria-current="${s.cursor === 5}" tabindex="${s.cursor === 5 ? 0 : -1}"
      aria-label="${action}" title="${tip}" ${free ? 'aria-keyshortcuts="L"' : ''}>
      ${action.replace(' ', '<br>')}
      ${free ? '<kbd>L</kbd>' : '<svg viewBox="0 0 64 48"><path fill="#0d1226" d="M4 13H32V4L60 24 32 44V35H4Z"/></svg>'}
    </button><output>${current ? tips[current] : tip}</output>
  </div>`
}

export function rejectPart(s: Setup) {
  const error = offer(s.session, shopOrder[s.cursor]).error
  document.querySelector('.parts output')!.textContent = error
}

export function updateParts(s: Setup) {
  const entry = document.querySelector('.parts')!
  const focused = entry.contains(document.activeElement)
  entry.outerHTML = parts(s)
  document.querySelector('.shop-cash > span')!.textContent = String(s.session.cash)
  if (focused) document.querySelector<HTMLButtonElement>('.parts [aria-current="true"]')!.focus({preventScroll:true})
}
