/** Display completed hundredths of a second at the race's 60 Hz tick rate. */
export function raceTime(ticks: number) {
  const elapsed = Math.floor(ticks / 60)
  const minutes = Math.floor(elapsed / 60)
  const seconds = String(elapsed % 60).padStart(2, '0')
  const hundredths = String(Math.floor(ticks % 60 * 100 / 60)).padStart(2, '0')
  return `${minutes}:${seconds}.${hundredths}`
}
