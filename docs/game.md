# Offroad Remastered 1.4 developer guide

The first playable version is Git commit `fc0cde8`. Its [screenshot of Fandango](fandango.png) and the replay results below give you a comparison point when changing the game. See the [README](../README.md) for local setup.

## Where to make a change

| Goal | Start here | Also check |
| --- | --- | --- |
| Change the loading screen or About | [index.html](../src/index.html), [loading.css](../src/loading.css), [about.css](../src/about.css) | [Startup assets](../src/loading.ts), [game input and pause](../src/game.ts). Vite inserts the version from `package.json` into both screens. |
| Change the link preview | [Rio Trio gameplay image](../src/art/rio-trio-race.jpg), [index.html](../src/index.html) | Keep the 1200 × 630 frame focused on the trucks. [Vite](../vite.config.ts) adds the public site origin to the Open Graph and X card URLs. Check the final image URL in `dist/index.html` after building. |
| Change a card or setup input | [setup.ts](../src/setup.ts), [opening.ts](../src/opening.ts) | The art modules and matching CSS for [credits](../src/credits.ts), [title](../src/title.ts), [players](../src/cards.ts), [shop](../src/shop.ts) and [country](../src/country.ts) |
| Change Level Select | [menus.ts](../src/menus.ts), [courses.ts](../src/courses.ts) | [Session](../src/session.ts) tracks the current course. [Garage](../src/garage.ts) draws the header. [course-art.mjs](../scripts/course-art.mjs) generates the previews. |
| Change a driving key or update the HUD | [game.ts](../src/game.ts), [index.html](../src/index.html), [hud.ts](../src/hud.ts) | [controls.ts](../src/controls.ts), [style.css](../src/style.css), [hud.css](../src/hud.css) and the browser test's DOM selectors |
| Tune the race | [race.ts](../src/race.ts), [cpu.ts](../src/cpu.ts), [pursuit.ts](../src/pursuit.ts), [contacts.ts](../src/contacts.ts), [laps.ts](../src/laps.ts) | [Race tests](../tests/race.test.ts), [contacts](../tests/contacts.test.ts) and [CPU recovery](../tests/cpu.test.ts) |
| Change music or sound effects | [Score](../src/music.ts), [effects](../src/effects.ts), [triggers and mixer](../src/audio.ts) | Scene changes in [game.ts](../src/game.ts), [jukebox](../src/jukebox.ts), [music extraction](../scripts/music.mjs), [effect extraction](../scripts/effects.mjs) |
| Tune steering, speed, jumps or impacts | [physics.ts](../src/physics.ts) and [types.ts](../src/types.ts) | [Physics tests](../tests/physics.test.ts) and the three-circuit replay |
| Move a wall or investigate a ramp | [circuit.ts](../src/circuit.ts), [nesLimits.ts](../src/nesLimits.ts), [snesLimits.ts](../src/snesLimits.ts), [snesWalls.ts](../src/snesWalls.ts) | The debug overlay (F) shows the truck center and contact paths. NES Fandango has its own [walls](../src/track.ts) and [rail corrections](../src/fandangoRails.ts). |
| Change the truck, suspension, jets or shadow | [truck.ts](../src/truck.ts), [suspension.ts](../src/suspension.ts) | The nose points along local −X. [dust.ts](../src/dust.ts) uses wheel positions and landing strength. |
| Change framing, lighting or scenery | [renderer.ts](../src/renderer.ts), [stadium.ts](../src/stadium.ts), [trackTexture.ts](../src/trackTexture.ts) | [pennants.ts](../src/pennants.ts) animates the blue course markers. [trackside.ts](../src/trackside.ts) animates the starter and bag. |

## From loading to the starting flag

The initial HTML shows Ivan’s portrait while [loading.ts](../src/loading.ts) loads the fonts and decodes the illustrated layers, 24 course images and game audio. The bar counts completed assets. The game draws the first stadium offscreen and waits for Enter, Space or a click before starting the credits. An early start gesture counts once, even if the last course theme is still loading. The solo replay bypasses this screen.

The local recording supplied framing, palette and timing references. The illustrations in [src/art](../src/art/) are redrawn layers. SVG, HTML and CSS supply lettering, flags, the controls and animation. The 4:3 composition remains centered. Extra width reveals more of the title and the garage wings. Neither the recording nor the reference screenshot is a runtime asset.

