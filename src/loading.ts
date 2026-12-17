import type { GameAudio } from './audio.ts'
import { courseImage } from './courseImage.ts'
import { originalCourses } from './courses.ts'

const art = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' })

function decode(url: string) {
  const image = new Image()
  image.src = url
  return image.decode()
}

export async function preload(audio: GameAudio) {
  const progress = document.querySelector<HTMLProgressElement>('#load-progress')!
  const assets = [
    ...Object.values(art).map(decode),
    ...originalCourses.map(course => decode(courseImage(course))),
    ...Array.from(document.fonts, font => font.load()),
    ...audio.preload(),
  ]
  progress.max = assets.length
  await Promise.all(assets.map(async asset => {
    try {
      await asset
    } catch (error) {
      // Keep the game playable when a sound or illustration is unavailable.
      console.warn('Unable to preload game asset', error)
    }
    progress.value++
  }))
}
