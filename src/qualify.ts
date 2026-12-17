import truck from './art/qualify.webp'
import './qualify.css'

export function qualifyArt(): string {
  return `
    <div class="qualify">
      <svg viewBox="0 0 1200 900" role="img" aria-label="Qualifying races. Continues allowed.">
        <defs>
          <linearGradient id="qualify-coral" x2="0" y2="1">
            <stop stop-color="#ffc9aa"/>
            <stop offset=".45" stop-color="#ff8371"/>
            <stop offset=".46" stop-color="#f44944"/>
            <stop offset="1" stop-color="#ff8074"/>
          </linearGradient>
          <text id="qualify-head" x="600" y="542" font-size="54" textLength="611" lengthAdjust="spacingAndGlyphs">QUALIFYING RACES</text>
          <text id="qualify-sub" x="600" y="661" font-size="44" textLength="854" lengthAdjust="spacingAndGlyphs">-- CONTINUES ALLOWED --</text>
        </defs>
        <image x="375" y="158" width="450" height="270" href="${truck}"/>
        <path class="qualify-glint" fill="#ffffef" d="M719 157l3 33 27 3-27 3-3 33-3-33-27-3 27-3z"/>
        <use href="#qualify-head" y="5" fill="#84171d" stroke="#84171d" stroke-width="2"/>
        <use href="#qualify-head" fill="url(#qualify-coral)" stroke="#ff937b"/>
        <use href="#qualify-sub" y="4" fill="#884544"/>
        <use href="#qualify-sub" fill="#ffc6b6"/>
      </svg>
    </div>`
}
