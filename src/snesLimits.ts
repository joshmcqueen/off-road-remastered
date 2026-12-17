import type { Point } from './boundaries.ts'

// Correct the physical rails before offsetting them for the truck. Coordinates
// are course XY, not image rows. In particular, dips in the projected line at
// water and crests over jumps are not bends to put in a straight wall.
//
// Refer to the simplified triangle contours in snesWalls.ts. Replace spans
// from the end back so indices always refer to the unmodified contour.
function replace(path: Point[], first: number, count: number, ...points: [number, number][]) {
  path.splice(first, count, ...points.map(([x, y]) => ({ x, y })))
}

export function alignSnesLimits(id: string, rails: Point[][]) {
  const [outer, inner, third] = rails
  if (id === 'snes-fandango') {
    // The two pennants on the left mark short upright ends. Leave the
    // retaining wall between them on its original elevation break.
    replace(inner, 20, 3, [35, 179.875], [28, 183], [28, 190])
    replace(inner, 13, 3, [41, 91], [40, 94], [40, 99], [44, 102.25])
    replace(inner, 0, 1, [32, 192.8125])
    replace(outer, 11, 2, [24, 68], [32, 63.4375])
  }
  if (id === 'snes-sidewinder') {
    // Back straight, right end of the upper switchback and the flag on
    // the following return. Bring both sides of the divider to the paint.
    replace(outer, 12, 3, [120, 128.6875], [117, 131], [117, 135], [120, 137.0625])
    replace(outer, 6, 2, [40, 67], [156, 67], [175, 69], [253, 69])
    replace(inner, 7, 6, [79, 107], [86, 105], [190, 105], [196, 103], [196, 99], [191, 97], [78, 97])
  }
  if (id === 'snes-wipeout') {
    // Follow the upright section above the flag at the far side of the X.
    // The tall middle panel on the back straight sits below a lower deck.
    replace(outer, 14, 2, [182, 120], [180, 125], [180, 137])
    replace(outer, 3, 3, [94, 125], [96, 122], [96, 119], [93, 117.25])
    replace(third, 7, 1, [184, 65], [162, 60], [128, 60], [94, 65], [80, 66.25])
  }
  if (id === 'snes-big-dukes') {
    // The bank rises between two divider ends. Leave room to turn right
    // up to the bank without reaching the high padding inside the islands.
    replace(outer, 1, 2, [72, 172], [72, 168], [65, 165], [41, 161.25])
    replace(inner, 5, 3, [157, 170], [129, 173], [120, 175], [112, 189], [112, 192])
    replace(third, 6, 3, [199, 87], [196, 85.5], [73, 85.5], [66, 90])
  }
  if (id === 'snes-blaster') {
    // The open dirt below the starter is part of the course. Remove the
    // teeth along its left edge and follow the rail ends at the banners.
    replace(outer, 40, 1, [0, 216.625])
    replace(outer, 31, 4, [162, 124.5], [157, 126], [155, 134], [157, 137.0625])
    replace(outer, 20, 6, [119, 91], [124, 84], [110, 82], [108, 78], [119, 55], [125, 53.3125])
    replace(outer, 0, 10, [0, 186], [7, 173], [15, 170], [79, 170], [82, 168])
    replace(inner, 5, 3, [138, 166.375], [136, 169], [128, 184])
    replace(third, 1, 3, [91, 136], [97, 133], [102, 128])
    replace(rails[3], 2, 3, [206, 83], [206, 80], [204, 78.4375])
  }
  if (id === 'snes-cliffhanger') {
    // Center each drum on its base. The upper drum must also cover
    // the steep height samples just to its right.
    replace(inner, 0, 4, [46, 172], [55, 172], [59, 168], [57, 163], [48, 163], [44, 167])
    replace(third, 0, 4, [167, 172], [176, 172], [179, 168], [177, 163], [168, 163], [165, 167])
    replace(rails[3], 0, 4, [187, 105], [198, 108], [202, 104], [202, 100], [197, 99], [187, 99], [185, 102])
    // Tuck the short divider under the two pennants.
    replace(rails[4], 0, 8, [46, 100], [62, 100], [70, 97], [71, 93], [68, 89], [49, 89], [42, 93], [42, 98])
  }
  if (id === 'snes-huevos-grande') {
    // Keep the west turns clear of the sponsor apron and retaining wall.
    replace(outer, 25, 1, [35, 219.5])
    // The left hairpin tip stops at the white panel before the pond.
    replace(outer, 17, 4, [105, 127], [100, 130], [98, 136], [102, 139])
    replace(outer, 2, 2, [37, 73], [43, 69], [58, 62], [79, 58])
    replace(outer, 0, 1, [0, 189])
    replace(inner, 23, 1, [33, 160], [34, 165])
  }
  if (id === 'snes-hurricane-gulch') {
    // Open the bank approaching the upper-left pickup and trim the high
    // point of the small island underneath it.
    replace(outer, 13, 3, [0, 121], [26, 71], [35, 65], [45, 65], [60, 68])
    replace(third, 2, 1, [57.5, 89], [52, 90])
    // Let the trucks follow the panel ends on either side of the stream.
    replace(outer, 5, 2, [166, 141], [165, 137], [160, 136.5])
    replace(inner, 24, 2, [115, 174], [110, 179], [112, 183])
    // Remove the zigzag at the tall, straight right-hand wall.
    replace(inner, 3, 3, [228, 131], [228, 113])
  }
  if (id === 'snes-cuttoff-pass') {
    // Vertical panels on both sides of the fork have no sawteeth.
    replace(third, 12, 5, [28, 131], [28, 157], [30, 162])
    replace(rails[3], 2, 5, [199, 132], [199, 104], [197, 99])
    // The left end of the lower divider lines up with the pennant.
    replace(inner, 20, 1, [32, 193], [32, 200])
  }
  if (id === 'snes-boulder-hill') {
    // Follow the upper pennant cap, keeping the rock islands separate.
    replace(inner, 16, 4, [211, 92], [212, 88], [212, 81], [206, 81])
  }
  if (id === 'snes-redoubt-about') {
    // Both faces of the C and the short right return are straight panels.
    replace(outer, 12, 3, [249, 149], [249, 158])
    replace(outer, 7, 2, [244, 106], [182, 106])
    replace(inner, 19, 7, [62.5, 124], [62.5, 168])
    replace(inner, 5, 7, [79, 165], [79, 116])
    replace(inner, 1, 3, [183, 185], [185, 183], [185, 178], [183, 176.5])
  }
  if (id === 'snes-shortcut') {
    // Carry the side panels past the washboard without snagging on tile steps.
    replace(inner, 16, 1, [190, 130])
    replace(inner, 2, 8, [216, 153.5], [223, 141], [223, 102.5])
    replace(third, 7, 6, [41, 130], [41, 151])
    replace(third, 2, 5, [97, 144], [147.5, 122], [147.5, 114], [76, 117], [63, 98], [51, 98])
    replace(third, 0, 2, [39, 167], [42, 172])
  }
  if (id === 'snes-leapin-lizards') {
    // Follow the straight divider above the east pickup. Keep the
    // truck clear of the unused height samples behind its face.
    replace(outer, 19, 8, [184, 109], [182, 113], [185, 117], [256, 117])
    // The diagonal below the pond is continuous between its two ends.
    replace(outer, 3, 9, [70, 131], [65, 124], [22, 102], [15, 100], [13, 98])
    // Trace the two shoulders on the triangular island above the grid.
    replace(inner, 5, 2, [64, 172], [62, 176], [62, 180])
    replace(inner, 1, 3, [128, 184], [135, 179], [134, 174], [105, 153])
    // Keep the central jump's steep padding behind the long top divider.
    replace(third, 7, 3, [95, 61], [95, 66], [100, 69], [136, 69])
    replace(third, 0, 2, [158, 89], [166, 82], [186, 74], [205, 69], [206, 63])
  }
  if (id === 'snes-volcano-valley') {
    // The right edge is continuous past the jump. Keep the lower pond inside its bank.
    replace(outer, 10, 4, [238, 178], [227, 178], [188, 197.5], [181, 210])
    replace(outer, 6, 3)
    // Follow the washboard in one sweep, then leave room for the pickup in the recess.
    replace(inner, 9, 11, [61, 72], [33, 128], [33, 135], [44, 140], [44, 160],
      [48, 160], [56, 153], [71, 153])
    replace(inner, 2, 6, [154, 165], [164, 155], [164, 148], [148, 133], [148, 115],
      [172, 67], [172, 61])
  }
  if (id === 'snes-rio-trio') {
    // Both west-facing flags sit on short vertical panels. The two sides
    // of the central chute also go straight down beside the hay bales.
    replace(inner, 16, 2, [52, 162], [48, 164], [47, 167], [47, 172])
    replace(inner, 7, 9, [84, 59], [80, 62], [80, 70], [84, 73], [159, 73],
      [164, 75], [166, 79], [165, 83], [148, 114], [148, 136], [161, 149], [161, 157], [152, 162])
    replace(inner, 2, 5, [185, 164], [185, 151], [167, 134], [167, 106], [193, 60], [188, 56])
    replace(inner, 0, 1, [50, 174])
  }
  if (id === 'snes-pig-bog') {
    // Each numbered island has two straight ends between its diagonals.
    for (const [i, x, y] of [[1, 40, 162], [2, 175, 162], [3, 65, 60], [4, 187, 60]]) {
      replace(rails[i], 0, 8, [x + 4, y + 26], [x + 16, y + 26], [x + 36, y + 16],
        [x + 36, y + 8], [x + 28, y], [x + 20, y], [x, y + 9], [x, y + 20])
    }
  }
}
