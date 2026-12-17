import workshop from './art/garage.webp'
import wing from './art/garage-wing.webp'
import './garage.css'

// Attach the action to the illustrated wheel hubs in the panorama's own coordinates.
// The front grip stays on the socket as the mechanic works the ratchet.
function wheelCrew(x: number, y: number, mirror: boolean) {
  return `<g transform="translate(${x} ${y}) scale(${mirror ? -1 : 1} 1)"
             stroke="#110a15" stroke-width="3" stroke-linejoin="round">
    <path d="M-40 -14L-9 -32L-5 -13L-23 -3Z" fill="#170e17"/>
    <circle r="16" fill="#222131"/>
    <circle r="12" fill="#eff7ff"/>
    <g class="pit-ratchet" style="animation-delay:${mirror ? '-1.2s' : '0s'}">
      <path d="M3 2L-6 -32L-13 -30L-4 4Z" fill="#e5ebff"/>
      <path d="M-25 -9L-21 -22L-17 -28L-7 -30L-1 -26L0 -17L-4 -13L-15 -8Z" fill="#ed963e"/>
      <path d="M-17 -22L-14 -26L-6 -27L-4 -23L-12 -22L-5 -20L-8 -17L-15 -18Z" fill="#fff3bd" stroke="none"/>
    </g>
    <path d="M-32 -12Q-23 -16 -13 -7L-4 -9L3 -4L3 4L-6 8L-12 5Q-28 11 -34 1" fill="#e08039"/>
    <path d="M-30 -10Q-25 -13 -14 -4L-5 -7L1 -2L-7 -2L-6 3L-13 0L-19 4L-26 1Z" fill="#ffe5a1" stroke="none"/>
  </g>`
}

const bunting = Array.from({length: 34}, (_, index) => {
  const color = ['#ff2012', '#fff', '#0050ff'][index % 3]
  return `<g transform="translate(${index * 64 + 31} 325)">
    <use href="#pit-pennant" fill="${color}" class="pit-flag" style="animation-delay:-${index * 83}ms"/>
  </g>`
}).join('')

// The menu titles share the shop's roof but replace the painted sign. Keep
// the fluorescent lights on either side and continue the seams to the back.
function headingArt(heading: string) {
  const width = Math.min(1190, 690 + heading.length * 36)
  const stripe = width / 2 + 36
  const bar = Math.min(190, 740 - stripe)
  return `<defs>
    <linearGradient id="pit-roof" x2="0" y2="1">
      <stop stop-color="#001e02"/><stop offset=".65" stop-color="#003508"/><stop offset="1" stop-color="#001d03"/>
    </linearGradient>
    <g id="pit-stripes" stroke="#080a0b" stroke-width="7" paint-order="stroke">
      <path fill="#ff2114" d="M0 -94H${bar}V-73H0Z"/>
      <path fill="#fff" d="M0 -57H${bar}V-36H0Z"/>
      <path fill="#006bff" d="M0 -20H${bar}V1H0Z"/>
      <path fill="#fffa" stroke="none" d="M0 -94H${bar}V-90H0ZM0 -20H${bar}V-16H0Z"/>
    </g>
    <text id="pit-title" text-anchor="middle" textLength="${width}" lengthAdjust="spacingAndGlyphs"
      font-family="Russo One, sans-serif" font-weight="400" font-size="184" letter-spacing="17">${heading.toUpperCase()}</text>
  </defs>
  <path fill="url(#pit-roof)" stroke="#000" stroke-width="6" d="M200 0H1972L1732 322H440Z"/>
  <path fill="none" stroke="#001403" stroke-width="4"
    d="M408 0L654 314M615 0L855 314M790 0L940 314M973 0L1030 314M1199 0L1142 314M1382 0L1232 314M1557 0L1317 314M1764 0L1518 314"/>
  <path fill="#008f22" d="M433 310H1740V322H433Z"/>
  <path fill="#fff" d="M433 313H1740V317H433Z"/>
  <g transform="translate(1067 255) skewX(-21)" stroke-linejoin="round">
    <use href="#pit-stripes" x="${-stripe - bar}"/>
    <use href="#pit-stripes" x="${stripe}"/>
    <use href="#pit-title" y="6" stroke="#000" stroke-width="26"/>
    <use href="#pit-title" stroke="#00932b" stroke-width="21"/>
    <use href="#pit-title" stroke="#070b0c" stroke-width="16"/>
    <use href="#pit-title" stroke="#fff" stroke-width="8" fill="#fff"/>
  </g>`
}

export function garageArt(heading?: string): string {
  return `<div class="pit-panorama" aria-hidden="true">
    <svg viewBox="0 48 2172 643" preserveAspectRatio="none"${heading ? ' class="pit-menu"' : ''}>
      <defs>
        <image id="pit-shop" width="2172" height="724" href="${workshop}"/>
        <image id="pit-wing" y="24" width="686" height="683" preserveAspectRatio="none" href="${wing}"/>
        <g id="pit-pennant">
          <path d="M-28 0H28L0 53Z" stroke="#110a15" stroke-width="4" stroke-linejoin="round"/>
          <path d="M-24 3H21L-5 8L-16 6L-5 30Z" fill="#fff" opacity=".8"/>
          <path d="M23 4L0 48L4 20Z" fill="#110a42" opacity=".35"/>
        </g>
        <linearGradient id="pit-trim">
          <stop stop-color="#000"/><stop offset=".25" stop-color="#a1a2bc"/>
          <stop offset=".4" stop-color="#414666"/><stop offset=".8" stop-color="#101020"/>
          <stop offset="1" stop-color="#000"/>
        </linearGradient>
        <radialGradient id="pit-light">
          <stop stop-color="#a9ffff" stop-opacity=".68"/><stop offset="1" stop-color="#5affd8" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <use href="#pit-wing" x="-686"/>
      <use href="#pit-wing" x="2172"/>
      <use href="#pit-shop"/>
      ${heading ? headingArt(heading) : ''}
      <g fill="url(#pit-trim)">
        <rect x="-16" y="0" width="28" height="667"/>
        <rect x="2160" y="0" width="28" height="667"/>
      </g>
      <g class="pit-lights" fill="url(#pit-light)">
        <ellipse cx="244" cy="110" rx="400" ry="129" transform="rotate(25 244 110)"/>
        <ellipse cx="1928" cy="110" rx="400" ry="129" transform="rotate(-25 1928 110)"/>
      </g>
      <path fill="#ffdd00" d="M12 325H2160V382H12Z"/>
      ${bunting}
      ${wheelCrew(455, 621, false)}
      ${wheelCrew(1740, 622, true)}
      <!-- Continue the roller shutter behind the gesturing pit chief's forearm. -->
      <svg x="1045" y="525" width="24" height="31" viewBox="1155 525 24 31">
        <use href="#pit-shop"/>
      </svg>
      <g transform="translate(1073 546)">
        <g class="pit-briefing">
          <path d="M-7 5L-18 1L-22 -10L-33 -16Q-34 -21 -28 -21L-13 -17L-9 -12L-6 -17L-3 -13L-3 -5Z" fill="#ffb144" stroke="#1d1013" stroke-width="3"/>
          <path d="M-30 -19L-17 -16L-10 -8L-18 -13Z" fill="white"/>
          <path d="M-1 11Q-9 8 -15 1L-6 -12L5 -9L6 6Z" fill="#df1603" stroke="#210a12" stroke-width="3"/>
          <path d="M-9 1L-5 -8L3 -6Z" fill="#fff1d3"/>
        </g>
      </g>
    </svg>
  </div>`
}
