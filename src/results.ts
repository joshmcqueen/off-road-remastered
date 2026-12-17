import { podiumFlag } from './country.ts'
import { raceTime } from './raceTime.ts'
import type { Setup } from './setup.ts'
import winnerSheet from './art/podium-winner.webp'
import placedSheet from './art/podium-placed.webp'
import './results.css'

const paints = ['#ff4435', '#ffce23', '#3183ff', '#c1c9e0']
const ranks = ['1st', '2nd', '3rd', '4th']

export function finishArt(s: Setup) {
  const winner = s.session.result!.order[0]
  const text = winner === undefined ? 'Time up' : (winner ? 'Ivan' : s.name) + ' wins!'
  return `<div class="finish-banner"><strong>${text}</strong></div>`
}

export function podiumArt(s: Setup) {
  const result = s.session.result!
  const columns = result.order.map((n, place) => {
    // Both atlases are in truck order, independent of the finishing order.
    const winner = place === 0
    // The race stops as soon as the winner crosses the stripe.
    const time = winner ? raceTime(result.ticks) : '99.99'
    const x = (n % 2) * -50, y = Math.floor(n / 2) * -50
    return `<article data-driver="${n}" style="--team:${paints[n]}">
      <header>
        <strong>${ranks[place]} <span>${n ? 'IVAN' : s.name}</span></strong>
        <div>$ <span>${String(n ? 0 : result.payout).padStart(8, '0')}</span></div>
        <div>Av. <span>${time}</span></div>
        <div>Best <span>${time}</span></div>
      </header>
      <div class="portrait">
        <img class="podium-pair" alt="" data-pose="${winner ? 'winner' : 'placed'}"
          src="${winner ? winnerSheet : placedSheet}" style="transform:translate(${x}%,${y}%)">
      </div>
      <div class="platform"></div>
      <div class="plaque">${podiumFlag(n, s.country)}</div>
    </article>`
  })
  return `<section class="ceremony" data-letters="${s.name.length}" aria-label="Race ${s.session.number} results">${columns.join('')}</section>`
}

export function pointsArt(s: Setup) {
  const points = s.session.result!.payout / 1000
  return `<section class="points-card" aria-label="Race points">${paints.map((paint, i) => {
    const digits = String(i ? 0 : points).padStart(3, '0')
    return `<div style="--team:${paint}"><b>${i + 1}</b><span>Wins ${digits} points</span></div>`
  }).join('')}</section>`
}
