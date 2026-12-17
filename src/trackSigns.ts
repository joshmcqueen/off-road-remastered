// Coordinates are on the 256 × 192 playfield, before projecting the texture.
// Pig Bog numbers the islands in driving order.
const islands = [[56,143], [207,39], [191.5,143], [86.5,39]]

// The native letters, arrows and rails share ink. Restore the material
// behind each decal before beveling the walls and casting contact shadows.
export function paintSignBases(ctx: CanvasRenderingContext2D, id: string) {
  const board = '#7b8484', dirt = '#7b3918'
  function fill(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  switch (id) {
    case 'snes-blaster':
      fill(40, 1, 63, 7, board)
      fill(160, 1, 71, 7, board)
      break
    case 'snes-sidewinder':
      fill(32, 1, 143, 7, board)
      break
    case 'snes-cliffhanger':
      fill(70, 0, 122, 13, board)
      break
    case 'snes-big-dukes':
      fill(40, 0, 207, 10, board)
      fill(52, 87, 25, 11, board)
      // Close the dithered shadow on the sloping foot of the Leland sign.
      for (let y = 99; y < 104; y++) fill(52, y, 22 - (y - 99) * 3, 1, board)
      break
    case 'big-dukes':
      for (let y = 72; y < 88; y++) fill(48, y, 24 - Math.max(0, y - 80) * 3, 1, '#5f0000')
      break
    case 'snes-huevos-grande':
      fill(32, 0, 207, 8, board)
      // The lower blue checkers use two water colors beside the red rail.
      fill(120, 8, 24, 1, board)
      fill(120, 9, 22, 1, board)
      fill(169, 8, 15, 1, board)
      fill(170, 9, 14, 1, board)
      break
    case 'snes-cuttoff-pass':
      fill(7, 144, 25, 24, dirt)
      break
    case 'snes-pig-bog':
      // Shear the erase area with the numerals to miss the diagonal rails.
      for (const [x, y] of islands) for (let dy = -7; dy < 7; dy++) {
        const center = x - .5 * dy, left = Math.ceil(center - 5.5)
        fill(left, y + dy, Math.floor(center + 5.5) - left + 1, 1, dirt)
      }
  }
}

const navy = '#192338', blue = '#184595', red = '#a72020', cream = '#fff3d9'

export function paintSigns(ctx: CanvasRenderingContext2D, id: string) {
  // Measure at a large size so hinting at six native pixels doesn't
  // change letter spacing. Fit the cap height to the face of the board.
  function text(label: string, x: number, y: number, w: number, h: number, ink: string, slant = 0) {
    ctx.save()
    ctx.font = '100px "Russo One", sans-serif'
    const metrics = ctx.measureText(label)
    ctx.translate(x, y)
    ctx.transform(1, 0, -slant, 1, 0, 0)
    ctx.scale(w / metrics.width, h / metrics.actualBoundingBoxAscent)
    ctx.fillStyle = ink
    ctx.fillText(label, -metrics.width / 2, metrics.actualBoundingBoxAscent / 2)
    ctx.restore()
  }

  // Pressed enamel with a narrow top reflection and recessed fasteners.
  function panel(x: number, y: number, w: number, h: number) {
    const face = ctx.createLinearGradient(0, y, 0, y + h)
    face.addColorStop(0, '#fff9e7')
    face.addColorStop(.46, '#f3e7d1')
    face.addColorStop(1, '#d5c3ac')
    ctx.fillStyle = '#55392a94'
    ctx.fillRect(x - .25, y, w + .5, h + .48)
    ctx.fillStyle = face
    ctx.fillRect(x, y, w, h)
    for (const u of [x + 1.4, x + w - 1.4]) for (const v of [y + 1.3, y + h - 1.3]) {
      ctx.fillStyle = '#82776e'
      ctx.beginPath()
      ctx.arc(u, v, .42, 0, 2 * Math.PI)
      ctx.fill()
      ctx.fillStyle = '#fffae9'
      ctx.fillRect(u - .25, v - .36, .45, .26)
    }
  }

  function toyota(x: number) {
    ctx.strokeStyle = navy
    for (const [y, rx, ry] of [[5.6, 6, 3.8], [5.6, 1.55, 3.7], [4, 4.8, 1.87]]) {
      ctx.lineWidth = .83
      ctx.beginPath()
      ctx.ellipse(x - 25, y, rx, ry, 0, 0, 2 * Math.PI)
      ctx.stroke()
    }
    text('TOYOTA', x + 8, 5.6, 46, 6.6, navy)
  }

  function tradewest(x: number, span: number) {
    text('TRADEWEST', x, 5.6, span - 8, 6.7, blue, .35)
    ctx.fillStyle = blue
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.fillRect(x + side * (span / 2 - 2) - 1.25 - i * .74, 3.1 + i * 2, 4, .86)
    }
  }

  function championship(x: number, h: number) {
    panel(x, 0, 224, h)
    text('MICKEY THOMPSON', x + 47, h / 2, 79, h * .58, red, .17)
    ctx.save()
    ctx.translate(x + 126, 0)
    ctx.transform(1, 0, -.32, 1, 0, 0)
    ctx.fillStyle = blue
    ctx.fillRect(-34, 0, 70, h)
    ctx.restore()
    text('CHAMPIONSHIP', x + 126, h / 2, 61, h * .57, cream, .17)
    text('GRAN PRIX', x + 189, h / 2, 45, h * .58, navy, .17)
    ctx.fillStyle = navy
    for (let i = 0; i < 4; i++) for (let j = i % 2; j < 4; j += 2) {
      ctx.fillRect(x + 214 + i * 1.56, h * (.15 + j * .175), 1.56, h * .175)
    }
  }

  switch (id) {
    case 'snes-blaster':
      panel(31, 0, 78, 11.2)
      toyota(70)
      panel(137, 0, 119, 11.2)
      tradewest(196, 83)
      break
    case 'snes-sidewinder':
      panel(29, 0, 78, 11.2)
      tradewest(68, 68)
      panel(108, 0, 71, 11.2)
      toyota(143)
      break
    case 'snes-cliffhanger':
      for (const x of [71, 167]) {
        ctx.fillStyle = navy
        ctx.fillRect(x, 0, 24, 12.4)
        ctx.fillStyle = '#647185'
        for (let j = 0; j < 6; j++) ctx.fillRect(x + .8, j * 2, 22.4, .75)
      }
      panel(95, 0, 72, 11.2)
      toyota(131)
      break
    case 'snes-huevos-grande':
      championship(24, 7.7)
      break
    case 'snes-big-dukes':
      championship(31, 11.2)
      panel(52, 84, 27.5, 10)
      text('LELAND', 65.75, 89, 22, 5.3, navy)
      break
    case 'big-dukes':
      ctx.fillStyle = navy
      ctx.fillRect(48, 72, 24, 9.6)
      ctx.fillStyle = '#b92221'
      ctx.fillRect(48.5, 72.5, 23, 8.6)
      text('LELAND', 60, 76.8, 20, 5.1, cream)
      break
    case 'snes-pig-bog':
      islands.forEach(([x, y], i) => {
        for (const [dx, dy, ink] of [[.45, .65, '#622316'], [0, 0, cream]] as const) {
          text(String(i + 1), x + dx, y + dy, i ? 10 : 6, 12, ink, .32)
          if (i === 0) {
            ctx.fillStyle = ink
            ctx.fillRect(x + dx - 5.5, y + dy + 3.8, 9, 2.2)
          }
        }
      })
      break
    case 'snes-cuttoff-pass':
      // Two exits share a stem on the bank beside the first fork.
      ctx.fillStyle = cream
      ctx.fill(new Path2D('M14 167L12 157V150H8L13.5 144L19 150H15V158L23 150L20 148L31 147L26 154L25 152L17 162V167Z'))
  }
}
