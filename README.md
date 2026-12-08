# OrangeBallMaze

Find the exit as fast as you can. Next.js + React, exported as static files so it runs on itch.io.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
```

Before commit: `npm run typecheck`, `npm run lint`, `npm run format`.

## Controls

| Key         | Action                           |
| ----------- | -------------------------------- |
| Arrows/WASD | Move (hold to keep moving)       |
| R           | Restart                          |
| Esc         | Menu                             |
| Enter       | Next level / restart after death |
| Ctrl+Enter  | Skip level (testing)             |

## Structure

| Folder           | What                                                |
| ---------------- | --------------------------------------------------- |
| `src/app`        | Next routes, just render a page                     |
| `src/page/game`  | Screens: menu, campaign, endless, level, overlays   |
| `src/components` | Maze canvas, timer; `ui/` = Art kit (from Direance) |
| `src/audio`      | Sound effects made with Web Audio (no files)        |
| `src/hooks`      | Keys, frame loop, best times, endless, seed hash    |
| `src/lib`        | Game logic, no React                                |
| `src/lib/levels` | One file per level, `index.ts` = order              |
| `src/workers`    | Endless level generation off the main thread        |
| `src/models`     | Types                                               |

## Code rules

- `lib` has no React, DOM or `Date.now()`: time comes in as `now` / `dt`.
- `Run` is immutable. Each step returns a new object.
- Tiles and seconds in logic, ms for timestamps (`...Ms`, `...At`), pixels only in `MazeCanvas`.
- Tunables go in `lib/constants.ts` or the file's `// ==== Constants ====` block.
- `parseLevel` throws on a broken level, so it never starts.
- Level `id` is a stable slug, not the slot number (best times are saved by id).

## Making a level

Add a file in `src/lib/levels/` and put it in `LEVEL_SLOTS` (`index.ts`).

| Char | Meaning | Char | Meaning                     |
| ---- | ------- | ---- | --------------------------- |
| `#`  | wall    | `^`  | spikes                      |
| `.`  | floor   | `:`  | ledge spikes (squeeze past) |
| `S`  | start   | `~`  | fake spikes (safe)          |
| `E`  | exit    | `%`  | fake wall (walk through)    |
| `H`  | hunter  | `&`  | invisible wall              |
| `G`  | ghost   | `=`  | ghost-house gate            |

Rules:

- All rows same length, one `S`, one `E`, wall around the edge.
- The final exit must be a dead end.
- Spikes only kill near the wall they grow from, so a 2-wide spiked gap has a safe middle.

### Hunter

Walks through walls toward the player. Speed: `hunterSpeed` (tiles/s).

### Ghosts

Each `G` needs an entry in `ghosts` (`kind`, `releaseMs`). Speed: `ghostSpeed`.

| Kind       | Chases                                  |
| ---------- | --------------------------------------- |
| `chaser`   | the player                              |
| `ambusher` | 4 tiles ahead of the player             |
| `flanker`  | mirror of the chaser around the player  |
| `grey`     | the player when far, otherwise the exit |

Optional:

- `territory`: tiles the ghost can't leave (shown as stripes).
- `wakeOn`: ghost sleeps until a trigger fires.
- `grows`: territory gets bigger when a trigger fires.

Area behavior numbers are in `src/lib/ghosts.ts`.

### Traps

Declared in the level's `traps` (example: `trustIssues.ts`). A digit is a trigger tile, a lowercase letter is a target. Fires once when the player steps on it (or `delayMs` later).

| Effect            | What happens                 |
| ----------------- | ---------------------------- |
| `collapse`        | targets become pits          |
| `reveal`          | targets open from walls      |
| `block`           | targets become walls         |
| `reverseControls` | left/right swap              |
| `moveExit`        | exit jumps to target         |
| `startSaws`       | saws with this trigger start |
| `spawnHunter`     | hunter appears               |
| `despawnHunter`   | hunter disappears            |

`wave: { direction, stepMs }` makes `collapse` / `reveal` / `block` sweep line by line.

### Saws

`saws` move back and forth on a `path` (`x.5` = tile center). Without `trigger` they start on the first move.

Yellow exit = fake, green = real. `labels` draw text on the map.

## Endless mode

Generated levels, harder each time. Death restarts the current level. Seed and level are in the URL hash (`/#647424/13`), so a link opens that exact level.

- Hazards unlock by depth: spikes 1, fake exits 2, saws 3, hunter 5, ghosts 6.
- Maps grow from 25×17 up to 41×25.
- Every level is played by a bot first (`lib/bot.ts`). Only levels the bot finishes reach the player.
- All tuning numbers: `src/lib/generator/rules.ts`.

| File                        | Does                                               |
| --------------------------- | -------------------------------------------------- |
| `lib/levelGenerator.ts`     | `generateLevel(seed, depth)` pipeline              |
| `lib/generator/`            | carving, layout, spikes, saws, twists, ghost areas |
| `lib/endless.ts`            | retries until the bot wins                         |
| `workers/endless.worker.ts` | runs it in the background                          |

## Publish to itch.io

```bash
npm run build    # files in out/
npm run preview  # test locally
```

Build uses webpack (Turbopack breaks the worker).

Zip the **contents** of `out/`, upload as an HTML game, tick "played in the browser".
