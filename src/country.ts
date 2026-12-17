import { countries } from './setup.ts'
import './country.css'

// Each design fills the same 156 × 100 piece of cloth, including the driver badge on the HUD.
const unionJack = `
  <path fill="#102d82" d="M0 0H156V100H0Z"/>
  <path stroke="#fff" stroke-width="19" d="M0 0L156 100M0 100L156 0"/>
  <path fill="#e51d40" d="M0 1V8L78 58V51ZM156 99V92L78 42V49ZM0 99V92L78 42V49ZM156 1V8L78 58V51Z"/>
  <path stroke="#fff" stroke-width="32" d="M78 0V100M0 50H156"/>
  <path stroke="#e51d40" stroke-width="19" d="M78 0V100M0 50H156"/>`

function starsAndStripes(): string {
  const stripes = Array.from({ length: 7 }, (_, i) => `M0 ${(i * 2 + .5) * 100 / 13}H156`)
  const stars = Array.from({ length: 9 }, (_, row) =>
    Array.from({ length: row % 2 ? 5 : 6 }, (_, col) =>
      `M${7 + (row % 2) * 6 + col * 12} ${3 + row * 5.45}l.63 1.44 1.55.13-1.18 1.05.35 1.54-1.35-.8-1.35.8.35-1.54-1.18-1.05 1.55-.13Z`
    )
  )
  return `
    <path d="${stripes.join('')}" stroke="#d91a35" stroke-width="7.7"/>
    <path fill="#132a70" d="M0 0H74V54H0Z"/>
    <path fill="#fff" d="${stars.flat().join('')}"/>`
}

const southernCross = 'm0-8 1.75 4.4 4.5-1.4-2.4 4 4.15 2.8-4.9.7.4 4.5-3.5-3-3.5 3 .4-4.5-4.9-.7 4.15-2.8-2.4-4 4.5 1.4z'
const designs = [
  '<path fill="#009957" d="M0 0H52V100H0Z"/><path fill="#e51c2d" d="M104 0H156V100H104Z"/>',
  '<path fill="#112c91" d="M0 0H52V100H0Z"/><path fill="#ed2137" d="M104 0H156V100H104Z"/>',
  '<circle fill="#d90936" cx="78" cy="50" r="29"/>',
  `<path fill="#e6192b" d="M0 0H39V100H0ZM117 0H156V100H117Z
    M78 14L84 26 90 23 87 43 96 34 97 39 108 37 105 47 110 49 93 63 95 69 80 67 80 85 76 85
    76 67 61 69 63 63 46 49 51 47 48 37 59 39 60 34 69 43 66 23 72 26Z"/>`,
  starsAndStripes(),
  unionJack,
  `<path fill="#102b83" d="M0 0H156V100H0Z"/>
    <svg width="78" height="50" viewBox="0 0 156 100">${unionJack}</svg>
    <path fill="#fff" transform="translate(39 74) scale(1.8)" d="${southernCross}"/>
    <path fill="#fff" d="M116 86${southernCross}M96 47${southernCross}M116 18${southernCross}M136 39${southernCross}M125 57l1 3h4l-3 2 1 4-3-2-3 2 1-4-3-2h4z"/>`,
  '<path fill="#151521" d="M0 0H156V34H0Z"/><path fill="#ec2331" d="M0 34H156V67H0Z"/><path fill="#ffc92b" d="M0 67H156V100H0Z"/>',
]

// Red/white/blue Leland pennant used until a driver chooses their country.
const leland = `
  <path fill="#e33224" d="M56 0H156V50H56Z"/><path fill="#2033af" d="M56 50H156V100H56Z"/>
  <path transform="translate(5 10) rotate(-25 70 45) scale(.95 .88)" stroke="#141021" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"
    d="M12 51Q14 62 34 40C60 11 52 3 35 26Q22 46 28 54T49 53
       C61 38 42 45 46 55Q48 61 63 45C88 15 75 13 63 37Q50 67 73 49
       C75 39 84 44 79 50Q71 59 72 52Q73 45 82 43L79 52Q77 57 94 43L91 51
       Q108 31 101 49Q100 54 113 45C122 29 129 39 117 46Q109 51 114 42L121 38
       Q142 11 126 35Q113 55 141 35"/>`