The credits last 3.6 seconds and the title lasts 4.7 seconds. Player selection, name entry and country selection wait for input. The shop accepts one to five letters A–Z and converts typed letters to uppercase. Finishing a name replaces the alphabet for 1.2 seconds while the mechanics keep working. Locking a country shows its flag for one second, then opens Level Select. Confirming a course goes straight to the grid. Each fresh confirmation skips at most one timed card. Hidden tabs accrue no time.

Level Select opens on SNES Fandango. Its tabs list sixteen SNES courses, eight NES courses and an empty Custom collection, in that order. The first eight names appear in the same order on both consoles. Use the ID to identify a selection and the pair `(platform, index)` to load its data and [preview](../src/courseImage.ts). For example, NES Fandango is `fandango` at index 5 and SNES Fandango is `snes-fandango` at index 4. The course supplies the HUD name, lap count and music cue.

Opening Level Select with L during play keeps the current race and seed alive. Setup remembers the interrupted screen and its elapsed time. The game suspends the simulation and audio, clears driving input and preserves the manual pause flag. Back bypasses grid creation and music changes. A confirmed track starts a new race with a fresh seed, even on the same track. The shop shares the picker’s menu music and retains its selected part and purchases on Back.

`GameAudio` decodes all 19 tracks and the 10 effects used in play at 48 kHz in an offline context. The two reference effects stay out of the preload. [AudioBuffers](../src/audioBuffers.ts) shares each decode by URL with the score and effects. Failed loads leave the cache so playback can retry. The live Web Audio mixer starts on a user gesture. The score plays through the master gain. The limiter handles the rendered effects and the synthesized motor, whose pitch responds to speed, throttle and flight.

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

The title and setup share cue `$11`. Both collections use the NES score. Shared tracks use their NES cue, including `$05` for Fandango. The eight additional SNES tracks use `index & 7`, following the masking at NES bank 3 `$8026`. The track theme starts on the grid. The starting flag adds a separate effect while the music continues. Restarting the grid replays the intro. The finish uses `$13` and the podium uses the winner's anthem (`$08`–`$0F`). Country selection order differs from soundtrack order, so look up the cue by country name. CPU drivers have country byte 8 at `$8D31`, which selects `$10` through `$9393`. The points and timeout cards are silent and the shop resumes `$11`.

The local extractor boots the verified ROM in JSNES, then executes the bank 3 APU initializer at `$E247`, the cue starter at `$A769` and the original bank switch for each update. The stack starts at `$0128` to avoid the sound state. Bank 0 holds the tempo table at `$F2F7`, four stream pointers per cue at `$F87D`, setup at `$F30B` and the update routine at `$F353`. Slot `$12` has no notes. This is isolated music playback, so screen-transition stalls and effect calls do not interrupt the songs.

Each looped WAV contains the intro, two passes and a two-second listening fade. Measure sample offsets when the tempo accumulator carries. Fandango's intro is 256 score ticks and each pass is 768 ticks. At 48 kHz its game loop runs from sample 493,589 to 3,456,726, before the fade. The ten one-shots retain their natural endings. Each cache check hashes both PCM WAV and metadata against the approved listening copy. The Node renderer and cartridge remain outside the browser bundle.

About and the soundtrack player share the same pause behavior. Opening either stops the game audio clock, setup timers, animations and race time, clears held controls and preserves the manual pause flag. Only one dialog can be open. An HTML audio element plays music previews on its own clock. Closing the player stops preview playback before resuming the prior state. Hiding the tab suspends both game audio and any active preview.

## From key press to frame

