# Working on Offroad Remastered

Start with `git status --short --branch`. See [README.md](README.md) for setup and controls, [docs/game.md](docs/game.md) for the code map, physics quirks, ROM offsets and replay baseline, and [docs/fandango.png](docs/fandango.png) for the original track view.

Offroad Remastered is the game. Fandango is the first track and the name of its music cue. Keep course names separate from the game title as more tracks are added. The priorities are the original truck's handling, a readable miniature stadium and immediate play.

## Local inputs

- Use Node 26 and npm. Run `npm ci` in a fresh checkout. The ignored ROM, reference screenshot and dependencies do not follow a new clone or worktree.
- Keep the user's `.nes` file and `stage-1-screenshot.png` unchanged and local. The screenshot is optional visual reference. See the README for the exact ROM filename.
- Extract data locally with `npm run extract`. Edit the readers in `scripts/`, never the generated JSON. Keep Vite rooted at `src/` and preserve its ROM access checks. Keep generated tables, dependencies, builds and QA captures out of Git.

## Editing and checking changes

- Keep `src/physics.ts` deterministic and independent of Three.js, the DOM and frame time. Use `src/track.ts` for shared track geometry. Keep visual smoothing and particle randomness in the renderer.
- After code changes run `npm test` and `npm run build`. For input, physics, rendering or server changes, also run `npm run test:browser` against this checkout's running `npm run dev` server. Use the printed loopback URL in `GAME_URL` if the port differs from 5173.
- Inspect the 4:3 and 16:9 captures in `artifacts/` after visual changes. Check the whole course, pink truck, jump shadow and HUD. Press F to see the truck center and collision limits.
- If a replay breaks, locate the first changed tick before editing the recording. Explain intentional handling changes and retain meaningful regression coverage.
- Update the README when setup or controls change. Keep implementation details and new fidelity findings in `docs/game.md`.
