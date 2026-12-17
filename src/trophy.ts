import './trophy.css'

// The four poses share a single atlas, ordered red, yellow, blue, green.
export function trophyArt(i: number): string {
  return `<div class="shop-trophy" aria-hidden="true" style="--trophy-index:${i}"></div>`
}