1. `main.ts` starts the game. `game.ts` routes setup keys by character and driving keys by physical code. It builds the driving list from `kbd[data-code]`. For a new driving input, check both `Controls.change()` and `Controls.read()`. Space taps queue across paints and `State.nitroHeld` enforces one use per press. Blur, visibility changes, pause and reset clear inputs.
2. `FixedClock.advance()` accepts **milliseconds**, caps stalls at 250 ms and runs zero or more 60 Hz ticks per paint. Each tick reads input once. All four trucks begin with 25 nitros and sample their own ground height. The starting heading is west except on SNES Cliffhanger, where it is east. The first 90 ticks move only the starter. The clock and trucks start together on release. A fresh throttle press on the grid carries into the race. Nitro requires a fresh press after release.
3. `step(state, input, world)` mutates state in order. It samples ground and updates flight, steers, updates speed and boost, moves, resolves contact, restores the previous facing at four or more units above ground, then increments the tick. The stored ground can therefore describe the position just before the move.
4. Rendering receives **seconds**, capped at 0.1. It updates the whole field even when the player stops. Paused redraws use zero. The HUD uses [raceTime.ts](../src/raceTime.ts) to format completed ticks as `M:SS.00`. At 60 Hz the clock advances from `0:59.98` to `1:00.00` on tick 3,600. Reset replaces the race while the setup object retains the driver name and country.

## Racing lines and lap scoring

[circuit.ts](../src/circuit.ts) builds and caches each circuit on first use. The race holds its own reference to the world, grid, checkpoints and pickup sites. [lines.ts](../src/lines.ts) runs A* between successive guides on a two-unit grid, penalizes routes near walls and smooths the result. Routing each leg separately preserves both passages through a figure eight. [pursuit.ts](../src/pursuit.ts) uses the next expected gate to distinguish nearby lanes. It shortens the look-ahead distance at blind bends, steers around slower trucks and checks for a clear run after a boost.

The extractor keeps the four SNES starting positions from the first forward race on each track. The remaster normally sets the grid back 12 units along the starting straight to clear the marshal and finish paint. Blaster has less space between the stripe and the first arch. Its front row moves back eight units and its rear row three, leaving both the checkers and the flags visible. The two outside positions at Cuttoff Pass move 1.27 units inward for wall clearance. Cliffhanger starts facing right on SNES.

[laps.ts](../src/laps.ts) intersects each tick's movement with the next directional gate. The finish stripe always comes last, so the opening pass cannot earn a lap.

- **SNES.** [snes-routes.mjs](../scripts/snes-routes.mjs) reads gate centers and extents, including optional CPU guides. On Cuttoff Pass and Shortcut, the CPUs take turns using the alternate route. Both branches cross the same required gates. Only those gates count toward lap completion.
- **NES.** Adjacent lanes can share a steering zone. [nesRoutes.ts](../src/nesRoutes.ts) supplies hand-placed guides in zone order. Lap scoring uses seven cross sections near the eighths of the driving line, favoring straights, followed by the raked stripe.
- **NES Fandango.** This version retains its tuned CPU line, passing and boost points. Cross the 12 zones in order starting at the bottom-left bend, then the painted stripe. The recorded solo drive reaches this stripe at ticks 1,197, 2,340 and 3,482. The independent replay checks below still use their original finish gate at X 115.

All four inputs are chosen before movement and passed to the same `step()` with individual equipment and CPU pace targets. The rival strategy and contact response are hand-tuned approximations.

- Pairwise contacts run in stable grid order. Rounded footprints use facing for width and travel for closing speed. The solver transfers speed once, then revisits overlaps against the wall mask. Five units of vertical clearance let a jumping truck pass over another. Contacts have a separate sound mask so `hits` still counts only wall touches.
- `stepRace` freezes on the first fourth-lap finish. Resolve simultaneous crossings in slot order, as at bank 3 `$CEE1`. Rank the others by completed laps, ordered gates, distance to the next gate and finally slot. A crossing on tick 6,000 wins before timeout. The 100-second limit uses the remaster clock, approximating the NES fractional timer at `$E68F`.

## Between races

[Session](../src/session.ts) keeps the last settled inventory separate from the race's live counters. R restarts with the same seed and starting inventory. A completed race settles once and carries remaining nitros. [setup.ts](../src/setup.ts) advances from the two-second finish to the seven-second podium and three seconds of race points, then opens the shop. A timeout skips awards and opens the shop after three seconds.

Confirming another course clears the result and advances the race counter once. Opening and canceling the picker leaves the result intact. Switching from a live race carries only the settled inventory. The grid ID distinguishes attempts that share a number. Each race has independent points and times.

