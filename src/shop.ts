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

export function shopArt(name: string, cursor: number): string {
  const lives = `<div class="shop-lives" aria-label="3 trucks">${truckIcon('#e92b13').repeat(3)}</div>`
  const bays = [0, 1, 2, 3].map(i => `
    <div class="shop-bay">
      <div class="shop-cash">
        <div>CASH</div><span>0</span>
        ${i === 0 ? lives : ''}
      </div>
      ${i === 0 ? nameEntry(name, cursor) : podium(i)}
    </div>`)
  return `<section class="speed-shop" aria-label="Ironman's Speed Shop">
    <div class="shop-garage">${garageArt()}</div>
    <div class="shop-bays">${bays.join('')}</div>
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
