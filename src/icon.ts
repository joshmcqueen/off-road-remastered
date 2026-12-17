// Miniature of the race truck for both the shop counter and the course pennant.
export function truckIcon(color: string): string {
  const wheel = (x: number) => `<g transform="translate(${x} 26)">
    <circle r="11" fill="#0c0b18"/><circle r="6" fill="#fece48"/><circle r="3" fill="#232033"/>
  </g>`
  return `<svg viewBox="0 0 84 38" aria-hidden="true">
    <path fill="${color}" stroke="#0c0b18" stroke-width="3" stroke-linejoin="round"
      d="M3 25 7 14 23 11 36 2H55L59 11H81L79 23 72 27H12Z"/>
    <path fill="#fff7df" d="M7 14 23 11H54L24 14 17 17H6ZM33 5 36 2H55L54 5ZM58 11H81L79 14H58Z"/>
    <path fill="#13182b" d="M28 11 37 5H42L39 11ZM45 5H53L54 11H42Z"/>
    <path fill="#fff" d="M5 18H12L10 22H4ZM31 21 54 14 51 18 28 24Z"/>
    <path fill="#ffbf29" d="M34 24 52 19 48 23 33 26Z"/>
    ${wheel(21)}${wheel(65)}
  </svg>`
}