- **Podium.** [results.ts](../src/results.ts) selects a still driver and presenter pair from two transparent 2 × 2 sheets, one with the cup raised for first and one with the cup lowered for the other places. Both sheets use truck order (red and yellow above blue and silver). The column follows finish order. The first two pairs stand above their flags and the last two stand below theirs. Check both player and IVAN wins in the browser captures.
- **Prizes.** Bank 3 `$9475` indexes six decimal digits at `$E481`, with two implicit zeros. In single player, `$91EF` subtracts $30,000 once if a CPU is ahead. This gives $150K/$100K/$80K/$70K. Each collected cash unit adds $10K at `$9210`. Award one point per $1K earned. IVAN drivers can deny a pickup, but have zero prize money and points.
- **Shop.** `$B281` uses driver offsets `$0E`–`$12` in shocks, tires, nitros, acceleration, top speed order. Read the caps at `$EC24` and the price offsets at `$EC29`. Every purchase adds one, including nitro. The $200K example buys one nitro, one acceleration level and one top speed level, leaving $10K.
- **Physics.** Index the seven entries starting at `$E000` (grip), `$E007` (acceleration), `$E00E` (speed), `$E015` and `$E01C` (little-endian downward launch velocity). Tires subtract more from the slip timer. The first two speed upgrades still fall into the same packed movement row as stock. Level three reaches 64. Shocks reduce the normal impulse from 280/256 to 190/256, with the high-speed byte override at `$D6D4`. Preserve the zero-impulse crest case.
- **Rivals.** Bank 3 `$EDAA`–`$EEAA` gives CPUs maximum equipment and staggers pace corrections across eight ticks. The remaster adapts these as throttle targets and keeps first-race difficulty throughout. Catch-up uses the player's speed plus 40, with 28-unit offsets by slot and an 84 ceiling. All courses alternate between the base target and a 48 minimum.
- **Pickups.** [pickups.ts](../src/pickups.ts) uses a seeded stream in place of the shared NES random bytes at `$24/$25`. It tests every eight ticks with the initial threshold of 250 from bank 3 `$A666`. NES `$FAA9` selects eight projected sprite corners. SNES `$00:C5DA` uses four sites in world coordinates. Bank 2 `$8308` tests X and Y minus Z relative to the sprite data, with a 20-unit box and clearance below eight. Resolve ties in driver order. A collected item displays its value for about 100 ticks. Independent prize counters reset on each grid.

## Handling worth preserving

- Headings wrap at 192. Left increases and right decreases the nose heading by alternating one and two units. `facing` controls the nose and `travel` drives displacement. Their separation uses byte arithmetic before wrapping. The 24 direction sectors are uneven and the first two point west. Use `direction()` for display.
- The upper four bits of speed select a row of packed motion values. Each byte stores the whole part in the low three bits and the fraction in the high five. Positions use 8.8 fixed point. On **flat ground** with throttle held from rest the truck stays still through tick 15, moves 0.25 units on tick 16 and reaches stock speed 55 on tick 55. Distance at tick 60 is 22.65625. Release then and it stops at tick 88 after 31.25 units total.
- Nitro sets a target. Acceleration can overshoot it and subsequent presses can stack. A press during impact stun can clear recovery instead. This version deliberately avoids a cartridge counter underflow that could lock steering for about four seconds.
- Grounded slope transitions update on even ticks. Launch depends on the prior slope, terrain, approach and a speed threshold of 48. Some rejected launches return `hold` and preserve the previous Z, which can alter the next jump. The 3→7 crest test captures this case.

## From cartridge terrain to a playable surface

Game X increases right, Y down and Z up. The map group receives Three.js coordinates `(x, z, y)`, scaled by `(1, √2, √2)`. The 45° orthographic camera projects vertical position as `y − z` before framing. Within a 256 × 192 track image the row is `y − z − imageTop`, with `imageTop` equal to 40 on NES and 0 on SNES. Keep collision calculations in game XY.

**SNES terrain.** [snes-heights.mjs](../scripts/snes-heights.mjs) reads 44 × 44 records with corner height, center height and four pairs of triangle flags. Native U increases right and V up. [snesGround.ts](../src/snesGround.ts) uses per-track scales and offsets, with `x = ox + sx × u + (34/16) × v` and `y = oy − sy × v`. Within each tile, interpolate between the center and two corners and halve the result. Cuttoff Pass offsets Y and Z together to preserve the projected row.

