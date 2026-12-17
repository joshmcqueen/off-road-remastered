// Bank 3, equipment and motion. Keep addresses in one place and send only
// lookup data to the simulator. No executable code or CPU emulation in-game.
export function extractPhysics(read) {
  const table = (address, length) => read(3, address, length)
  const stock = [0xe000, 0xe007, 0xe00e, 0xe015, 0xe01c].map(a => table(a, 1)[0])
  if (stock[2] !== 55 || stock[1] !== 1) throw Error('Unexpected stock truck stats')
  return {
    grip: table(0xe000, 7),
    acceleration: table(0xe007, 7),
    topSpeed: table(0xe00e, 7),
    launchLow: table(0xe015, 7),
    launchHigh: table(0xe01c, 7),
    angle: table(0xe031, 24),
    motion: table(0xe0b5, 15 * 16),
    traction: table(0xdff1, 15),
    transitions: read(2, 0x8b47, 9 * 9),
    approach: table(0xce50, 24),
    // $D737 can index two bytes beyond the obvious repeating pattern. The
    // instruction checks only whether they are zero, so store booleans.
    launch: table(0xab21, 13).map(n => Number(n !== 0)),
    ricochet: [...table(0xde46, 4 * 24), ...table(0xdf69, 24)],
    scrape: [...table(0xce44, 12), ...table(0xdef1, 3 * 24), ...table(0xcec3, 24)],
  }
}
