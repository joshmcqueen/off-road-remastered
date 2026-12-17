// Cut banks below the upper lanes. Add relief to the same neutral-gray
// layer as the tire wear. Both contours terminate underneath the rails.
export function paintBanks(ctx: CanvasRenderingContext2D) {
  let seed = 91733
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const width = 256, height = 64
  ctx.save()
  ctx.clip(new Path2D('M0 59H71L90 75H98L101 80V85L96 91H80L60 101L36 107H30L0 116Z ' +
    'M256 59H201L183 75H172L165 81L168 91H196L213 106H256Z'))
  ctx.translate(0, 55)
  ctx.globalAlpha = .68
  const shade = ctx.createLinearGradient(0, 5, 0, 54)
  shade.addColorStop(0, '#585858')
  shade.addColorStop(.45, '#707070')
  shade.addColorStop(1, '#808080')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)

  // Short shelves of ochre among darker patches of compacted earth.
  for (let i = 0; i < 720; i++) {
    const x = random() * width, y = random() * height
    const rx = 2 + random() * 13, ry = .6 + random() * 4
    const slope = .4 * random() - .2
    ctx.beginPath()
    for (let j = 0; j < 26; j++) {
      const angle = Math.PI * j / 13
      const u = Math.cos(angle) * rx * (.85 + random() * .3)
      ctx.lineTo(x + u, y + u * slope + ry * Math.sin(angle) * (.75 + random() * .5))
    }
    ctx.fillStyle = i % 2 ? '#44130d36' : '#e5773328'
    ctx.fill()
  }

  // Rain cuts branching furrows into the softer patches. Tilt both the
  // recessed channel and its lit lip in the direction of the runoff.
  function furrow(x: number, y: number, w: number, length: number, slope: number) {
    ctx.save()
    ctx.transform(1, 0, slope, 1, x, y)
    const channel = ctx.createLinearGradient(-w, 0, w, 0)
    channel.addColorStop(0, '#40160c00')
    channel.addColorStop(.43, '#360f0a85')
    channel.addColorStop(.61, '#df783754')
    channel.addColorStop(1, '#e2844200')
    ctx.fillStyle = channel
    ctx.beginPath()
    for (const side of [-1, 1]) {
      for (let j = -8; j <= 8; j++) {
        const t = (1 + side * j / 8) / 2
        ctx.lineTo(w * (side * Math.sin(t * Math.PI) + random() * .92 - .46), t * length)
      }
    }
    ctx.fill()
    ctx.restore()
  }
  for (let i = 0; i < 520; i++) {
    const x = random() * width, y = random() * (height + 12) - 12
    const w = .5 + 3 * random(), length = 2 + 21 * random() ** 2
    const slope = random() * .84 - .42
    furrow(x, y, w, length, slope)
    if (length > 10) furrow(x + slope * length * .55, y + length * .55, w * .7, length * .58, -slope)
  }

  for (let i = 0; i < 14000; i++) {
    const size = .12 + random() ** 5 * .86
    ctx.fillStyle = i % 3 ? '#4d1b1160' : '#eba5646a'
    ctx.fillRect(random() * width, random() * height, size, size * .6)
  }
  ctx.restore()
}