The high bit of each triangle pair blocks travel. The low bit on open triangles triggers tire spray in water. [snesWalls.ts](../src/snesWalls.ts) cancels shared triangle edges and clips the contours to the image width. [snesLimits.ts](../src/snesLimits.ts) replaces selected spans of the simplified contours in world XY before the walls move inward by 4.5 units for truck centers. The indices refer to the original vertices, so apply edits on each ring in descending order. On Rio Trio this brings the upper flag end back to its panel and straightens the chute beside the hay bales.

[circuit.ts](../src/circuit.ts) brings any SNES grid or pickup just outside those limits back onto the road. Where a pickup has less than two units of room, move it along the nearest wall’s inward normal by the shortfall. A second face near a corner can leave slightly less than two units. All courses use the NES truck simulation. On SNES ground the remaster estimates the NES terrain code from the mean tile gradient so the existing launch and slope tables can drive the jumps.

**NES terrain.** [track.mjs](../scripts/track.mjs) follows per-course pointers for the height and terrain tables. Heights span 32 columns and 19–23 rows. Cliffhanger repeats the final height twice where its last row ends early. [nesGround.ts](../src/nesGround.ts) rasterizes finite collision bands, flood fills from the grid and smooths exposed edges while retaining separate infield islands. These bands already include truck clearance. On the seven layouts after Fandango, [nesLimits.ts](../src/nesLimits.ts) shifts selected stretches of the sampled center paths, tapering each adjustment to zero before collinear points are removed.

**Checking limits.** Pass the course ID to `nesGround` or `snesBoundaries` for race geometry. Omitting it keeps the unadjusted contours for cartridge tests. [boundaries.ts](../src/boundaries.ts) supplies the same corrected paths to collision detection, racing line construction and the F overlay. A straight wall in XY can still show a dip over water or a rise at a crest. Check both sides of the wall in world coordinates before changing a bend. The [driving tests](../tests/limits.test.ts) probe the shoulders and blocked sides, pass both Rio Trio flags and collect cash and nitro under throttle.

**Rendering.** [visualElevation.ts](../src/visualElevation.ts) samples drivable elevations into projected rows and interpolates across gaps. This keeps steep padding beyond the road from obscuring a lower lane. [trackTexture.ts](../src/trackTexture.ts) separates clay, rail paint and water from the decoded tiles and adds grain, tire wear, bevels and ripples. The shaded gray checks on SNES count as white when locating the finish stripe. The original ladder tiles become a solid wall behind the modeled rungs. [surface.ts](../src/surface.ts) maps the result onto a mesh that receives stadium shadows. The renderer releases the previous field's graphics resources when the circuit changes.

**Barrier occlusion.** The road draws without writing depth so a bank cannot hide a truck on another deck. For each column of the finished rail mask, `foregroundRails()` pairs the crossings of the truck-center paths in increasing Y. At the near edge of each lane it finds the painted lip and builds a depth-only strip down to road height. The strip sits two thirds of the way to the next lane's center limit, capped at 16 units. Wall-mounted props draw first. Truck bodies, wheels, decals and contact shadows then test against the strips. The cyan diagnostics draw over everything.

The race paint follows the dip on the upper straight of NES Wipeout and the climb beside the SNES Hurricane Gulch starting grid. These corrections leave the previews, collision paths and sampled heights unchanged. [Browser QA](../scripts/browser.mjs) checks the upper island on SNES Wipeout from both sides, a jump and three more rail contacts across both consoles.

On SNES Cuttoff Pass, the top bend of the center island comes from two fixed sprites. Removing all sprites leaves an apparent opening in a solid wall. [course-art.mjs](../scripts/course-art.mjs) composites the pair at (96, 24) and (112, 24) so both previews and the race share the same bend. The rail mask accepts the sprite reds and grays as well as the background colors. The [artwork test](../tests/course-art.test.ts) uses the 32 × 16 region from the Snes9x starting grid for this one section.

On SNES Huevos Grande, the ridge to the right of the middle pond leaves only one row of white paint. The race renderer extends the panel down the slope between the two red ends before smoothing. It also fills missing stretches along Blaster’s jump banks on both consoles and the upper divider on Volcano Valley. Larger rocks on Boulder Hill mark the blocked bases of the columns. These race details leave the Level Select artwork intact.

