# Offroad Remastered developer guide

The first playable version is Git commit `fc0cde8`. Its [screenshot of Fandango](fandango.png) and the replay results below give you a comparison point when changing the game. See the [README](../README.md) for local setup.

## Where to make a change

| Goal | Start here | Also check |
| --- | --- | --- |
| Change a card or setup input | [setup.ts](../src/setup.ts), [opening.ts](../src/opening.ts) | The art modules and matching CSS for [credits](../src/credits.ts), [title](../src/title.ts), [players and Race 1](../src/cards.ts), [shop](../src/shop.ts), [country](../src/country.ts) and [qualifying](../src/qualify.ts) |
| Change a mode or course selection | [menus.ts](../src/menus.ts), [courses.ts](../src/courses.ts) | [Session](../src/session.ts) tracks the current course and stage. [Garage](../src/garage.ts) draws the animated header. [Renderer](../src/renderer.ts) supplies the miniature. |
| Change a driving key or update the HUD | [game.ts](../src/game.ts), [index.html](../src/index.html), [hud.ts](../src/hud.ts) | [controls.ts](../src/controls.ts), [style.css](../src/style.css), [hud.css](../src/hud.css) and the browser test's DOM selectors |
| Tune the race | [race.ts](../src/race.ts), [cpu.ts](../src/cpu.ts), [contacts.ts](../src/contacts.ts), [laps.ts](../src/laps.ts) | [Race tests](../tests/race.test.ts), [contacts](../tests/contacts.test.ts) and [CPU recovery](../tests/cpu.test.ts) |
| Change music or sound effects | [Score](../src/music.ts), [effects](../src/effects.ts), [triggers and mixer](../src/audio.ts) | Scene changes in [game.ts](../src/game.ts), [jukebox](../src/jukebox.ts), [music extraction](../scripts/music.mjs), [effect extraction](../scripts/effects.mjs) |
| Tune steering, speed, jumps or impacts | [physics.ts](../src/physics.ts) and [types.ts](../src/types.ts) | [Physics tests](../tests/physics.test.ts) and the three-circuit replay |
| Move a wall or investigate a ramp | [track.ts](../src/track.ts) and [course.ts](../src/course.ts) | [Track tests](../tests/track.test.ts), the debug overlay (F) and [terrain paint](../src/terrainPaint.ts) |
| Change the truck, suspension, jets or shadow | [truck.ts](../src/truck.ts), [suspension.ts](../src/suspension.ts) | The nose points along local −X. [dust.ts](../src/dust.ts) uses wheel positions and landing strength. |
| Change framing, lighting or scenery | [renderer.ts](../src/renderer.ts), [stadium.ts](../src/stadium.ts), [infield.ts](../src/infield.ts) | [bankPaint.ts](../src/bankPaint.ts) paints the cut banks. The course name stays in the HUD. [pennants.ts](../src/pennants.ts) animates the four blue course markers. [trackside.ts](../src/trackside.ts) animates the starter and bag. |

## From credits to the starting flag

The local recording supplied framing, palette and timing references. The illustrations in [src/art](../src/art/) are redrawn layers. SVG, HTML and CSS supply lettering, flags, the controls and animation. The 4:3 composition remains centered. Extra width reveals more of the title and the garage wings. The browser fetches the artwork and prepares the stadium while the opening plays. Neither the recording nor the reference screenshot is a runtime asset.

The credits last 3.6 seconds and the title lasts 4.7 seconds. Player selection, name entry and country selection wait for input. The shop accepts one to four letters A–Z and converts typed letters to uppercase. Finishing a name replaces the alphabet for 1.2 seconds while the mechanics keep working. Locking a country shows its flag for one second, then Game Mode waits for input. Original Game opens with 4.4 seconds of qualifying and a 4.7-second Race 1 card. Level Select goes directly from the track preview to the grid. Each fresh confirmation skips at most one timed card. Hidden tabs accrue no time.

