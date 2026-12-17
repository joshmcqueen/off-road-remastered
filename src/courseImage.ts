import type { Course } from './courses.ts'

const maps = import.meta.glob<string>('./generated/courses/*.png', {
  eager: true, query: '?url', import: 'default',
})

export function courseImage(course: Course) {
  return maps[`./generated/courses/${course.platform}-${course.index}.png`]
}