The sponsor boards, Pig Bog numbers and Cuttoff Pass arrows use some of the same colors as the walls. [trackSigns.ts](../src/trackSigns.ts) restores the bare surface in the 256 × 192 source coordinates before the renderer calculates bevels. It then draws the lettering and markings at texture resolution. [bleachers.ts](../src/bleachers.ts) fits seeded rows of fans inside the spectator sections on seven SNES courses. The large Level Select preview uses these same details over the original tiles. The small cards keep the native maps.

On the seven NES layouts after Fandango, [nesRails.ts](../src/nesRails.ts) restores stripes interrupted by terrain tiles and removes isolated patches of red clay from the rail mask. [nesTerrain.ts](../src/nesTerrain.ts) uses Fandango’s drawing routines to shade exposed rocks, ruts, jumps and washboards in projected image coordinates. Water and barriers cover the edges of the new paint. None of these masks enter the simulation.

SNES pennants use projected sprite positions. The NES versions place corresponding pennants at divider tips and bends. [trackProps.ts](../src/trackProps.ts) places the starter deck, Cliffhanger drums, Blaster banners and hay bales. Moving a bale affects only the animation. [courseDetails.ts](../src/courseDetails.ts) places small groups of rocks and tires in open areas between lanes.

On SNES Blaster the overhead flags are sprites, so the background alone leaves the jumps bare. [blaster.ts](../src/blaster.ts) supplies the posts, blue markers, guy wires and cable profile to both the stadium and the two Level Select images. The middle pair sits three pixels farther apart on each side so the lower cable clears the upper posts. The small poles and wires meet the four openings in the painted rails.

SNES Blaster has four separate overhead strings of six flags. Bank 0 `$CF45` advances each string's countdown at `$06B9` every fourth frame and reads cloth poses at `$D02E`. The remaster sweeps each truck across the span between the posts, including jumps. Each pass sends a ripple along the cloth that settles in about three seconds. The cables stay fixed. [Track prop tests](../tests/trackProps.test.ts) check the motion, pause, restart and all four underpasses with real CPU drivers.

### NES Fandango baseline

NES Fandango uses the same [surface renderer](../src/surface.ts) as the other 23 layouts. It keeps its tuned driving boundaries, height samples, starting grid, pickup sites and CPU route. The player starts at `(140, 220, 42)`. The other three XY positions are `(157, 220)`, `(135, 233)` and `(152, 233)`.

- **Simulation.** `world.sample()` uses a 32 × 19 height grid at eight-unit spacing, starting at Y 98. The last row supports interpolation. Terrain uses 18 rows with the high nibble for even columns. The interpolation phase uses absolute Y and preserves the original carry bits.
- **Rendering.** `sampleHeight()` interpolates the grid continuously. `elevation()` clamps seams where adjacent rows belong to different decks. The mesh, truck and shadow use this surface. In flight the renderer measures clearance from absolute Z. A nitro jump on the back straight can put the truck behind the lap board. Above half the available headroom, `visibleLift()` progressively compresses the displayed height. The shadow follows the road and uses full simulated clearance.
- **Walls.** Thirty finite collision bands wrap modulo 256. Flood fill from spawn retains 16,560 reachable integer cells. The four divider ends and two inside switchbacks use tangent arcs in place of the stepped edges, opening another 137 cells. The truck center follows an eight-unit radius. The rail sits six units behind it and follows a two-unit radius. These radii are handling choices for the remaster.
- **Checking turns.** `limits` and `loops` hold the original control polygons. `contactPaths` (cyan with F) and `rails` sample the same arcs. At a curved contact, `world.collide()` projects the truck along the radial normal and rounds to the 1/256 grid, leaving the tangential motion intact. The [track tests](../tests/track.test.ts) probe both sides of each arc. The [driving tests](../tests/physics.test.ts) cover six approaches that previously caught a truck under throttle.

### Matching the NES Fandango dirt to the jumps

[terrainPaint.ts](../src/terrainPaint.ts) paints the rocks, divots, bank crests and washboard into the dirt texture when building the course. Their shapes and grouping follow the reference screenshot. Their positions use course XY so the road mesh carries the paint up and down each bank. These marks add no collision geometry or jump impulses.

