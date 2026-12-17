// Fandango, in course XY. The ROM's terrain cells give the footprints, but a
// single feature can span several cells. Use the stage art for the grouping.
// Radii describe the exposed stone or hollow, excluding its apron of loose soil.
export const boulders = [
  [40, 188, 5.6, 4.6], [53, 189.5, 5.8, 4.7], [55, 180, 5.1, 4.4],
  [118, 144, 5.8, 4.7], [118.5, 154, 5.5, 4.2],
  [24, 151, 5.1, 4], [31, 138, 6, 5],
  [41, 106.5, 6.7, 5.1], [112, 106, 7.1, 5.3],
  [217, 150, 5.6, 4.3],
  // Smaller outcrops where the slope transitions extend past the main rock.
  [37, 144, 2.5, 1.9], [51, 110.5, 2.9, 2.2],
  [101.5, 108, 2.4, 1.9], [123.5, 110, 3.3, 2.3],
] as const

export const divots = [
  [152, 118, 7, 3.6], [216, 108, 7.2, 3.8],
] as const

// Y range, X at each end of the crest, signed X distance down to the foot.
// The diagonal crests follow the stepped edges of the eight-unit slope cells.
export const leftRise = [171, 206, 85, 68, -21] as const
export const banks = [
  [211, 242, 73, 96, -38],
  leftRise,
  [133, 159, 76, 69, 24],
  [133, 159, 212, 205, -25],
  [171, 206, 196, 184, 25],
  [211, 242, 167, 137, 40],
] as const

// The upper lane runs west. The low point sweeps diagonally across the road
// between the short level shelf and the rocks at the hairpin.
export const leftDip = { fromY: 133, toY: 159, fromX: 54, toX: 43 }
export const washboard = { x: 168, y: 186, shear: -.5, offsets: [-8, 0, 8] } as const

type Point = [number, number]
type Paint = string | CanvasGradient

