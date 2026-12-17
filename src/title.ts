import driver from './art/title-driver.webp'
import logo from './art/title-logo.webp'
import './title.css'

// Keep the 4:3 layout fixed while revealing the rest of the sleeve and flag on wider displays.
export function titleArt(): string {
  return `<div class="title-art">
    <svg viewBox="0 0 1200 900" role="img" aria-label="Ivan ‘Ironman’ Stewart’s Super Off Road">
      <defs>
        <pattern id="title-checks" width="224" height="900" patternUnits="userSpaceOnUse">
          <rect fill="#030715" width="112" height="900"/>
        </pattern>
        <linearGradient id="title-chrome" x2="0" y2="1">
          <stop stop-color="#fdffff"/>
          <stop offset=".47" stop-color="#879cc2"/>
          <stop offset=".5" stop-color="#6379a4"/>
          <stop offset="1" stop-color="#daeaff"/>
        </linearGradient>
        <path id="title-frame" d="M0 0h598v14h-9v52h9v14H0V66h9V14H0z"/>
        <path id="title-glint" fill="white" d="M0-27 4-4 29 0 4 4 0 27-4 4-29 0-4-4Z"/>
      </defs>
      <g fill="url(#title-checks)" shape-rendering="crispEdges">
        <rect class="title-flag" x="-1344" y="840" width="4032" height="90"/>
        <rect class="title-flag" x="-1344" y="750" width="4032" height="90" transform="translate(112)"/>
        <rect class="title-flag" x="-1344" y="660" width="4032" height="90"/>
        <rect class="title-flag" x="-1344" y="570" width="4032" height="90" transform="translate(112)"/>
      </g>
      <image href="${driver}" x="365" y="236" width="1115" height="666" preserveAspectRatio="none"/>
      <g transform="translate(72 121)" stroke-linejoin="round" paint-order="stroke">
        <use href="#title-frame" fill="#031d59" stroke="#031334" stroke-width="8" y="4"/>
        <use href="#title-frame" fill="#103887" stroke="url(#title-chrome)" stroke-width="5"/>
        <text x="299" y="69" text-anchor="middle" font-family="Russo One, sans-serif" font-size="83"
            textLength="549" lengthAdjust="spacingAndGlyphs" fill="url(#title-chrome)">IRONMAN</text>
        <text x="299" y="54" text-anchor="middle" font-family="Russo One, sans-serif" font-size="39"
            textLength="493" lengthAdjust="spacingAndGlyphs" letter-spacing="9"
            fill="#fffdf4" stroke="#050c1f" stroke-width="8">Ivan Stewart’s</text>
        <g transform="translate(569 -2)"><use href="#title-glint" class="title-spark"/></g>
      </g>
      <image href="${logo}" x="65" y="218" width="608" height="246" preserveAspectRatio="none"/>
      <g transform="translate(265 326)"><use href="#title-glint" class="title-spark"/></g>
    </svg>
  </div>`
}