[trackTexture.ts](../src/trackTexture.ts) projects the seeded terrain paint onto the visible road using the same heights as the surface mesh. It blends the gravel and ridges into the tile colors with tire wear and grain. [bankPaint.ts](../src/bankPaint.ts) adds furrows to the cut banks. The two upper retaining walls and the divider approaching the central hairpin need local corrections because the projected track climbs sooner than the tile art. [fandangoRails.ts](../src/fandangoRails.ts) adjusts their paint masks and rounds the back rail over the two raised rocks.

The left lanes have distinct profiles. After the three rocks, the eastbound ramp uses the same soft shading as the banks beside the checkered stripe. The painted diagonal follows the shoulder where the climb levels out. On the westbound return at Y 146, the surface climbs to Z 58, stays level from X 72 to 56, drops to Z 55 at X 48 and climbs again toward the hairpin. The shading follows the dip across the full width of the road.

Use the terrain code as well as the height when positioning a feature. For example, the back straight stays level at Y 116, but the terrain changes from 8 to 1 at X 144 and to 3 at X 152. The scoop here marks a possible hop. The right-hand washboard follows alternating 1 and 3 cells that shift eight units left at Y 186. Three faint scuffs along the lower and right edges fall on flat type-8 ground in the reference layout.

The [paint tests](../tests/terrainPaint.test.ts) check placement against the extracted track. To compare a jump with the artwork, take XY **before** the tick that switches `airborne` on. Speed, approach and the previous slope determine whether a given crossing launches the truck.

### Motion on NES Fandango

The SNES reference shows the lower-right marker already swinging when the clip starts. The pole bends and the fabric trails it, then both settle in about two seconds. The trigger distance is a tuning choice. Each truck can disturb a marker once when moving within 14 course units of its base. It must pass beyond 17 units to trigger it again. Speed, nitro and lateral distance set the impulse. The three hairpin mounts and the divider mount follow the rounded inner rail. The poles have no collision of their own.

Each tire samples the road and the painted stone, hollow and washboard footprints. The chassis responds separately with springs for vertical movement, pitch and roll. Physics clears vertical speed on touchdown, so the renderer estimates landing strength from the last airborne velocity, the change in road height and peak clearance. The same strength controls dust. Slides throw more clay from the outside rear tire. Chips and puffs share a bounded pool per truck.

For visual checks, follow a close pass at the diagonal divider and watch the pole return to rest after the pack clears. On the back straight, boost across the rocks and check that the roof stays below the scoreboard, the shadow stays on the dirt and the chassis rebounds after landing. The [pennant](../tests/pennants.test.ts), [suspension](../tests/suspension.test.ts) and [dust](../tests/dust.test.ts) tests cover these effects separately from the driving replay.

## Local cartridge reference

[extract.mjs](../scripts/extract.mjs) checks the hashes of both USA cartridges. It writes `src/generated/atlas.json` for all 24 forward layouts and `tables.json` for the NES physics, economy and Fandango baseline. [course-art.mjs](../scripts/course-art.mjs) decodes NES nametables and SNES BG1/BG2 tiles into `courses/{platform}-{index}.png` under the same directory. Each PNG contains the 32 × 24 background tiles plus the fixed rail on Cuttoff Pass. The renderer supplies trucks, animated props and HUD separately. Development, build and test scripts run extraction automatically. After editing a reader with Vite already running, run `npm run extract` again. Keep the generated data and cartridge files local.

NES addresses use zero-based 32 KiB banks. The file offset is `16 + bank * 32768 + address - 0x8000`.

| Bank | CPU addresses | Meaning |
| --- | --- | --- |
| 3 | `$FB69`, `$FA76`, `$FA86`, `$FD19` | Stage 1 selects course 5, spawn X/Y and 12 directional zones |
| 3 | `$FB49`, `$FA91`, `$FA95`, `$FA99`, `$FAA1` | Route pointers, grid offsets and starter coordinates across courses |
| 2 | `$8B16`, `$8B26`, `$8B36` | Height and terrain pointers, followed by each course's Y origin |
| 2 | `$8A40`, `$9878`, `$A641`, `$A039`, `$8B47` | Ground routine, heights, terrain, interpolation and slope transitions |
| 3 | `$8550`, `$8621`, `$86E1`, `$8783`, `$B541` | Nonempty collision tables for Y, X + floor(Y/2), X − Y, X + Y and X |
| 3 | `$D573`, `$D7C0`, `$D8C6`, `$D9B1`, `$EF20` | Flight, steering, delayed travel, nitro and speed routines |
| 3 | `$DFF1`, `$E000`, `$E031`, `$E0B5`, `$DE46` | Traction, equipment levels, angle table, first moving row and ricochet tables |