function pennant(id: string, name: string, design: string): string {
  const edge = 'M2 5Q36-1 80 5T154 5V95Q119 101 80 95T2 95Z'
  return `<svg class="country-flag" viewBox="0 0 156 100" role="img" aria-label="${name}">
    <defs>
      <clipPath id="${id}"><path d="${edge}"/></clipPath>
      <linearGradient id="${id}-silk">
        <stop stop-color="#060525" stop-opacity=".27"/>
        <stop offset=".18" stop-color="#fff" stop-opacity=".06"/>
        <stop offset=".4" stop-color="#fff" stop-opacity=".2"/>
        <stop offset=".57" stop-color="#1a143d" stop-opacity=".04"/>
        <stop offset=".74" stop-color="#0d0638" stop-opacity=".23"/>
        <stop offset="1" stop-color="#fff" stop-opacity=".12"/>
      </linearGradient>
    </defs>
    <g clip-path="url(#${id})">
      <path fill="#fffefa" d="M0 0H156V100H0Z"/>
      ${design}
      <path fill="url(#${id}-silk)" d="${edge}"/>
      <path fill="#100c38" opacity=".14" d="M0 15L54 4 0 10ZM154 94Q105 101 66 90L154 83ZM0 87L60 76 0 93Z"/>
      <path fill="#fff" opacity=".44" d="M3 6Q38 0 79 6L5 10 3 86ZM154 6L151 90 130 95 154 94ZM17 94Q43 86 81 93Z"/>
    </g>
    <path fill="none" d="${edge}" stroke="#060817" stroke-width="2"/>
  </svg>`
}

export function podiumFlag(driver: number, country: number) {
  const id = 'podium-flag-' + driver
  return driver ? pennant(id, 'Leland', leland) : pennant(id, countries[country], designs[country])
}

export function flag(i: number): string {
  return pennant('driver-flag', countries[i], designs[i])
}

export const glove = `<svg class="country-cursor" viewBox="0 0 96 70" aria-hidden="true">
  <g stroke="#110e1e" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <path fill="#c7192b" d="M3 26L19 22 18 58 3 55 8 40Z"/>
    <path fill="#ff3827" d="M20 22L38 7Q49-2 56 7L66 19H84C97 19 95 33 85 34L67 35Q72 44 65 47Q68 55 60 56Q58 67 43 65L20 59Z"/>
    <path fill="#8f0c2a" d="M19 44Q41 53 44 36Q38 57 65 48Q66 55 59 56Q58 65 46 65L19 58Z"/>
    <path fill="#ff9475" d="M38 21L56 19H76M47 33L67 35M52 46L65 47M51 55L60 56"/>
  </g>
  <path fill="#fff7d7" d="M25 22L42 9Q49 4 53 11L40 14ZM50 25L83 22Q88 23 87 26ZM10 30L16 27 13 46Z"/>
</svg>`

function carBadge(car: number, chosen?: number): string {
  const badge = chosen === undefined
    ? pennant(`car-${car}`, 'Leland', leland)
    : pennant(`car-${car}`, countries[chosen], designs[chosen])
  return `<div class="car-badge" data-car="${car}">
    <span class="country-type" data-text="Car ${car}">Car ${car}</span>${badge}
  </div>`
}

export function countryArt(country: number, locked: boolean): string {
  const rows = countries.map((name, i) => {
    const selected = country === i && !locked
    return `<button type="button" data-country="${i}" tabindex="-1" aria-label="${name}"
      aria-pressed="${selected}" ${locked ? 'disabled' : ''}>
      <span class="country-type" data-text="${name}">${selected ? glove : ''}${name}</span>
      ${pennant(`nation-${i}`, name, designs[i])}
      <span class="country-type" data-text="${name}">${name}</span>
    </button>`
  })
  return `<section class="country-screen" aria-label="Choose a country for car 1">
    <div class="country-grid">
      <div>${carBadge(1, locked ? country : undefined)}${carBadge(2)}</div>
      <div class="country-list">${rows.join('')}</div>
      <div>${carBadge(3)}${carBadge(4)}</div>
    </div>
  </section>`
}