The remaster's course catalog lists each playable course once, separately from the ordered Original Game sequence. Both contain Fandango today. The custom list is empty. The course supplies the HUD name, lap count and music cue. The preview uses a second camera and a temporary render target to cache the course, infield and pennants without the active trucks. Adding a playable course also requires its own geometry, simulation and preview, as described below.

Opening Level Select with L during play keeps the current race and seed alive. Setup remembers the interrupted screen and its elapsed time. The game suspends the simulation and audio, clears driving input and preserves the manual pause flag. Back bypasses grid creation and music changes. A confirmed track starts a new race with a fresh seed, even on the same track. The shop shares the picker’s menu music and retains its selected part and purchases on Back.

`GameAudio` creates its Web Audio mixer on a user gesture. The score plays the original mono renders through the master gain. The limiter handles the rendered effects and the synthesized motor, whose pitch responds to speed, throttle and flight. Hiding the game or pausing suspends the audio clock.

## NES sound effects

The local extractor renders 12 distinct WAVs in `src/generated/effects/` using the same JSNES harness and cache checks as the score. Bank 0 `$F54C` masks off the low bit of the command to index the pointer table at `$DD15`. The original command still matters for retriggering. Bank 0 `$F582` advances active effects independently of music tempo. Measure release using `$0153`, `$0157` and `$015F` for pulse 1, pulse 2 and noise. A menu beep releases in two updates even though its WAV has a longer decay.

| Command | Output | Cartridge evidence |
| --- | --- | --- |
| `$10`, `$12`, `$14` | Confirm, move, edit | Bank 3 `$F240`, `$F266` and `$B387`–`$B43A` use pulse 1 via `$A770`. Both inserting and deleting use `$14`. |
| `$16` | Start | `$E687` calls the noise wrapper `$A785` when the starter countdown expires. |
| `$09` | Nitro | `$D9D1` follows an inventory decrement, including boosts spent clearing stun. Fresh presses can retrigger the noise. |
| `$0B` | Skid | `$D7F9`–`$D814` calls pulse 2 via `$A777` on a grounded heading mismatch in the top three bits, with a one-in-four gate. |
| `$02`, `$03` | Landing, wall impact | `$D60C` and `$DDCA` share the noise sequence at `$DD4A` in bank 0. |
| `$04`, `$06` | Cash, nitro pickup | Bank 2 `$8374` and `$8361` call the pulse 1 wrapper `$83F9`. Both cues use pulse 1. |
| `$1E` | Final lap | Bank 1 `$E5BB` and `$E5EF` test for lap 4. Capture bank 3 `$A717` to start both pulse channels together for 56 updates. |

The remaining audible sequences `$18` and `$1C` have no identified caller. They are exported on pulse 1 for reference. `$0C` and `$0E` point into the title music and `$1A` stops immediately. The jukebox remains music-only.

The remaster plays the starter and both pickup types for the field. Other events follow the player. Country navigation reuses the cursor sound and substantial truck contacts reuse the wall sound. Sustained wall slides require a contact-free gap before another impact. The bell sounds only on the transition from lap 3 to 4. The score keeps playing underneath effects. The mixer limits interruptions to competing effect channels and protects both pulses during the bell.

## Music and the jukebox

The title and setup share cue `$11`. Qualifying starts `$10` once and the Race 1 card lets it finish. Fandango starts on the grid. Bank 3 `$8026` masks the course index with 7, selecting `$05` in both directions. The starting flag adds a separate effect while the music continues. Restarting the grid replays the intro. The finish uses `$13` and the podium uses the winner's anthem (`$08`–`$0F`). Country selection order differs from soundtrack order, so look up the cue by country name. CPU drivers have country byte 8 at `$8D31`, which selects `$10` through `$9393`. The points cards are silent and the shop resumes `$11`.

