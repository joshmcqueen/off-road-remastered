// These small sections of the stands are inside the course image. Follow
// the front rail of each bank, keeping the rows clear of the racing line.
type Point = [number, number]
const corner = (width: number): Point[] => [[0, 0], [width, 0], [0, width * 2]]
const sections: Record<string, Point[][]> = {
  'snes-blaster': [corner(23), [[256, 192], [232, 192], [256, 144]]],
  'snes-big-dukes': [corner(23)],
  'snes-sidewinder': [corner(23)],
  'snes-cliffhanger': [corner(11)],
  'snes-fandango': [corner(11)],
  'snes-hurricane-gulch': [
    [[0, 0], [38, 0], [24, 9], [0, 56]],
    [[44, 0], [212, 0], [200, 13], [56, 13]],
  ],
  'snes-huevos-grande': [corner(19)],
}

export function paintBleachers(ctx: CanvasRenderingContext2D, id: string) {
  const banks = sections[id]
  if (!banks) return
  // Match the shadowed navy benches, blocky fans and hats in stadium.ts.
  const shirts = ['#c44632','#38649a','#718fb9','#356f74','#db9330','#b8b1a2','#334a72','#934744']
  const faces = ['#bc7856','#e1a475','#85503a','#c88b67']
  let seed = 9878
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const pick = (colors: string[]) => colors[Math.floor(random() * colors.length)]
  for (const points of banks) {
    const outline = new Path2D()
    for (const [x, y] of points) outline.lineTo(x, y)
    outline.closePath()
    ctx.save()
    ctx.clip(outline)
    const xs = points.map(p => p[0]), ys = points.map(p => p[1])
    const left = Math.min(...xs), right = Math.max(...xs)
    for (let row = Math.min(...ys); row < Math.max(...ys); row += 4.3) {
      ctx.fillStyle = '#18233a'
      ctx.fillRect(left, row, right - left, 4.5)
      ctx.fillStyle = '#43516a'
      ctx.fillRect(left, row + 1.1, right - left, .48)
      for (let x = left + 1; x < right; x += 3.25) {
        if ((x - left) % 32.5 < 3) {
          ctx.fillStyle = '#38445b'
          ctx.fillRect(x - 1, row, 3, 4)
          continue
        }
        if (random() < .16) continue
        const u = x + random() * .6, v = row + 1.2 + random() * .72
        const shirt = pick(shirts), face = pick(faces)
        ctx.fillStyle = shirt
        ctx.fillRect(u - 1, v, 2, 1.95)
        ctx.fillStyle = '#0c162d66'
        ctx.fillRect(u - 1, v + 1.32, 2, .75)
        if (random() < .26) {
          const arm = random() < .5 ? -1.35 : .89
          ctx.fillStyle = shirt
          ctx.fillRect(u + arm, v - .65, .52, 1.95)
          ctx.fillStyle = face
          ctx.fillRect(u + arm, v - 1.05, .52, .58)
        }
        ctx.fillStyle = face
        ctx.fillRect(u - .6, v - .97, 1.2, 1.28)
        ctx.fillStyle = random() < .46 ? pick(shirts) : '#231b27'
        ctx.fillRect(u - .7, v - 1.35, 1.4, .65)
      }
    }
    ctx.restore()
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#182238'
    ctx.lineWidth = 2
    ctx.stroke(outline)
    ctx.strokeStyle = '#e7ae52'
    ctx.lineWidth = .42
    ctx.stroke(outline)
  }
}
