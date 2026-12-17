# Offroad Remastered

Take the pink #1 trophy truck from Ironman’s Speed Shop to the starting grid at **Fandango**. Race three CPU drivers through the hairpins and over the dirt banks. Each race lasts four laps. Choose **Level Select** to keep upgrading your truck between races.

## Tracks

Fandango is the first track in *Ivan “Ironman” Stewart’s Super Off Road* and the only playable course in Offroad Remastered today. The goal is to bring all eight original tracks to the game.

## Run locally

You’ll need Node.js 26, npm, a browser with WebGL 2 and your own copy of the USA NES cartridge image. The repository excludes the ROM, extracted tables and rendered audio.

1. Clone the project and install the locked dependencies.

   ```sh
   git clone https://github.com/joshmcqueen/off-road-remastered.git
   cd off-road-remastered
   npm ci
   ```

2. Place the unmodified cartridge image beside `package.json` with this exact filename.

   ```text
   Ivan 'Ironman' Stewart's Super Off Road (USA).nes
   ```

3. Run `npm run dev` and open the local address printed by Vite, usually [127.0.0.1:5173](http://127.0.0.1:5173/). The first run renders 19 pieces of music and 12 sound effects locally. Subsequent runs reuse the verified WAVs.

## From the title to the grid

1. Watch the opening credits and title, or press **Enter**, **Space** or click to skip one screen at a time. The first key press or click enables browser audio.
2. Confirm **1 Player** with **Enter**, **Space** or a click. The other player counts are unavailable.
3. Type **one to four letters** (A–Z) in the red bay and press **Enter** to finish. You can also click the letters or use the arrow keys and **Enter** to select them. **FINISH** becomes available after the first letter. **Backspace** or the on-screen back arrow deletes a letter.
4. Pick a country with the arrows and **Enter** or **Space**, or click its flag or name. **Esc** steps back through setup and keeps your edits.
5. Choose a mode with the arrows and **Enter** or **Space**, or click a garage sign.
6. Once the grid appears, hold **W**. The starter releases the trucks after 1.5 seconds. Drive left across the checkered stripe, then steer **right** as you approach the bottom-left hairpin. Release the throttle to coast into tight turns.

The scoreboard shows each truck’s lap above its remaining nitros, from pink to yellow, purple and silver. The clock shows minutes, seconds and hundredths (`M:SS.00`). Complete the circuit in order and cross the stripe again to advance to lap 2. The bell signals your fourth lap. The first truck to finish that lap ends the race for everyone.

## Game modes

- **Original Game** starts with qualifying and plays the available courses in order. Finishing Fandango currently ends the run, even if a rival wins. After the total points card you return to Game Mode. A timeout sends you to the Speed Shop to retry the same course.
- **Level Select** shows a miniature of the track. Press **Enter** or click the track to race immediately. After each race, spend your winnings in the Speed Shop and choose **Level Select** again. You keep cash, nitros and upgrades. Points cover one race and difficulty stays at the first-race setting.
- **Custom Tracks** opens a separate list for player-made courses. It's empty for now.

After setup, press **L** to browse tracks. You can also click **Level Select** while driving, paused or shopping. **Esc** or **Back** returns to the same spot, including a paused race. Choosing a track starts a fresh free-play race, ending any Original Game run. You keep the truck and cash from the last shop and discard pickups from an unfinished race.

To start over with the same name and country, open Level Select during a run and choose **Game Mode** followed by **End Run**. This resets your truck, cash and points.

## From the podium to the next race

Watch for cash bags and blue nitro bottles at eight spots around Fandango. Any truck can collect them. Stay low to pick one up. Successive bags are worth $10,000 to $50,000, and bottles add one to nine boosts. The HUD shows your cash collected this race.

First through fourth pay **$150,000, $100,000, $80,000 and $70,000** respectively. Your pickups add to your prize, and each $1,000 earned scores one point. The winner gets a trophy and their country's anthem. The three IVAN drivers share their own victory cue. If nobody finishes within 100 seconds, the race times out without cash or points.

Press **Enter**, **Space** or click to skip one timed screen. In the Speed Shop, select a part with the **arrow keys** and buy with **Enter** or **Space**, or click a part to buy it. Each purchase takes effect immediately for the next grid.

| Part | Price | Effect |
| --- | ---: | --- |
| Nitro | $10,000 | One additional boost, up to 99 |
| Accel | $80,000 | Reach cruising speed faster |
| Tires | $40,000 | Slide less as you turn |
| T. Spd | $100,000 | Increase the engine speed limit |
| Shks. | $60,000 | Reduce lift on jumps |

Each permanent part has six levels. Reloading the page clears your driver and session.

## Driving controls

| Key | Action |
| --- | --- |
| W or ↑ | Accelerate |
| A / D or ← / → | Steer relative to the truck’s nose |
| Space | Use one nitro per press. Tap again to stack boosts. |
| R | Restart the current race with its starting inventory and discard this attempt’s pickups. |
| L or Level Select | Browse tracks without losing the current race. During name entry, L types a letter. |
| Esc | Pause or resume the entire race |
| F | Toggle physics and collision diagnostics |
| J or Music button | Open the soundtrack player. During name entry, J types a letter and the music note still works. |
| M or speaker icon | Toggle sound. During name entry, M types a letter and the icon still works. |

Losing focus clears held keys. Hiding the tab freezes the opening, race and sound. Press Space again after launch to boost if you held it on the grid. In diagnostics, the cyan outlines show how far your truck’s **center** can travel. The visible walls sit six course units farther out to allow for its width.

## Original NES soundtrack

Press **J** or click the music note next to the speaker at any time. The game and its audio pause while you browse nine themes and ten jingles. Choose a track to listen, seek on the waveform, repeat a track or download its WAV. The volume slider adjusts preview playback. Mute applies across the game and player.

Press **Esc**, **J** or **Back to game** to return to the same spot in the game and its music. If you were already paused, the game stays paused. Listening to another track leaves the race soundtrack unchanged.

The game plays NES menu and racing effects over a synthesized truck motor. You hear your own skids, nitros, landings and collisions, plus the starting signal and any truck’s cash or nitro pickup. The original final-lap bell sounds when you enter lap 4.

## Build and test

| Command | What it does |
| --- | --- |
| `npm test` | Checks setup, game modes, driving, grid timing, CPU recovery, contacts, lap scoring, race results, pickups and upgrades. Replays three consecutive solo circuits through 13 checkpoints each. |
| `npm run test:browser` | Drives the opening, race and solo regression in installed Chrome via Playwright. Saves 4:3 and 16:9 captures in `artifacts/`. Start the dev server first and set `GAME_URL` to its loopback URL if the port differs from 5173. |
| `npm run build` | Type-checks the project and builds into `dist/`. |
| `npm run preview` | Serves the production build locally. |
| `npm run extract` | Validates the cartridge and generates the course and truck tables, music and effect catalogs and 48 kHz mono WAVs in `src/generated/`. |

Development, build and test commands run extraction automatically. Only the local Node script reads the cartridge. Vite serves the game from `src/` and blocks ROM and MOV requests. The reference recording and screenshot are optional local materials. Keep the local build private because it includes the rendered music and effects.

## Driving physics

The simulation runs at 60 fixed ticks per second. It uses 8.8 fixed-point displacement, a 192-unit steering circle and 24 stepped directions. The nose can turn before the direction of travel catches up. From rest, the stock truck takes 16 ticks to move for the first time.

The reconstruction uses cartridge tables for terrain, traction, jumps and impacts. The original timing and counter phases remain approximate. Wall contacts use sliding and a corner fallback to prevent sticking. Boosting during crash recovery avoids a counter underflow that could lock steering for about four seconds. The renderer smooths the dirt surface and truck pose between the original height samples.

## Working on the game

Start with the [developer guide](docs/game.md) for the code map, physics quirks, cartridge reference and three-circuit replay results. [AGENTS.md](AGENTS.md) gives coding agents a short checklist for this repository.
