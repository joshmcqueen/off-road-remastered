# Offroad Remastered 1.3

**[Play Offroad Remastered in your browser](https://offroad-remastered.joshmcqueen.chatgpt.site/)** · Use a keyboard and a browser with WebGL 2.

Take the pink #1 trophy truck around 24 NES and SNES courses. Race three CPU drivers for four laps, spend your winnings at Ironman’s Speed Shop and pick your next track.

Version 1.3 restores the missing bend on **Cuttoff Pass** in the race and both Level Select previews. It also makes the divider above the ridge on **SNES Huevos Grande** easier to see.

Press **I** or click **About** in the lower left for the story behind the game, including why the controls still feel a little janky. Press **I**, **Esc** or **Back to game** to return.

## Tracks

**Level Select** offers 24 playable courses across two consoles. For the eight shared tracks, each version uses its own layout and elevations.

| Tab | Courses |
| --- | --- |
| SNES Tracks | Fandango, Sidewinder, Wipeout, Big Dukes, Blaster, Cliffhanger, Huevos Grande, Hurricane Gulch, Cuttoff Pass, Boulder Hill, Redoubt-about, Rio Trio, Leapin’ Lizards, Shortcut, Pig Bog and Volcano Valley |
| NES Tracks | NES versions of the first eight tracks above |
| Custom | Reserved for player-made courses. Empty for now. |

## Run locally

You’ll need Node.js 26, npm, a browser with WebGL 2 and your own USA NES and SNES cartridge images. The repository excludes both ROMs, generated course data, track artwork and rendered audio.

1. Clone the project and install the locked dependencies.

   ```sh
   git clone https://github.com/joshmcqueen/off-road-remastered.git
   cd off-road-remastered
   npm ci
   mkdir -p roms
   ```

2. Place the unmodified NES image (iNES) beside `package.json` and the SNES image (without a copier header) inside `roms/`. Use these exact paths relative to the project root.

   ```text
   Ivan 'Ironman' Stewart's Super Off Road (USA).nes
   roms/Super Off Road (USA).sfc
   ```

3. Run `npm run dev` and open the local address printed by Vite, usually [127.0.0.1:5173](http://127.0.0.1:5173/). The first run extracts all 24 courses and renders 19 music tracks and 12 sound effects locally. Subsequent runs reuse the verified WAVs.

## Starting a race

On the screen with Ivan’s portrait, press **Enter**, **Space** or click to start with sound. You can do this while the progress bar is filling. The game loads the artwork, courses and fonts, prepares the stadium and decodes the soundtrack and effects before the opening credits.

1. Watch the credits and title, or press **Enter**, **Space** or click to skip one screen at a time. The credits are silent. The music starts on the title screen.
2. Confirm **1 Player** with **Enter**, **Space** or a click. The other player counts are unavailable.
3. Type **one to four letters** (A–Z) in the red bay and press **Enter** to finish. You can also click the letters or use the arrow keys and **Enter** to select them. **FINISH** becomes available after the first letter. **Backspace** or the on-screen back arrow deletes a letter.
4. Pick a country with the arrows and **Enter** or **Space**, or click its flag or name. **Esc** steps back through setup and keeps your edits.
5. **Level Select** opens on SNES Fandango. Click a tab, hover over a track to preview it and click to race. On the keyboard, switch tabs with **A** or **D**, move between tracks with the **arrow keys** and press **Enter** or **Space** to start.
6. Once the grid appears, hold **W**. The starter releases the trucks after 1.5 seconds. Follow the truck’s nose across the stripe. You start facing left on every course except SNES Cliffhanger, where you face right. Release the throttle to coast into tight turns.

The scoreboard shows each truck’s lap above its remaining nitros, from pink to yellow, purple and silver. The clock shows minutes, seconds and hundredths (`M:SS.00`). Complete the circuit in order and cross the stripe again to advance to lap 2. The bell signals your fourth lap. The first truck to finish that lap ends the race for everyone.

## Switching tracks

Press **L** to browse tracks during a race, on the results screens or in the Speed Shop. You can also click **Level Select** while driving, paused or shopping. **Esc** or **Back** returns to the same spot, including a paused race.

Selecting a track starts a fresh race. You keep cash, nitros and upgrades between races, even when switching consoles. If you leave an unfinished race, you return to its starting inventory and lose any pickups from that attempt.

## From the podium to the next race

Watch for cash bags and blue nitro bottles along the course. Any truck can collect them. Stay low to pick one up. Successive bags are worth $10,000 to $50,000, and bottles add one to nine boosts. The HUD shows your cash collected this race.

First through fourth pay **$150,000, $100,000, $80,000 and $70,000** respectively. Cash bags add to your prize, and each $1,000 earned scores one point. The winner gets a trophy and their country’s anthem. The three IVAN drivers share a victory cue. If nobody finishes within 100 seconds, you keep your remaining nitros but earn no cash or points.

Press **Enter**, **Space** or click to skip one timed screen. In the Speed Shop, select a part with the **arrow keys** and buy with **Enter** or **Space**, or click a part to buy it. Each purchase takes effect immediately for the next grid.

| Part | Price | Effect |
| --- | ---: | --- |
| Nitro | $10,000 | One additional boost, up to 99 |
| Accel | $80,000 | Reach cruising speed faster |
| Tires | $40,000 | Slide less as you turn |
| T. Spd | $100,000 | Increase the engine speed limit |
| Shks. | $60,000 | Reduce lift on jumps |

Each permanent part has six levels. Reloading the page clears your driver and session.

## Controls and shortcuts

| Key | Action |
| --- | --- |
| W or ↑ | Accelerate |
| A / D or ← / → | Steer relative to the truck’s nose |
| Space | Use one nitro per press. Tap again to stack boosts. |
| R | Restart the current race with its starting inventory and discard this attempt’s pickups. |
| L or Level Select | Browse tracks without losing the current race. |
| Esc | Pause or resume the entire race |
| F | Toggle physics and collision diagnostics |
| I or info icon | Open or close About. |
| J or music note | Open or close the soundtrack player. |
| M or speaker icon | Toggle sound. |

During name entry, letter keys type your name. The About, Music and sound buttons still work. Opening About or Music pauses the game and its audio. Closing either returns you to the same spot, including a manual pause.

Losing focus clears held keys. Hiding the tab freezes the opening, race and sound. Press Space again after launch to boost if you held it on the grid. In diagnostics, the cyan outlines show how far your truck’s **center** can travel.

## Original NES soundtrack

Press **J** or click the music note to browse nine themes and ten jingles. Choose a track to listen, seek on the waveform, repeat a track or download its WAV. The volume slider adjusts preview playback. Mute applies across the game and player. Press **Esc**, **J** or **Back to game** to return. Listening to another track leaves the race soundtrack unchanged.

The remaster uses NES music for all 24 courses. The eight shared tracks keep their matching themes, and the eight additional courses reuse those themes. The game plays NES menu and racing effects over a synthesized truck motor. You hear your own skids, nitros, landings and collisions, plus the starting signal and any truck’s cash or nitro pickup. The original final-lap bell sounds when you enter lap 4.

## Build and test

| Command | What it does |
| --- | --- |
| `npm test` | Checks setup, track selection, driving, grid timing, CPU recovery, contacts, lap scoring, race results, pickups and upgrades. Replays three consecutive solo circuits of NES Fandango through 13 checkpoints each. |
| `npm run test:browser` | Checks loading, audio, About, setup, all 24 courses, race results, upgrades and the solo replay in Chrome via Playwright. Saves 4:3 and 16:9 captures in `artifacts/`. |
| `npm run build` | Type-checks the project and builds into `dist/`. |
| `npm run preview` | Serves the production build locally. |
| `npm run extract` | Validates both cartridges and generates course backgrounds, course and truck tables, music and effect catalogs and 48 kHz mono WAVs in `src/generated/`. |

The browser suite needs an installed copy of Chrome and a running `npm run dev` server. If Vite picks a different port, use its loopback URL, for example `GAME_URL=http://127.0.0.1:5174/ npm run test:browser`.

Development, build and test commands run extraction automatically. Local Node scripts read the cartridges. Vite serves the game from `src/` and blocks ROM and MOV requests. The reference recording and screenshot are optional. The browser build includes the course artwork, music and effects it needs to play. Keep the cartridges, generated files, builds and QA captures out of Git.

## Driving physics

The simulation runs at 60 fixed ticks per second. It uses 8.8 fixed-point displacement, a 192-unit steering circle and 24 stepped directions. The nose can turn before the direction of travel catches up. From rest, the stock truck takes 16 ticks to move for the first time.

Both sets of tracks use the same NES-based truck handling. SNES courses use their cartridge’s height data, with slopes adapted to the NES jump model. The original timing and counter phases remain approximate. Wall contacts use sliding and a corner fallback to prevent sticking. Boosting during crash recovery avoids a counter underflow that could lock steering for about four seconds. The renderer smooths the dirt surface and truck pose between the original height samples.

Track limits follow the painted barriers more closely at divider tips, jumps and pickup approaches. Press **F** to see how far the truck’s center can travel. The gap between the cyan line and a wall leaves space for the truck. The line can dip over water or rise over a crest as the ground height changes.

## Working on the game

Start with the [developer guide](docs/game.md) for the code map, physics quirks, cartridge reference and three-circuit replay results. [AGENTS.md](AGENTS.md) gives coding agents a short checklist for this repository.
