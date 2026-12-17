import './cards.css'

// Front outlines on a 100-unit signwriter's grid. The cutouts run counterclockwise
// so their inside walls catch the same light as the outside of the letters.
const glyphs: Record<string, number[][]> = {
  0: [[0,17,17,0,71,0,88,17,88,71,71,88,17,88,0,71],[26,20,26,68,62,68,62,20]],
  5: [[0,0,88,0,88,20,26,20,26,34,71,34,88,51,88,71,71,88,0,88,0,68,62,68,62,54,0,54]],
  6: [[0,17,17,0,84,0,84,20,26,20,26,34,71,34,88,51,88,71,71,88,17,88,0,71],[26,54,26,68,62,68,62,54]],
  7: [[0,0,88,0,88,20,48,88,17,88,58,20,0,20]],
  8: [[0,17,17,0,71,0,88,17,88,34,79,44,88,54,88,71,71,88,17,88,0,71,0,54,9,44,0,34],[26,20,26,34,62,34,62,20],[26,54,26,68,62,68,62,54]],
  9: [[0,17,17,0,71,0,88,17,88,71,71,88,4,88,4,68,62,68,62,54,17,54,0,37],[26,20,26,34,62,34,62,20]],
  1: [[14,20, 34,0, 57,0, 57,69, 72,69, 72,88, 14,88, 14,69, 31,69, 31,28, 14,41]],
  2: [[0,17, 17,0, 71,0, 88,17, 88,40, 73,55, 26,55, 26,68, 88,68, 88,88, 0,88, 0,50, 15,35, 62,35, 62,20, 26,20, 26,27, 0,27]],
  3: [[0,17, 17,0, 71,0, 88,17, 88,33, 77,44, 88,55, 88,71, 71,88, 17,88, 0,71, 0,62, 26,62, 26,68, 62,68, 62,54, 32,54, 32,34, 62,34, 62,20, 26,20, 26,26, 0,26]],
  4: [[0,0, 26,0, 26,44, 49,44, 49,21, 75,21, 75,44, 88,44, 88,64, 75,64, 75,88, 49,88, 49,64, 0,64]],
  P: [[0,0, 71,0, 88,17, 88,43, 71,60, 27,60, 27,88, 0,88],
      [27,19, 27,41, 61,41, 61,19]],
  L: [[0,0, 27,0, 27,67, 80,67, 80,88, 0,88]],
  A: [[0,23, 23,0, 65,0, 88,23, 88,88, 61,88, 61,61, 27,61, 27,88, 0,88],
      [27,24, 27,42, 61,42, 61,24, 56,19, 32,19]],
  Y: [[0,0, 26,0, 44,30, 62,0, 88,0, 57,52, 57,88, 31,88, 31,52]],
  E: [[0,0, 80,0, 80,20, 27,20, 27,34, 66,34, 66,54, 27,54, 27,68, 80,68, 80,88, 0,88]],
  R: [[0,0, 71,0, 88,17, 88,40, 74,54, 90,88, 62,88, 48,57, 27,57, 27,88, 0,88],
      [27,19, 27,38, 61,38, 61,19]],
  S: [[0,17, 17,0, 71,0, 88,17, 88,26, 62,26, 62,20, 26,20, 26,34, 72,34, 88,50, 88,71, 71,88, 17,88, 0,71, 0,62, 26,62, 26,68, 62,68, 62,54, 16,54, 0,38]],
  C: [[0,17, 17,0, 71,0, 88,17, 88,31, 61,31, 61,21, 27,21, 27,67, 61,67, 61,57, 88,57, 88,71, 71,88, 17,88, 0,71]],
}

// Project each edge 12 units down and right, shading the three visible
// orientations independently. A single diagonal reflection runs across the line.
function lettering(text: string, x: number, y: number) {
  let face = '', right = '', bottom = '', angle = ''
  for (const character of text) {
    if (character === ' ') {
      x += 80
      continue
    }
    for (const contour of glyphs[character]) {
      face += 'M'
      for (let i = 0; i < contour.length; i += 2) {
        const u = x + contour[i], v = contour[i + 1]
        face += `${u} ${v} `
        const dx = x + contour[(i + 2) % contour.length] - u
        const dy = contour[(i + 3) % contour.length] - v
        if (dy <= dx) continue
        const side = `M${u} ${v}l${dx} ${dy} 12 12 ${-dx} ${-dy}z`
        if (!dx) right += side
        else if (!dy) bottom += side
        else angle += side
      }
      face += 'z'
    }
    x += 114
  }
  return `<g transform="translate(0 ${y}) scale(1 .9)" fill="currentColor" stroke-linejoin="round">
    <path d="${right}${angle}${bottom}" stroke="currentColor" stroke-width="1"/>
    <g fill="#170623">
      <path opacity=".65" d="${bottom}"/>
      <path opacity=".5" d="${angle}"/>
      <path opacity=".37" d="${right}"/>
    </g>
    <path d="${face}"/>
    <path d="${face}" fill="url(#card-stripes)" stroke="#330f28" stroke-opacity=".55" stroke-width="2"/>
    <path d="${face}" fill="url(#card-gloss)" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" transform="translate(-1 -1)"/>
  </g>`
}

const reflections = `<defs>
  <linearGradient id="card-stripes" gradientUnits="userSpaceOnUse" x2="25" y2="25" spreadMethod="repeat">
    <stop stop-color="#180621" stop-opacity=".87"/>
    <stop offset=".1" stop-color="#180621" stop-opacity=".7"/>
    <stop offset=".11" stop-color="white" stop-opacity=".93"/>
    <stop offset=".17" stop-color="white" stop-opacity=".58"/>
    <stop offset=".65" stop-color="white" stop-opacity=".2"/>
    <stop offset=".66" stop-color="white" stop-opacity="0"/>
    <stop offset=".85" stop-color="#180621" stop-opacity="0"/>
    <stop offset="1" stop-color="#180621" stop-opacity=".87"/>
  </linearGradient>
  <linearGradient id="card-gloss" x2="0" y2="1">
    <stop stop-color="white" stop-opacity=".58"/>
    <stop offset=".13" stop-color="white" stop-opacity="0"/>
    <stop offset=".7" stop-color="#340e25" stop-opacity="0"/>
    <stop offset=".98" stop-color="#340e25" stop-opacity=".32"/>
  </linearGradient>
</defs>`

export function playersArt(): string {
  return `<div class="arcade-card">
    <svg viewBox="0 0 1200 900" aria-hidden="true">${reflections}
      <g transform="translate(12) scale(.94 1)">
        <g class="arcade-cycle">${lettering('1 PLAYER', 157, 240)}</g>
        <g class="arcade-locked">
          ${lettering('2 PLAYERS', 157, 360)}
          ${lettering('3 PLAYERS', 157, 480)}
          ${lettering('4 PLAYERS', 157, 600)}
        </g>
      </g>
    </svg>
    <button data-players="1" aria-label="1 Player"></button>
  </div>`
}

export function raceArt(number = 1): string {
  const width = (4 + String(number).length) * 114 + 66
  const scale = Math.min(1, 1100 / width)
  return `<div class="arcade-card">
    <svg viewBox="0 0 1200 900" role="img" aria-label="Race ${number}">${reflections}
      <g class="arcade-cycle" transform="translate(${600 - width * scale / 2} 180) scale(${scale})">${lettering('RACE ' + number, 0, 0)}</g>
    </svg>
  </div>`
}
