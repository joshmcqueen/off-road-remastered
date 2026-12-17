import { glove } from './country.ts'
import { originalCourses } from './courses.ts'
import { garageArt } from './garage.ts'
import type { Setup } from './setup.ts'
import './menus.css'

// All the painted signs share a stamped metal rim, bolt heads and reflections.
const fittings = `<svg width="0" height="0" aria-hidden="true" style="position:absolute">
  <defs>
    <path id="plate-rim" d="M29 1H771L799 29V95L771 123H29L1 95V29Z"/>
    <path id="plate-center" d="M33 9H767L791 33V91L767 115H33L9 91V33Z"/>
    <linearGradient id="plate-edge" x2="0" y2="1">
      <stop stop-color="white" stop-opacity=".82"/>
      <stop offset=".065" stop-color="white" stop-opacity=".48"/>
      <stop offset=".25" stop-color="white" stop-opacity=".76"/>
      <stop offset=".26" stop-color="#100418" stop-opacity=".26"/>
      <stop offset=".71" stop-color="#100418" stop-opacity=".18"/>
      <stop offset=".72" stop-color="#100418" stop-opacity=".32"/>
      <stop offset=".92" stop-color="#100418" stop-opacity=".56"/>
      <stop offset="1" stop-color="#100418" stop-opacity=".69"/>
    </linearGradient>
    <linearGradient id="plate-gloss" x2="0" y2="1">
      <stop stop-color="#fff" stop-opacity=".29"/>
      <stop offset=".08" stop-color="#fff" stop-opacity=".08"/>
      <stop offset=".48" stop-color="#fff" stop-opacity=".02"/>
      <stop offset=".52" stop-color="#43061f" stop-opacity=".06"/>
      <stop offset=".95" stop-color="#240015" stop-opacity=".23"/>
      <stop offset="1" stop-color="#240015" stop-opacity=".12"/>
    </linearGradient>
    <linearGradient id="plate-sun">
      <stop stop-color="#fa9500" />
      <stop offset=".48" stop-color="#ffef34"/>
      <stop offset="1" stop-color="#ffba00"/>
    </linearGradient>
    <radialGradient id="plate-sheen">
      <stop stop-color="white"/>
      <stop offset="1" stop-color="white" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="plate-bolt" cx=".32" cy=".28" r=".68">
      <stop stop-color="#fff"/>
      <stop offset=".26" stop-color="#fff"/>
      <stop offset=".65" stop-color="#bfbac5"/>
      <stop offset="1" stop-color="#61575e"/>
    </radialGradient>
    <pattern id="plate-flag" width="32" height="24" patternUnits="userSpaceOnUse">
      <path fill="black" d="M0 0H32V24H0Z"/>
      <path fill="#fffdf1" d="M0 0H16V12H0ZM16 12H32V24H16Z"/>
    </pattern>
    <g id="plate-fittings">
      <circle cx="32" cy="26" r="6.5" fill="url(#plate-bolt)" stroke="#3d201b" stroke-width="1.4"/>
      <circle cx="32" cy="98" r="6.5" fill="url(#plate-bolt)" stroke="#3d201b" stroke-width="1.4"/>
      <ellipse cx="167" cy="6" rx="60" ry="4" fill="url(#plate-sheen)"/>
      <ellipse cx="282" cy="115" rx="125" ry="2" fill="url(#plate-sheen)"/>
    </g>
  </defs>
</svg>`

function option(s: Setup, index: number) {
  const selected = s.menuIndex === index
  return `type="button" data-option="${index}" tabindex="${selected ? 0 : -1}" aria-current="${selected}"`
}

