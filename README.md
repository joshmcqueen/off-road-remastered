# Fandango Remastered

Drive the pink #1 trophy truck around Fandango, the opening track of *Ivan “Ironman” Stewart’s Super Off Road*. This solo, untimed recreation uses TypeScript, Three.js and Vite. The elevated camera keeps the whole stadium in view as you drift through hairpins, jump the dirt banks and spend your 25 nitros.

![The pink truck on Fandango’s starting grid, with the full dirt circuit and striped retaining walls in view](docs/fandango.png)

## Run locally

You’ll need Node.js 26, npm, a browser with WebGL 2 and your own copy of the USA NES cartridge image. The repository excludes the ROM and extracted tables.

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

3. Run `npm run dev` and open the local address printed by Vite, usually [127.0.0.1:5173](http://127.0.0.1:5173/).

The truck starts facing left. Hold **W** across the checkered stripe, then steer **right** as you approach the bottom-left hairpin. Release the throttle to coast into tight turns.

## Controls

| Key | Action |
| --- | --- |
| W or ↑ | Accelerate |
| A / D or ← / → | Steer relative to the truck’s nose |
| Space | Use one nitro per press. Tap again to stack boosts. |
| R | Reset to the grid with 25 nitros |
| Esc | Pause or resume |
| F3 | Toggle physics and collision diagnostics. On some Macs use Fn + F3. |

Losing focus clears held keys. In diagnostics, the cyan outlines show how far the truck’s **center** can travel. The visible walls sit six course units farther out to allow for its width.

## Build and test

| Command | What it does |
| --- | --- |
| `npm test` | Checks controls, fixed-step motion, steering, boosts, jumps and collisions. Replays three consecutive circuits through 13 checkpoints each. |
| `npm run test:browser` | Drives the game in Chrome using Playwright and saves screenshots to `artifacts/`. Start the dev server first and set `GAME_URL` if it uses a different loopback port. |
| `npm run build` | Type-checks the project and builds into `dist/`. |
| `npm run preview` | Serves the production build locally. |
| `npm run extract` | Validates the cartridge header, mapper, size and SHA-256, then writes the course and truck tables to `src/generated/tables.json`. |

Development, build and test commands run extraction automatically. Only the local Node script reads the cartridge. Vite serves the game from `src/` and blocks ROM requests.

## Driving physics

The simulation runs at 60 fixed ticks per second. It uses 8.8 fixed-point displacement, a 192-unit steering circle and 24 stepped directions. The nose can turn before the direction of travel catches up. From rest, the stock truck takes 16 ticks to move for the first time.

The reconstruction uses cartridge tables for terrain, traction, jumps and impacts. The original timing and counter phases remain approximate. Wall contacts use sliding and a corner fallback to prevent sticking. Boosting during crash recovery avoids a counter underflow that could lock steering for about four seconds. The renderer smooths the dirt surface and truck pose between the original height samples.

## Working on the game

Start with the [developer guide](docs/game.md) for the code map, physics quirks, cartridge reference and three-circuit replay results. [AGENTS.md](AGENTS.md) gives coding agents a short checklist for this repository.
