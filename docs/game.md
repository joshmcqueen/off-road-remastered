# Fandango developer guide

The first playable version is Git commit `fc0cde8`. Its [gameplay screenshot](fandango.png) and the replay results below give you a comparison point when changing the game. See the [README](../README.md) for local setup.

## Where to make a change

| Goal | Start here | Also check |
| --- | --- | --- |
| Change a key or update the HUD | [index.html](../src/index.html), [style.css](../src/style.css), [main.ts](../src/main.ts) | [controls.ts](../src/controls.ts) and the browser test's DOM selectors |
| Tune steering, speed, jumps or impacts | [physics.ts](../src/physics.ts) and [types.ts](../src/types.ts) | [Physics tests](../tests/physics.test.ts) and the three-circuit replay |
| Move a wall or investigate a ramp | [track.ts](../src/track.ts) and [course.ts](../src/course.ts) | [Track tests](../tests/track.test.ts), the debug overlay (F) and [terrain paint](../src/terrainPaint.ts) |
| Change the truck, dust, jets or shadow | [truck.ts](../src/truck.ts) | The nose points along local −X. The wheels, body and contact shadow update separately. |
| Change framing, lighting or scenery | [renderer.ts](../src/renderer.ts), [stadium.ts](../src/stadium.ts), [infield.ts](../src/infield.ts) | [dirt.ts](../src/dirt.ts) paints tire wear, staging marks and the stripe. Those markings have no collision behavior. |

## From key press to frame

1. `main.ts` builds its accepted key list from `kbd[data-code]`. Removing a keycap can disable its control. For a new driving input, check both `Controls.change()` and `Controls.read()`. Space taps queue across paints and `State.nitroHeld` enforces one use per press. Blur, visibility changes, pause and reset clear inputs.
2. `FixedClock.advance()` accepts **milliseconds**, caps stalls at 250 ms and runs zero or more 60 Hz ticks per paint. Each tick reads input once. `createState()` starts the truck at `(140, 220, 42)` facing left with 25 nitros.
3. `step(state, input, world)` mutates state in order. It samples ground and updates flight, steers, updates speed and boost, moves, resolves contact, restores the previous facing at four or more units above ground, then increments the tick. The stored ground can therefore describe the position just before the move.
4. Rendering receives **seconds**, capped at 0.1. While paused, redraws use zero. At rest, the simulation keeps ticking but the scene stops repainting after effects settle for 0.75 seconds. Continuous scenery animation needs a change to the redraw condition in `main.ts`.

## Handling worth preserving

- Headings wrap at 192. Left increases and right decreases the nose heading by alternating one and two units. `facing` controls the nose and `travel` drives displacement. Their separation uses byte arithmetic before wrapping. The 24 direction sectors are uneven and the first two point west. Use `direction()` for display.
- The upper four bits of speed select a row of packed motion values. Each byte stores the whole part in the low three bits and the fraction in the high five. Positions use 8.8 fixed point. On **flat ground** with throttle held from rest the truck stays still through tick 15, moves 0.25 units on tick 16 and reaches stock speed 55 on tick 55. Distance at tick 60 is 22.65625. Release then and it stops at tick 88 after 31.25 units total.
- Nitro sets a target. Acceleration can overshoot it and subsequent presses can stack. A press during impact stun can clear recovery instead. This version deliberately avoids a cartridge counter underflow that could lock steering for about four seconds.
- Grounded slope transitions update on even ticks. Launch depends on the prior slope, terrain, approach and a speed threshold of 48. Some rejected launches return `hold` and preserve the previous Z, which can alter the next jump. The 3→7 crest test captures this case.

## One course, two height calculations

Game X increases right, Y down and Z up. The map group receives Three.js coordinates `(x, z, y)`, scaled by `(1, √2, √2)`. The 45° orthographic camera projects vertical position as `y − z` before framing. Keep collision calculations in game XY.

- **Simulation.** `world.sample()` uses a 32 × 19 height grid at eight-unit spacing, starting at Y 98. The last row supports interpolation. Terrain uses 18 rows with the high nibble for even columns. The interpolation phase uses absolute Y and preserves the original carry bits.
- **Rendering.** `sampleHeight()` interpolates the grid continuously. `course.elevation()` clamps seams where adjacent rows belong to different decks. The mesh, truck and shadow use this surface. In flight, the truck uses absolute Z while its shadow follows the road.
- **Walls.** Thirty finite collision bands wrap modulo 256. Flood fill from spawn retains 16,560 reachable integer cells. `limits` and `walls` describe the center boundary shown by pressing F. `loops` moves the visible walls six units outward to allow for truck width. `world.collide()` returns a corrected position and inward normal. Sliding and the corner fallback approximate the original push-out.

For another course, inspect the extraction checks, band ordering in `outer` and `inner`, route points, seam clamps, painted line, props, camera framing and test gates. These are specific to Fandango. Selecting a new cartridge index alone leaves the first track's layout in place.