The local extractor boots the verified ROM in JSNES, then executes the bank 3 APU initializer at `$E247`, the cue starter at `$A769` and the original bank switch for each update. The stack starts at `$0128` to avoid the sound state. Bank 0 holds the tempo table at `$F2F7`, four stream pointers per cue at `$F87D`, setup at `$F30B` and the update routine at `$F353`. Slot `$12` has no notes. This is isolated music playback, so screen-transition stalls and effect calls do not interrupt the songs.

Each looped WAV contains the intro, two passes and a two-second listening fade. Measure sample offsets when the tempo accumulator carries. Fandango's intro is 256 score ticks and each pass is 768 ticks. At 48 kHz its game loop runs from sample 493,589 to 3,456,726, before the fade. The ten one-shots retain their natural endings. Each cache check hashes both PCM WAV and metadata against the approved listening copy. The Node renderer and cartridge remain outside the browser bundle.

The modal player suspends the game context and freezes setup, inputs, animations and race time separately from the manual pause flag. An HTML audio element plays previews on its own clock. Closing stops preview playback before resuming the prior state. Tab hiding also pauses an active preview. The player and game use the same generated files, independent of the standalone listening page.

## From key press to frame

1. `main.ts` starts the game. `game.ts` routes setup keys by character and driving keys by physical code. It builds the driving list from `kbd[data-code]`. For a new driving input, check both `Controls.change()` and `Controls.read()`. Space taps queue across paints and `State.nitroHeld` enforces one use per press. Blur, visibility changes, pause and reset clear inputs.
2. `FixedClock.advance()` accepts **milliseconds**, caps stalls at 250 ms and runs zero or more 60 Hz ticks per paint. Each tick reads input once. All four trucks face left with 25 nitros on Race 1. The player carries their inventory to subsequent grids. Each samples its own ground height. The player starts at `(140, 220, 42)`. The other three XY positions are `(157, 220)`, `(135, 233)` and `(152, 233)`. The first 90 ticks move only the starter. The clock and trucks start together on release. A fresh throttle press on the grid carries into the race. Nitro requires a fresh press after release.
3. `step(state, input, world)` mutates state in order. It samples ground and updates flight, steers, updates speed and boost, moves, resolves contact, restores the previous facing at four or more units above ground, then increments the tick. The stored ground can therefore describe the position just before the move.
4. Rendering receives **seconds**, capped at 0.1. It updates the whole field even when the player stops. Paused redraws use zero. The HUD uses [raceTime.ts](../src/raceTime.ts) to format completed ticks as `M:SS.00`. At 60 Hz the clock advances from `0:59.98` to `1:00.00` on tick 3,600. Reset replaces the race while the setup object retains the driver name and country.

## Racing on Fandango

- Each CPU projects its position onto a line through the 12 course zones with additional hairpin and chute points. The drivers have different look-ahead distances, preferred lanes, cornering thresholds and back-straight boost points. They steer around traffic and choose a clear direction when pinned. All four inputs are chosen before movement and passed to the same `step()` with individual equipment and CPU pace targets. The rival strategy and contact response are hand-tuned approximations.
- Pairwise contacts run in stable grid order. Rounded footprints use facing for width and travel for closing speed. The solver transfers speed once, then revisits overlaps against the wall mask. Five units of vertical clearance let a jumping truck pass over another. Contacts have a separate sound mask so `hits` still counts only wall touches.
- Starting at lap 1, each truck must cross all 12 zones in order and in the correct direction, starting at the bottom-left bend. The final gate uses the raked stripe shared with the dirt painter. The recorded solo drive reaches this stripe at ticks 1,197, 2,340 and 3,482. The independent replay checks below still use their original finish gate at X 115.
- `stepRace` freezes on the first fourth-lap finish. Resolve simultaneous crossings in slot order, as at bank 3 `$CEE1`. Rank the others by completed laps, ordered gates, distance to the next gate and finally slot. A crossing on tick 6,000 wins before timeout. The 100-second limit uses the remaster clock, approximating the NES fractional timer at `$E68F`.

## Between races

