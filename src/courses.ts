export interface Course {
  readonly id: string
  readonly name: string
  readonly origin: 'original' | 'custom'
  readonly laps: number
  readonly cue: number
}

const fandango: Course = {
  id: 'fandango', name: 'Fandango', origin: 'original', laps: 4, cue: 0x05,
}

// Pickers list each playable course once. The race sequence can revisit a course.
export const originalCourses: readonly Course[] = [fandango]
export const customCourses: readonly Course[] = []
export const originalSequence: readonly Course[] = [fandango]
