import { finishArt, podiumArt, pointsArt } from './results.ts'
import { playersArt } from './cards.ts'
import { countryArt } from './country.ts'
import { creditsArt } from './credits.ts'
import { menuArt, updateMenu } from './menus.ts'
import { finishShop, shopArt, updateShop, updateParts, rejectPart } from './shop.ts'
import { titleArt } from './title.ts'
import { collections, Setup, type Card } from './setup.ts'

function draw(scene: Exclude<Card, 'trophies'>, s: Setup) {
  switch (scene) {
    case 'credits': return creditsArt()
    case 'title': return titleArt()
    case 'players': return playersArt()
    case 'levels': return menuArt(s)
    case 'finish':
    case 'timeout': return finishArt(s)
    case 'podium': return podiumArt(s)
    case 'points': return pointsArt(s)
    case 'upgrades':
    case 'shop': return shopArt(s)
    case 'country':
    case 'flag': return countryArt(s.country, scene === 'flag')
  }
}

export class Opening {
  readonly setup = new Setup()
  private root = document.querySelector<HTMLElement>('#scene')!

  constructor() {
    // Keep native Tab and Shift+Tab in sync with arrow-key navigation.
    this.root.addEventListener('focusin', event => {
      const target = event.target
      if (this.setup.scene !== 'levels' || !(target instanceof Element)) return
      if (target.matches('[data-platform], [data-course]')) this.setup.onTabs = target.matches('[data-platform]')
    })
    // A stationary pointer over a newly opened menu should never change
    // the selected track. Mouse movement previews, a click starts the race.
    this.root.addEventListener('pointermove', event => {
      const s = this.setup
      if (s.scene !== 'levels' || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
      const track = event.target.closest<HTMLButtonElement>('[data-index]')
      if (!track || (track.ariaCurrent === 'true' && !s.onTabs)) return
      s.courseIndex = Number(track.dataset.index)
      s.onTabs = false
      updateMenu(this.root, s, false)
    })
  }

  render(changed: boolean) {
    const s = this.setup
    if (s.scene === 'grid') {
      this.root.hidden = true
      this.root.replaceChildren()
      return
    }
    this.root.hidden = false
    if (!changed && s.scene === 'upgrades') {
      updateParts(s)
      return
    }
    if (!changed && s.scene === 'shop') {
      updateShop(s.name, s.cursor)
      return
    }
    if (s.scene === 'trophies') finishShop()
    else if (changed || s.scene !== 'levels') this.root.innerHTML = draw(s.scene, s)
    if (s.scene === 'levels') updateMenu(this.root, s, true)
    if (changed) {
      this.root.classList.toggle('timed', Number.isFinite(s.remaining))
      this.root.style.opacity = '1'
      if (s.scene !== 'flag' && s.scene !== 'trophies') {
        this.root.animate([{ opacity: 0 }, { opacity: 1 }], 180)
      }
    }
  }

  advance(ms: number) {
    const before = this.setup.scene
    this.setup.advance(ms)
    if (this.setup.scene !== before) return true
    if (this.setup.remaining < 220) this.root.style.opacity = String(this.setup.remaining / 220)
    return false
  }

  click(target: Element) {
    const item = target.closest<HTMLElement>('button')?.dataset
    if (item?.levels !== undefined) return this.setup.press('l')
    switch (this.setup.scene) {
      case 'levels':
        if (item?.back !== undefined) return this.setup.press('Escape')
        if (item?.platform !== undefined) return this.setup.selectCollection(collections.findIndex(c => c.id === item.platform))
        if (item?.confirm !== undefined || item?.preview !== undefined) return this.setup.selectCourse(this.setup.courseIndex)
        if (item?.index !== undefined) return this.setup.selectCourse(Number(item.index))
        return
      case 'upgrades': return item?.part !== undefined ? this.setup.selectUpgrade(Number(item.part)) : undefined
      case 'shop': return item?.key !== undefined ? this.setup.selectKey(Number(item.key)) : undefined
      case 'country': return item?.country !== undefined ? this.setup.selectCountry(Number(item.country)) : undefined
      case 'players': if (item?.players !== '1') return
    }
    return this.setup.press('Enter')
  }

  invalid() {
    if (this.setup.scene === 'upgrades') rejectPart(this.setup)
    this.root.querySelector('#driver-name, .parts [aria-current="true"]')?.animate(
      [0, -6, 6, -4, 4, 0].map(x => ({ transform: `translateX(${x}%)` })), 190)
  }
}
