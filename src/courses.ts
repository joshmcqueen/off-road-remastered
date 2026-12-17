export interface Course {
  readonly id: string
  readonly name: string
  readonly origin: 'original' | 'custom'
  readonly platform: 'nes' | 'snes'
  readonly index: number
  readonly laps: number
  readonly cue: number
}

// Cartridge indices differ even for the same named track. Keep corresponding
// tracks in the same picker slots so swapping console tabs is predictable.
const catalog: readonly [name: string, nes: number | null, snes: number][] = [
  ['Fandango', 5, 4],
  ['Sidewinder', 0, 2],
  ['Wipeout', 4, 7],
  ['Big Dukes', 2, 1],
  ['Blaster', 6, 0],
  ['Cliffhanger', 7, 3],
  ['Huevos Grande', 1, 6],
  ['Hurricane Gulch', 3, 5],
  ['Cuttoff Pass', null, 8],
  ['Boulder Hill', null, 9],
  ['Redoubt-about', null, 10],
  ['Rio Trio', null, 11],
  ['Leapin’ Lizards', null, 12],
  ['Shortcut', null, 13],
  ['Pig Bog', null, 14],
  ['Volcano Valley', null, 15],
]

function coursesFor(platform: Course['platform']): readonly Course[] {
  return catalog.flatMap(([name, nes, snes]) => {
    const index = platform === 'nes' ? nes : snes
    if (index === null) return []
    const slug = name.toLowerCase().replaceAll('’', '').replaceAll(' ', '-')
    const id = platform === 'nes' ? slug : 'snes-' + slug
    // Use the matching original theme for shared courses. Rotate the eight
    // racing themes for the additional circuits, like the SNES score does.
    return [{ id, name, index, platform, origin: 'original' as const, laps: 4, cue: nes ?? (snes & 7) }]
  })
}

export const nesCourses = coursesFor('nes')
export const snesCourses = coursesFor('snes')
export const customCourses: readonly Course[] = []
export const originalCourses = [...snesCourses, ...nesCourses]