// Bake relief into the road before the final layer of grain. This keeps the
// wheels, moving shadows and dust on the same surface as the tire tracks.
export function paintTerrain(ctx: CanvasRenderingContext2D, random: () => number) {
  const jitter = (r: number) => (random() * 2 - 1) * r
  function polygon(color: Paint, points: Point[]) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill()
  }

  // Scatter clay clumps over the edges, so a little dirt covers the foot
  // of each rock and piles up on the lip of each divot.
  function gravel(x: number, y: number, rx: number, ry: number) {
    const drift = random() * Math.PI * 2
    for (let i = 0; i < Math.min(68, rx * 14); i++) {
      const a = i % 3 ? random() * Math.PI * 2 : drift + jitter(.72)
      const distance = .79 + random() ** 2 * .94
      const u = x + rx * Math.cos(a) * distance
      const v = y + ry * Math.sin(a) * distance
      const r = .2 + random() ** 3 * Math.min(1.04, rx * .23)
      polygon('#511d1296', [[u - r, v], [u + r, v - r * .24],
        [u + r * 1.35, v + r * .5], [u, v + r * .78]])
      polygon(i % 3 ? '#ce713edd' : '#f4a560cc', [
        [u - r, v], [u - r * .4, v - r * .6], [u + r, v - r * .24], [u, v + r * .26],
      ])
    }
  }

  function stone(x: number, y: number, rx: number, ry: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(rx, ry)
    ctx.transform(1, jitter(.18), jitter(.21), 1, 0, 0)
    const shadow = ctx.createRadialGradient(.12, .15, .52, .12, .15, 1.43)
    shadow.addColorStop(0, '#310f0ec4')
    shadow.addColorStop(.45, '#4618117a')
    shadow.addColorStop(1, '#70280900')
    ctx.fillStyle = shadow
    ctx.fillRect(-1.5, -1.5, 3.4, 3.4)

    // Two irregular rings form the buried edge and the sunlit, chipped cap.
    const base: Point[] = [], cap: Point[] = []
    const facets = ['#70331e', '#562218', '#492019', '#632819', '#a6572f',
      '#df8b46', '#f1a95c', '#cf783b', '#8d4427']
    const sides = facets.length
    for (let i = 0; i < sides; i++) {
      const angle = i * 2 * Math.PI / sides + jitter(.22)
      const u = Math.cos(angle), v = Math.sin(angle)
      const radius = 1 + jitter(.18)
      base.push([u * radius, v * radius * .84])
      cap.push([u * radius * (.63 + jitter(.13)) - .11, v * radius * (.51 + jitter(.1)) - .16])
    }
    polygon('#3c1714', base)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      polygon(facets[i], [base[i], base[j], cap[j], cap[i]])
      if (i % 2) polygon('#40161942', [base[i], cap[j], cap[i]])
    }
    // A stronger glint keeps the small outcrops legible through the tire marks.
    const top = ctx.createLinearGradient(-.45, -.72, .1, .28)
    top.addColorStop(0, rx < 4 ? '#ffbd73' : '#efaa64')
    top.addColorStop(1, '#af562d')
    polygon(top, cap)
    polygon('#ffc6758a', [cap[4], cap[5], cap[6], [-.35, -.44]])
    polygon('#74381f64', [cap[0], cap[1], cap[2], [-.16, -.08]])
    ctx.restore()
  }

  function hollow(x: number, y: number, rx: number, ry: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(rx, ry)
    ctx.transform(1, jitter(.18), jitter(.2), 1, 0, 0)
    // The near wall inside the rut catches light.
    const edge: Point[] = []
    for (let i = 0; i < 18; i++) {
      const angle = i * Math.PI / 9 + jitter(.1), r = .93 + jitter(.16)
      edge.push([Math.cos(angle) * r, Math.sin(angle) * r])
    }
    const bowl = ctx.createLinearGradient(-.18, -.86, .18, .9)
    bowl.addColorStop(0, '#361311')
    bowl.addColorStop(.38, '#612213f2')
    bowl.addColorStop(.8, '#be5524be')
    bowl.addColorStop(1, '#e88a45b0')
    polygon(bowl, edge)
    // Interrupted slivers of sunlit clay along the near rim and broken
    // pockets of shadow under the far rim.
    edge.forEach(([u, v], i) => {
      if (random() < .28) return
      const [a, b] = edge[(i + 1) % edge.length]
      const scale = v > 0 ? 1.24 : .65
      polygon(v > 0 ? '#ffb96596' : '#2a0e0ca8',
        [[u, v], [a, b], [(u + a) * .5 * scale, (v + b) * .5 * scale]])
    })
    ctx.restore()
    gravel(x, y, rx, ry)
  }

  function profileGradient(profile: [number, string][]) {
    const left = profile[0][0], right = profile[profile.length - 1][0]
    const gradient = ctx.createLinearGradient(left, 0, right, 0)
    for (const [x, color] of profile) gradient.addColorStop((x - left) / (right - left), color)
    return { left, right, gradient }
  }

  function dip() {
    const { fromY, toY, fromX, toX } = leftDip
    const length = toY - fromY
    ctx.save()
    ctx.transform(1, 0, (toX - fromX) / length, 1, fromX, fromY)
    // Light the west-facing descent and shade the opposing bank. The
    // narrow shadow at their meeting point carries all the way to the walls.
    const { left, right, gradient } = profileGradient([
      [-14, '#ffae5000'], [-10, '#ffbc5c86'], [-9.5, '#63221189'], [-4, '#69221862'],
      [-1, '#421309b0'], [0, '#310f0de3'], [1, '#6725149a'], [4, '#e57d335e'],
      [8.5, '#ffb65c96'], [9, '#61210e89'], [12, '#86301600'],
    ])
    ctx.fillStyle = gradient
    ctx.fillRect(left, 0, right - left, length)
    // Short wheel scuffs on both faces, following the change of grade.
    const phase = random() * Math.PI * 2
    for (let i = 0; i < length * 2; i++) {
      const side = i % 2 ? 1 : -1
      const x = side * random() * 4, y = random() * length
      const end = x + side * (3 + 5 * random())
      const drift = Math.sin(phase + y * .3) * .5 + jitter(.7)
      polygon(i % 3 ? '#541e1152' : '#ffb25968', [
        [x, y], [end, y + drift], [(x + end) / 2, y + drift / 2 + random() * .7],
      ])
    }
    ctx.restore()
  }

  // Sweep a broken highlight and shadow across a crest. Local X follows
  // travel down the bank, while Y runs along the lip from wall to wall.
  function ridge(length: number, profile: [number, string][]) {
    const { left, right, gradient } = profileGradient(profile)
    // Join short sections with a little lateral drift. Vary the wear along
    // the crest while keeping its center on the same slope cells.
    const phase = random() * Math.PI * 2
    let offset = 0
    for (let y = 0; y < length; y++) {
      const next = .48 * Math.sin(phase + y * .38) + jitter(.18)
      ctx.save()
      ctx.transform(1, 0, next - offset, 1, offset, y)
      ctx.globalAlpha = .84 + .15 * Math.sin(phase + y * .83)
      ctx.fillStyle = gradient
      ctx.fillRect(left, 0, right - left, 1)
      ctx.restore()
      offset = next
    }
    for (let i = 0; i < length * 6; i++) {
      const x = jitter(1.2), y = random() * length
      ctx.fillStyle = i % 2 ? '#ffe39240' : '#47160b70'
      ctx.fillRect(x, y, .18 + random() * .78, .1 + random() * .34)
    }
  }

  for (const [y, end, startX, endX, run] of banks) {
    ctx.save()
    const width = Math.abs(run), length = end - y
    ctx.transform(Math.sign(run), 0, (endX - startX) / length, 1, startX, y)
    ridge(length, [
      [-5, '#f1974100'], [-1.5, '#ffb65152'], [0, '#ffd07694'], [.85, '#7f331fa0'],
      [2, '#4a190e7a'], [width * .55, '#71301440'], [width - 2, '#5c23145e'], [width + 3, '#67261200'],
    ])
    // Cut tire furrows lengthwise into the slope, wearing away parts of the lip.
    for (let i = 0; i < length * 3; i++) {
      const acrossLip = i % 4 === 0
      const x = acrossLip ? -4 + jitter(2) : random() * width, v = random() * length
      const d = acrossLip ? 9 + jitter(4) - x : random() * (width - x), drift = jitter(1.3)
      polygon(i % 3 ? '#60261542' : '#ffb34e52', [
        [x, v], [x + d, v + drift], [x + d * .35, v + drift * .35 + random() * .9],
      ])
    }
    ctx.restore()
  }

  // Three corrugations over the alternating 1/3 cells on the right-hand lane.
  for (const offset of washboard.offsets) {
    ctx.save()
    const { x, y, shear } = washboard
    ctx.transform(1, 0, shear, 1, x + offset - 15 * shear, y - 15)
    ridge(35, [
      [-4, '#d3622200'], [-1.6, '#f7a45572'], [-.3, '#ffc16cb0'], [.4, '#bd5a2a86'],
      [1.2, '#501910ca'], [2, '#45170dc3'], [4, '#64230b00'],
    ])
    ctx.restore()
  }

  // Three shallow scars in the reference sit on level, type-8 ground.
  ctx.save()
  ctx.globalAlpha = .28
  for (const x of [23, 208]) hollow(x, 234, 6.6, 3.4)
  hollow(233, 181, 6.5, 3.4)
  ctx.restore()
  dip()
  ctx.save()
  for (const [x, y, rx, ry] of divots) hollow(x, y, rx, ry)
  for (const [x, y, rx, ry] of boulders) {
    stone(x, y, rx, ry)
    gravel(x, y, rx, ry)
  }
  ctx.restore()
}
