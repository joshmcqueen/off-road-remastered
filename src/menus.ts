import { collections, type Setup } from './setup.ts'
import type { Course } from './courses.ts'
import { paintBleachers } from './bleachers.ts'
import { blasterMarkers, blasterSpans, cableRow, flagColors, stayHeight } from './blaster.ts'
import { courseImage as image } from './courseImage.ts'
import { garageArt } from './garage.ts'
import { paintSignBases, paintSigns } from './trackSigns.ts'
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

function tabBar(s: Setup) {
  return `<div class="course-tabs" role="tablist" aria-label="Track collection">
    ${collections.map(({name, id}, i) => `
      <button type="button" role="tab" id="tab-${id}" data-platform="${id}" aria-label="${name}"
        aria-controls="course-panel" aria-selected="${s.collectionIndex === i}" tabindex="${s.collectionIndex === i ? 0 : -1}">
        ${plate(name, {snes: 'gold', nes: 'red', custom: 'blue'}[id])}
      </button>`).join('')}
  </div>`
}

// The background capture omits Blaster's sprite layer. Project the same
// resting pennants as the race onto both sizes of the original track image.
function blasterFlags() {
  const spans = blasterSpans.map(({ left, right, row, west, east, base }) => {
    const point = (t: number, drop = 0) => `${left + (right - left) * t},${cableRow(row, t) + drop}`
    const n = flagColors.length
    const cable = Array.from({length: n + 1}, (_, i) => point(i / n))
    const flags = flagColors.map((color, i) =>
      `<polygon fill="#${color.toString(16).padStart(6, '0')}"
        points="${cable[i]} ${cable[i + 1]} ${point((i + .5) / n, 4.9)}"/>`).join('')
    return `<path stroke="#fff8da" stroke-width=".65" d="M${west} ${base}L${left} ${row - stayHeight}M${east} ${base}L${right} ${row - stayHeight}"/>
      <path class="pole" stroke="#fff8da" stroke-width="1.2" d="M${left} ${row}v-16M${right} ${row}v-16"/>
      ${flags}<polyline fill="none" stroke="#281a22" stroke-width=".65" points="${cable.join(' ')}"/>`
  })
  const markers = blasterMarkers.map(({ x, row }) => `<g transform="translate(${x} ${row})">
    <path fill="#1681fa" d="M0 -14l6 3-6 2Z"/>
    <path class="pole" stroke="#fff8da" d="M0 0v-14"/>
  </g>`)
  return `<svg viewBox="0 0 256 192" aria-hidden="true">${spans.join('')}${markers.join('')}</svg>`
}

function mapArt(course: Course, preview = false) {
  const img = `<img src="${image(course)}" alt="">`
  const flags = course.id === 'snes-blaster'
  if (!preview && !flags) return img
  return `<span class="course-map${flags ? ' blaster-map' : ''}">${img}${flags ? blasterFlags() : ''}</span>`
}

function details(course: Course) {
  return `${plate(course.name, 'gold', course.laps)}${mapArt(course, true)}`
}

// Keep the original tile preview under the same lettering and crowd as
// the race. Hovering doesn't require building the circuit or its mesh.
function previewInk(map: HTMLElement, id: string) {
  if (map.querySelector('canvas')) return
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 576
  canvas.ariaHidden = 'true'
  const ctx = canvas.getContext('2d')!
  ctx.scale(3, 3)
  paintSignBases(ctx, id)
  paintSigns(ctx, id)
  paintBleachers(ctx, id)
  map.querySelector('img')!.after(canvas)
}

function choices(s: Setup) {
  const {courses, columns} = s.collection
  if (courses.length === 0) return '<p class="course-empty">No custom tracks yet</p>'
  const current = courses[s.courseIndex]
  return `<div class="course-grid" style="--columns:${columns}">
      ${courses.map((course, i) => `
        <button type="button" class="course" data-course="${course.id}" data-index="${i}"
            tabindex="${i === s.courseIndex ? 0 : -1}" aria-current="${i === s.courseIndex}"
            aria-label="${course.name}" aria-description="${course.laps} laps">
          ${mapArt(course)}
          <span class="course-name">${course.name}</span>
        </button>`).join('')}
    </div>
    <button type="button" id="course-preview" data-preview tabindex="-1" aria-label="Race ${current.name}">
      ${details(current)}
    </button>`
}

function controls(s: Setup) {
  return `<div class="menu-keys">
    <span><kbd>A</kbd><kbd>D</kbd> Tabs</span>
    ${s.collection.courses.length ? `<span><kbd>↑↓←→</kbd> Track</span>
      <button type="button" data-confirm tabindex="-1"><kbd>Enter</kbd> Race</button>` : ''}
    <button type="button" data-back><kbd>Esc</kbd> Back</button>
  </div>`
}

export function menuArt(s: Setup) {
  return `<section class="garage-menu" aria-label="Level Select">
    <div class="menu-header">${garageArt('Level Select')}</div>
    <div class="menu-frame">
      ${fittings}${tabBar(s)}
      <div id="course-panel" class="panel-${s.collection.id}" role="tabpanel" aria-labelledby="tab-${s.collection.id}">
        ${choices(s)}
      </div>
      ${controls(s)}
    </div>
  </section>`
}

// Only replace the panel when changing tabs. Keep the animated crew and all
// thumbnails mounted while using the arrows or moving the mouse.
export function updateMenu(root: HTMLElement, s: Setup, focus: boolean) {
  const panel = root.querySelector<HTMLElement>('#course-panel')!
  const tab = root.querySelector<HTMLButtonElement>(`[data-platform="${s.collection.id}"]`)!
  if (tab.ariaSelected !== 'true') {
    const previous = root.querySelector<HTMLButtonElement>('[data-platform][aria-selected="true"]')!
    previous.ariaSelected = 'false'
    previous.tabIndex = -1
    tab.ariaSelected = 'true'
    tab.tabIndex = 0
    panel.setAttribute('aria-labelledby', tab.id)
    panel.className = 'panel-' + s.collection.id
    panel.innerHTML = choices(s)
    root.querySelector('.menu-keys')!.outerHTML = controls(s)
  }
  const selected = panel.querySelector<HTMLButtonElement>(`[data-index="${s.courseIndex}"]`)
  if (selected && selected.ariaCurrent !== 'true') {
    const previous = panel.querySelector<HTMLButtonElement>('[aria-current="true"]')!
    previous.ariaCurrent = 'false'
    previous.tabIndex = -1
    selected.ariaCurrent = 'true'
    selected.tabIndex = 0
    const current = s.collection.courses[s.courseIndex]
    const preview = panel.querySelector<HTMLButtonElement>('#course-preview')!
    preview.ariaLabel = 'Race ' + current.name
    preview.innerHTML = details(current)
  }
  if (selected) previewInk(panel.querySelector('#course-preview .course-map')!, s.collection.courses[s.courseIndex].id)
  if (focus || root.querySelector('[data-platform]:focus, [data-course]:focus')) {
    const target = s.onTabs ? tab : selected
    target?.focus({preventScroll:true})
  }
}