[Session](../src/session.ts) keeps the last settled inventory separate from the race's live counters. R restarts with the same seed and starting inventory. A completed race settles once and carries remaining nitros. A timeout skips awards and opens the shop after three seconds. The controller in [setup.ts](../src/setup.ts) advances from the two-second finish to the seven-second podium and three seconds of race points.

- **Original Game** adds three seconds of total points. Completing the final stage returns to Game Mode with a fresh session and the same driver. Earlier stages open the shop. Next Race shows the trophy bay for a second before the numbered card. A timeout offers Retry at the same stage and race number. Only the first grid follows qualifying.
- **Level Select** goes straight from race points to the shop. Confirming another course clears that result and advances the race counter once. Opening and canceling the picker leaves the result intact. Switching from a live race carries only the settled inventory. The grid ID distinguishes attempts that share a number. Free play clears points and time records between races and uses first-race CPU pace, catch-up and pickup rates throughout.

- **Podium.** [results.ts](../src/results.ts) selects a still driver and presenter pair from two transparent 2 × 2 sheets, one with the cup raised for first and one with the cup lowered for the other places. Both sheets use truck order (red and yellow above blue and silver). The column follows finish order. The first two pairs stand above their flags and the last two stand below theirs. Check both player and IVAN wins in the browser captures.
- **Prizes.** Bank 3 `$9475` indexes six decimal digits at `$E481`, with two implicit zeros. In single player, `$91EF` subtracts $30,000 once if a CPU is ahead. This gives $150K/$100K/$80K/$70K. Each collected cash unit adds $10K at `$9210`. Award one point per $1K earned. IVAN drivers can deny a pickup, but have zero prize money and points. The remaster retains full totals across long runs.
- **Shop.** `$B281` uses driver offsets `$0E`–`$12` in shocks, tires, nitros, acceleration, top speed order. Read the caps at `$EC24` and the price offsets at `$EC29`. Every purchase adds one, including nitro. The $200K example buys one nitro, one acceleration level and one top speed level, leaving $10K.
- **Physics.** Index the seven entries starting at `$E000` (grip), `$E007` (acceleration), `$E00E` (speed), `$E015` and `$E01C` (little-endian downward launch velocity). Tires subtract more from the slip timer. The first two speed upgrades still fall into the same packed movement row as stock. Level three reaches 64. Shocks reduce the normal impulse from 280/256 to 190/256, with the high-speed byte override at `$D6D4`. Preserve the zero-impulse crest case.
- **Rivals.** Bank 3 `$EDAA`–`$EEAA` gives CPUs maximum equipment and staggers pace corrections across eight ticks. The remaster adapts these as throttle targets for its existing racing lines. For front-runners, split each eight-tick cycle between the base target and a 48 minimum, keeping first-race four-lap times near 75 seconds. Catch-up uses the player's speed plus a win-dependent bonus starting at 40, with 28-unit offsets by slot and an 84 ceiling on Fandango. Wins add eight up to 72. The cartridge's instantaneous speed writes and exact CPU driving logic are approximated.
- **Pickups.** [pickups.ts](../src/pickups.ts) uses a seeded stream in place of the shared NES random bytes at `$24/$25`. Bank 3 `$A666` tests every eight ticks with thresholds 250 and 230 from race 10. `$FAA9` selects eight pairs of projected sprite coordinates. Resolve the center of each hit box against drivable terrain for rendering. Bank 2 `$8308` tests X and Y minus Z relative to the original sprite data, with a 20-unit box and clearance below eight. Resolve ties in driver order. A collected item displays its value for about 100 ticks. Independent prize counters reset on each grid.

## Handling worth preserving