## Matching the dirt to the jumps

[terrainPaint.ts](../src/terrainPaint.ts) paints the rocks, divots, bank crests and washboard into the dirt texture once at startup. Their shapes and grouping follow the stage screenshot. Their positions use course XY so the road mesh carries the paint up and down each bank. These marks add no collision geometry or jump impulses.

[dirt.ts](../src/dirt.ts) draws the broad clay wear first, then the terrain and loose gravel, then the tire tread and surface grain. It passes a seeded random function to the painter so the chipped edges and worn crests stay consistent between runs. To adjust the contrast of a feature, keep its center fixed and tune the paint under the tire marks.

The left lanes have distinct profiles. After the three rocks, the eastbound ramp uses the same soft shading as the banks beside the checkered stripe. The painted diagonal follows the shoulder where the climb levels out. On the westbound return at Y 146, the surface climbs to Z 58, stays level from X 72 to 56, drops to Z 55 at X 48 and climbs again toward the hairpin. The shading follows the dip across the full width of the road.

Use the terrain code as well as the height when positioning a feature. For example, the back straight stays level at Y 116, but the terrain changes from 8 to 1 at X 144 and to 3 at X 152. The scoop here marks a possible hop. The right-hand washboard follows alternating 1 and 3 cells that shift eight units left at Y 186. Three faint scuffs along the lower and right edges fall on flat type-8 ground in the reference layout.

The [paint tests](../tests/terrainPaint.test.ts) check placement against the extracted track. To compare a jump with the artwork, take XY **before** the tick that switches `airborne` on. Speed, approach and the previous slope determine whether a given crossing launches the truck.

## Local cartridge reference

[extract.mjs](../scripts/extract.mjs) checks the USA mapper 7 image and calls [track.mjs](../scripts/track.mjs) and [physics.mjs](../scripts/physics.mjs). [data.ts](../src/data.ts) imports only the resulting `src/generated/tables.json`. Development, build and test scripts regenerate it. After editing an extractor with Vite already running, run `npm run extract` again.

Addresses below use zero-based 32 KiB banks. The file offset is `16 + bank * 32768 + address - 0x8000`.

| Bank | CPU addresses | Meaning |
| --- | --- | --- |
| 3 | `$FB69`, `$FA76`, `$FA86`, `$FD19` | Stage 1 selects course 5, spawn X/Y and 12 directional zones |
| 2 | `$8A40`, `$9878`, `$A641`, `$A039`, `$8B47` | Ground routine, heights, terrain, interpolation and slope transitions |
| 3 | `$8550`, `$8621`, `$86E1`, `$8783`, `$B541` | Nonempty collision tables for Y, X + floor(Y/2), X − Y, X + Y and X |
| 3 | `$D573`, `$D7C0`, `$D8C6`, `$D9B1`, `$EF20` | Flight, steering, delayed travel, nitro and speed routines |
| 3 | `$DFF1`, `$E000`, `$E031`, `$E0B5`, `$DE46` | Traction, stock stats, angle table, first moving row and ricochet tables |

The fixed tick rate and counter phases are reconstruction choices. Individual routines and tables were checked against the cartridge. Full-frame equivalence remains unverified.

## Diagnosing a changed drive

Run `npm test` first. For a focused rerun after extraction, use `node --test tests/circuits.test.ts`. The [recording](../tests/drive.json) holds each `[ticks, keys]` pair for that many simulation steps. For example, `[18, "WA"]` holds throttle and left for 18 ticks. An empty string releases everything. A literal space represents nitro.

The [circuit test](../tests/circuits.test.ts) checks 13 directional crossings in order per lap, continuous drivability, zero contacts and at least three launches. The opening pass over the stripe does not count. These test gates are separate from the 12 cartridge route zones. The recording runs only in tests.

| Observation at `fc0cde8` | Value |
| --- | --- |
| Input segments and duration | 119 segments, 3,510 ticks |
| Finish ticks | 1,204 / 2,347 / 3,490 |
| Launches, wall contacts, remaining nitros | 74 / 0 / 25 |
| Final position and headings | X 99.125, Y 223.375, Z 42, facing and travel both 2 |

If the replay diverges, compare position, facing, travel, speed, slope, airborne state and hits at the first differing tick. Reproduce that transition in a small test. The original recording was generated offline by trying six-tick key combinations against the simulation. If an intentional handling change needs a new recording, preserve ordinary controls, continuous movement and all 39 crossings.

[Browser QA](../scripts/browser.mjs) uses installed Chrome against the Vite dev server. It checks direct and Vite filesystem ROM requests for HTTP 404, expects same-origin assets, and reads `.meter i`, `output` and the debug panel’s `pre` text. It controls animation frame timing during replay and checks the displayed positions against the same TypeScript simulation. This detects integration errors. The independent physics expectations live in the Node tests. Review the screenshots in `artifacts/` manually for clipping or visual changes.
