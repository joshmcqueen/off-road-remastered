// Seven-segment-style square serifs and stepped corners mirror the original
// copyright card. Keep the lettering as paths so spacing survives font swaps.
const glyphs: Record<string, string> = {
  A: '3c6666_7e666666', B: '7c6666_7c66667c', C: '3e6060_6060603e',
  D: '7c6666_6666667c', E: '7e6060_7c60607e', F: '7e6060_7c606060',
  G: '3e6060_6e66663e', H: '666666_7e666666', I: '3c1818_1818183c',
  J: '1e0606_0666663c', K: '666c78_70786c66', L: '606060_6060607e',
  M: '63777f_6b636363', N: '667676_7e6e6e66', O: '3c6666_6666663c',
  P: '7c6666_7c606060', Q: '3c6666_666a663a', R: '7c6666_7c786c66',
  S: '3e6060_3c06067c', T: '7e1818_18181818', U: '666666_6666663c',
  V: '666666_66663c18', W: '636363_6b7f7763', X: '66663c_183c6666',
  Y: '666666_3c181818', Z: '7e060c_1830607e',
  '1': '183818_1818187e', '9': '3c6666_3e06063c', '8': '3c6666_3c66663c',
  '(': '0c1830_3030180c', ')': '30180c_0c0c1830', '/': '02060c_18306040',
  '.': '000000_00001818', '-': '000000_7e000000',
}

function outline(line: string) {
  let path = ''
  for (let i = 0; i < line.length; i++) {
    const rows = glyphs[line[i]]?.replace('_', '').match(/../g)
    rows?.forEach((hex, y) => {
      const bits = parseInt(hex, 16).toString(2).padStart(8, '0')
      for (const run of bits.matchAll(/1+/g)) {
        path += `M${i * 8 + run.index!} ${y}h${run[0].length}v1H${i * 8 + run.index!}Z`
      }
    })
  }
  return path
}

export function creditsArt() {
  const purple = '#ca78ff', gold = '#fff482'
  const lines: [string, number, string][] = [
    ['(C) 1989 ALL RIGHTS RESERVED', 240, purple],
    ['THE LELAND CORP.', 300, purple],
    ['LICENSED TO TRADEWEST', 390, '#9affe0'],
    ['PRODUCED AND TRANSLATED BY', 480, gold],
    ['RARE LTD./RARE COIN-IT INC.', 540, gold],
    ['LICENSED BY', 630, purple],
    ['NINTENDO OF AMERICA INC.', 690, purple],
  ]
  const label = lines.map(([line]) => line).join(' ')
  return `<svg class="credits" viewBox="0 0 1200 900" role="img" aria-label="${label}">
    ${lines.map(([line, y, color]) => `<path fill="${color}" transform="translate(${600 - 18 * line.length} ${y}) scale(4.5 4)" d="${outline(line)}"/>`).join('')}
  </svg>`
}