- Headings wrap at 192. Left increases and right decreases the nose heading by alternating one and two units. `facing` controls the nose and `travel` drives displacement. Their separation uses byte arithmetic before wrapping. The 24 direction sectors are uneven and the first two point west. Use `direction()` for display.
- The upper four bits of speed select a row of packed motion values. Each byte stores the whole part in the low three bits and the fraction in the high five. Positions use 8.8 fixed point. On **flat ground** with throttle held from rest the truck stays still through tick 15, moves 0.25 units on tick 16 and reaches stock speed 55 on tick 55. Distance at tick 60 is 22.65625. Release then and it stops at tick 88 after 31.25 units total.
- Nitro sets a target. Acceleration can overshoot it and subsequent presses can stack. A press during impact stun can clear recovery instead. This version deliberately avoids a cartridge counter underflow that could lock steering for about four seconds.
- Grounded slope transitions update on even ticks. Launch depends on the prior slope, terrain, approach and a speed threshold of 48. Some rejected launches return `hold` and preserve the previous Z, which can alter the next jump. The 3→7 crest test captures this case.

## One course, two height calculations

Game X increases right, Y down and Z up. The map group receives Three.js coordinates `(x, z, y)`, scaled by `(1, √2, √2)`. The 45° orthographic camera projects vertical position as `y − z` before framing. Keep collision calculations in game XY.

- **Simulation.** `world.sample()` uses a 32 × 19 height grid at eight-unit spacing, starting at Y 98. The last row supports interpolation. Terrain uses 18 rows with the high nibble for even columns. The interpolation phase uses absolute Y and preserves the original carry bits.
- **Rendering.** `sampleHeight()` interpolates the grid continuously. `course.elevation()` clamps seams where adjacent rows belong to different decks. The mesh, truck and shadow use this surface. In flight the renderer measures clearance from absolute Z. A nitro jump on the back straight can put the truck behind the lap board. Above half the available headroom, `visibleLift()` progressively compresses the displayed height. The shadow follows the road and uses full simulated clearance.
- **Walls.** Thirty finite collision bands wrap modulo 256. Flood fill from spawn retains 16,560 reachable integer cells. The four divider ends and two inside switchbacks use tangent arcs in place of the stepped edges, opening another 137 cells. The truck center follows an eight-unit radius. The rail sits six units behind it and follows a two-unit radius. These radii are handling choices for the remaster.
- **Checking turns.** `limits` and `loops` hold the original control polygons. `contactPaths` (cyan with F) and `rails` sample the same arcs. At a curved contact, `world.collide()` projects the truck along the radial normal and rounds to the 1/256 grid, leaving the tangential motion intact. The [track tests](../tests/track.test.ts) probe both sides of each arc. The [driving tests](../tests/physics.test.ts) cover six approaches that previously caught a truck under throttle.

For another course, inspect the extraction checks, band ordering in `outer` and `inner`, route points, seam clamps, painted line, props, camera framing and test gates. These are specific to Fandango. Selecting a new cartridge index alone leaves the first track's layout in place.

## Matching the dirt to the jumps

[terrainPaint.ts](../src/terrainPaint.ts) paints the rocks, divots, bank crests and washboard into the dirt texture once at startup. Their shapes and grouping follow the stage screenshot. Their positions use course XY so the road mesh carries the paint up and down each bank. These marks add no collision geometry or jump impulses.

[dirt.ts](../src/dirt.ts) draws the broad clay wear first, then the terrain and loose gravel, then the tire tread and surface grain. It passes a seeded random function to the painter so the chipped edges and worn crests stay consistent between runs. To adjust the contrast of a feature, keep its center fixed and tune the paint under the tire marks.

The left lanes have distinct profiles. After the three rocks, the eastbound ramp uses the same soft shading as the banks beside the checkered stripe. The painted diagonal follows the shoulder where the climb levels out. On the westbound return at Y 146, the surface climbs to Z 58, stays level from X 72 to 56, drops to Z 55 at X 48 and climbs again toward the hairpin. The shading follows the dip across the full width of the road.

