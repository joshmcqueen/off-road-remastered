import { finishArt, podiumArt, pointsArt } from './results.ts'
import { playersArt, raceArt } from './cards.ts'
import { countryArt } from './country.ts'
import { creditsArt } from './credits.ts'
import { qualifyArt } from './qualify.ts'
import { finishShop, shopArt, updateShop, updateParts, rejectPart } from './shop.ts'
import { titleArt } from './title.ts'
import { Setup, type Card } from './setup.ts'

function draw(scene: Exclude<Card, 'trophies'>, s: Setup) {
  switch (scene) {
    case 'credits': return creditsArt()
    case 'title': return titleArt()
    case 'players': return playersArt()
    case 'finish':
    case 'timeout': return finishArt(s)
    case 'podium': return podiumArt(s)
    case 'points':
    case 'total': return pointsArt(s)
    case 'upgrades':
    case 'ready':
    case 'shop': return shopArt(s)
    case 'country':
    case 'flag': return countryArt(s.country, scene === 'flag')
    case 'qualifying': return qualifyArt()
    case 'nextRace':
    case 'race1': return raceArt(s.session.number)
  }
}

export class Opening {
  readonly setup = new Setup()
  private root = document.querySelector<HTMLElement>('#scene')!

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
    else this.root.innerHTML = draw(s.scene, s)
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
    switch (this.setup.scene) {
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