function plate(label: string, color: string, laps?: number) {
  const width = Math.min(laps ? 440 : 520, label.length * 54)
  return `<svg class="menu-plate ${color}" viewBox="0 0 800 124" aria-hidden="true">
    <use href="#plate-rim" fill="currentColor" stroke="#fff9" stroke-width="2" stroke-linejoin="round"/>
    <use href="#plate-rim" fill="url(#plate-edge)" class="plate-outline"/>
    <use href="#plate-center" fill="${color === 'gold' ? 'url(#plate-sun)' : 'currentColor'}" stroke="#18071a70" stroke-width="2"/>
    <use href="#plate-center" fill="url(#plate-gloss)" class="plate-shade"/>
    <path d="M33 115H767" stroke="#fff8" stroke-width="1.6"/>
    <use href="#plate-fittings"/>
    <use href="#plate-fittings" transform="translate(800) scale(-1 1)"/>
    <g transform="translate(80 62) skewX(-24)">
      <path class="plate-stripes" fill="#fff9ec" d="M-32-17H32V-11H-32ZM-32-3H32V3H-32ZM-32 11H32V17H-32Z
        M608-17H672V-11H608ZM608-3H672V3H608ZM608 11H672V17H608Z"/>
      <path class="plate-checks" fill="url(#plate-flag)" stroke="#552e185c"
        d="M-40-24H40V24H-40ZM600-24H680V24H600Z"/>
    </g>
    <g transform="translate(400 ${laps ? 43 : 62}) skewX(-19)" text-anchor="middle">
      <text y="24" textLength="${width}" lengthAdjust="spacingAndGlyphs">${label.toUpperCase()}</text>
      ${laps ? `<text x="15" y="59" font-size="34">${laps} LAPS</text>
        <path stroke="#231222" stroke-width="4" d="M-187 41H-88M-187 49H-88M-187 57H-88M118 41H217M118 49H217M118 57H217"/>` : ''}
    </g>
  </svg>`
}

function sign(s: Setup, index: number, label: string, color: string) {
  return `<button class="mode-sign" ${option(s, index)} aria-label="${label}">
    ${plate(label, color)}${glove}
  </button>`
}

function picker(s: Setup) {
  const {name, laps} = originalCourses[s.courseIndex]
  const warning = s.inRunPicker && s.session.mode === 'original'
  return `<div class="course-choice">
    <button ${option(s, 0)} aria-label="${name}" aria-description="${laps} laps">
      ${plate(name, 'gold', laps)}
      <div id="course-preview"></div>
    </button>
    ${originalCourses.length > 1 ? `
      <button type="button" data-cycle="-1" aria-label="Previous track">‹</button>
      <button type="button" data-cycle="1" aria-label="Next track">›</button>` : ''}
    ${warning ? '<p>Choosing a track ends Original Game</p>' : ''}
  </div>`
}

function menuKeys(s: Setup) {
  const running = s.scene === 'levels' && s.inRunPicker
  const action = s.scene === 'levels' ? '<span class="race-action">Race</span><span class="mode-action">Select</span>' : 'Select'
  return `<div class="menu-keys">
    <button type="button" data-confirm tabindex="-1"><kbd>Enter</kbd> ${action}</button>
    ${running ? `<button ${option(s, 1)}>Game Mode</button>` : ''}
    <button type="button" data-back tabindex="-1"><kbd>Esc</kbd> Back</button>
  </div>`
}

export function menuArt(s: Setup) {
  let heading, content
  switch (s.scene) {
    case 'modes':
      heading = 'Game Mode'
      content = `<div class="mode-signs">
        ${sign(s, 0, 'Original Game', 'red')}
        ${sign(s, 1, 'Level Select', 'gold')}
        ${sign(s, 2, 'Custom Tracks', 'blue')}
      </div>`
      break
    case 'levels':
      heading = 'Level Select'
      content = picker(s)
      break
    case 'custom':
      heading = 'Custom Tracks'
      content = `<div class="menu-question">
        <p>No custom tracks yet</p>
        ${sign(s, 0, 'Back', 'gold')}
      </div>`
      break
    case 'exitRun':
      heading = 'End Run?'
      content = `<div class="menu-question">
        <p>Reset your truck and cash?<small>You'll keep your name and country.</small></p>
        ${sign(s, 0, 'Cancel', 'gold')}
        ${sign(s, 1, 'End Run', 'red')}
      </div>`
      break
    default: throw new Error('Unknown menu')
  }
  return `<section class="garage-menu" aria-label="${heading}">
    <div class="menu-header">${garageArt(heading)}</div>
    <div class="menu-frame">${fittings}${content}${menuKeys(s)}</div>
  </section>`
}