Use the terrain code as well as the height when positioning a feature. For example, the back straight stays level at Y 116, but the terrain changes from 8 to 1 at X 144 and to 3 at X 152. The scoop here marks a possible hop. The right-hand washboard follows alternating 1 and 3 cells that shift eight units left at Y 186. Three faint scuffs along the lower and right edges fall on flat type-8 ground in the reference layout.

The [paint tests](../tests/terrainPaint.test.ts) check placement against the extracted track. To compare a jump with the artwork, take XY **before** the tick that switches `airborne` on. Speed, approach and the previous slope determine whether a given crossing launches the truck.

## Motion on Fandango

The SNES reference shows the lower-right marker already swinging when the clip starts. The pole bends and the fabric trails it, then both settle in about two seconds. The trigger distance is a tuning choice. Each truck can disturb a marker once when moving within 14 course units of its base. It must pass beyond 17 units to trigger it again. Speed, nitro and lateral distance set the impulse. The three hairpin mounts and the divider mount follow the rounded inner rail. The poles have no collision of their own.

Each tire samples the road and the painted stone, hollow and washboard footprints. The chassis responds separately with springs for vertical movement, pitch and roll. Physics clears vertical speed on touchdown, so the renderer estimates landing strength from the last airborne velocity, the change in road height and peak clearance. The same strength controls dust. Slides throw more clay from the outside rear tire. Chips and puffs share a bounded pool per truck.

For visual checks, follow a close pass at the diagonal divider and watch the pole return to rest after the pack clears. On the back straight, boost across the rocks and check that the roof stays below the scoreboard, the shadow stays on the dirt and the chassis rebounds after landing. The [pennant](../tests/pennants.test.ts), [suspension](../tests/suspension.test.ts) and [dust](../tests/dust.test.ts) tests cover these effects separately from the driving replay.

## Local cartridge reference

[extract.mjs](../scripts/extract.mjs) checks the USA mapper 7 image and calls [track.mjs](../scripts/track.mjs) and [physics.mjs](../scripts/physics.mjs). [data.ts](../src/data.ts) imports only the resulting `src/generated/tables.json`. Development, build and test scripts regenerate it. After editing an extractor with Vite already running, run `npm run extract` again.

Addresses below use zero-based 32 KiB banks. The file offset is `16 + bank * 32768 + address - 0x8000`.

| Bank | CPU addresses | Meaning |
| --- | --- | --- |
| 3 | `$FB69`, `$FA76`, `$FA86`, `$FD19` | Stage 1 selects course 5, spawn X/Y and 12 directional zones |
| 2 | `$8A40`, `$9878`, `$A641`, `$A039`, `$8B47` | Ground routine, heights, terrain, interpolation and slope transitions |
| 3 | `$8550`, `$8621`, `$86E1`, `$8783`, `$B541` | Nonempty collision tables for Y, X + floor(Y/2), X − Y, X + Y and X |
| 3 | `$D573`, `$D7C0`, `$D8C6`, `$D9B1`, `$EF20` | Flight, steering, delayed travel, nitro and speed routines |
| 3 | `$DFF1`, `$E000`, `$E031`, `$E0B5`, `$DE46` | Traction, equipment levels, angle table, first moving row and ricochet tables |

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

[Browser QA](../scripts/browser.mjs) uses installed Chrome against the Vite dev server. It checks direct and Vite filesystem ROM and movie requests for HTTP 404 and expects same-origin assets. It tests keyboard and pointer setup, the four-truck grid, timing, HUD counters, pickup, pause, reset and jumps. Inspect the paired 4:3 and 16:9 captures in `artifacts/` for clipping and visual changes.

Browser QA also checks all three menu options, interruption during countdown, driving and pause, and a live CPU win that ends Original Game. A Playwright-only fixture stages a free-play win, purchases, switching modes and timeouts. For the final solo replay, Playwright intercepts only the entry module and calls `start(true)`. This fixture uses the normal keyboard, clock, player rendering and diagnostics while stepping one truck directly. The browser compares displayed positions against the stock simulation at all 119 input changes. The independent physics expectations live in the Node tests.