SNES addresses use headerless LoROM. The file offset is `bank * 32768 + (address & 0x7fff)` for the banks below.

| Bank | CPU addresses | Meaning |
| --- | --- | --- |
| 0 | `$91FE`, `$932A`, `$933F` | Select projection and maps, copy the ground records and load 4bpp tiles |
| 0 | `$969A`, `$974F`, `$9807` | Project tile coordinates, sample triangle flags and interpolate height |
| 0 | `$8570`, `$86D2`, `$8744`, `$8A49` | Read gates, skip optional guides, decode extents and follow branch (`$FD`) and rejoin (`$FE`) records |
| 0 | `$85B3`, `$862C`, `$8EF8` | Set front and back rows relative to the finish and position the starter |
| 0, 4 | `$00:8F14`, `$04:DB00`, `$04:EB00` | Position the two Cuttoff Pass rail sprites, with tile patterns and palette in bank 4 |
| 0 | `$C566`, `$C5DA`, `$C905`, `$CF05` | Pennants, pickups, hay bales and Blaster banners |

The fixed tick rate and counter phases are reconstruction choices. Individual routines and tables were checked against the cartridge. Full-frame equivalence remains unverified.

## Diagnosing a changed drive

Run `npm test` first. For a misaligned course, check the [background](../tests/course-art.test.ts), then the [NES height and wall tests](../tests/nes-data.test.ts) or the [SNES height](../tests/snes-heights.test.ts) and [grid tests](../tests/snes-routes.test.ts). For a missed lap, [race.test.ts](../tests/race.test.ts) drives the scoring gates along each line, including both alternate paths. [cpu.test.ts](../tests/cpu.test.ts) runs a field against a parked player on every layout.

For a focused NES Fandango rerun after extraction, use `node --test tests/circuits.test.ts`. The [recording](../tests/drive.json) holds each `[ticks, keys]` pair for that many simulation steps. For example, `[18, "WA"]` holds throttle and left for 18 ticks. An empty string releases everything. A literal space represents nitro.

The [circuit test](../tests/circuits.test.ts) checks 13 directional crossings in order per lap, continuous drivability, zero contacts and at least three launches. The opening pass over the stripe does not count. These test gates are separate from the 12 cartridge route zones. The recording runs only in tests.

| Observation at `fc0cde8` | Value |
| --- | --- |
| Input segments and duration | 119 segments, 3,510 ticks |
| Finish ticks | 1,204 / 2,347 / 3,490 |
| Launches, wall contacts, remaining nitros | 74 / 0 / 25 |
| Final position and headings | X 99.125, Y 223.375, Z 42, facing and travel both 2 |

If the replay diverges, compare position, facing, travel, speed, slope, airborne state and hits at the first differing tick. Reproduce that transition in a small test. The original recording was generated offline by trying six-tick key combinations against the simulation. If an intentional handling change needs a new recording, preserve ordinary controls, continuous movement and all 39 crossings.

[Browser QA](../scripts/browser.mjs) uses installed Chrome against the Vite dev server. It checks direct and Vite filesystem ROM and movie requests for HTTP 404 and expects same-origin assets. It tests keyboard and pointer setup, the four-truck grid, timing, HUD counters, pickup, pause, reset and jumps. Inspect the paired 4:3 and 16:9 captures in `artifacts/` for clipping and visual changes.

Browser QA also checks all three collections, interruption during countdown, driving and pause, and a live CPU win. The course sweep selects every layout, checks the preview and HUD, samples the WebGL surface, captures the grid in `artifacts/courses/` and drives off the line. A Playwright-only fixture stages a player win, purchases, course changes and timeouts.

For the final NES Fandango solo replay, Playwright intercepts only the entry module and calls `start(true)`. This fixture uses the normal keyboard, clock, player rendering and diagnostics while stepping one truck directly. The browser compares displayed positions against the stock simulation at all 119 input changes. The independent physics expectations live in the Node tests.
