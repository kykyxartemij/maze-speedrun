import type { DeathCause, Grid, LevelDef, Maze, Run, Vec } from '@/models/game.models';
import {
  DEFAULT_GHOST_SPEED,
  DEFAULT_HUNTER_SPEED,
  GHOST_RADIUS,
  HUNTER_RADIUS,
  PLAYER_ACCEL_TILES,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  PLAYER_START_SPEED,
} from './constants';
import {
  createGhosts,
  getGhostMode,
  getGhostPos,
  isGhostAwake,
  reverseGhost,
  stepGhosts,
} from './ghosts';
import { getTileAt, getTileCenter, isInTile } from './maze';
import { getDistance, moveCircle, moveToward, normalize } from './physics';
import { getSawPositions } from './saws';
import { isTouchingSpikes } from './spikes';
import { applyTriggers } from './traps';

const HEAD_START_STEP_MS = 50;

/** Timer, hunter, ghosts and saws all wait for the first movement. */
export function createRun(maze: Maze, level: LevelDef): Run {
  let run: Run = {
    status: 'ready',
    deathCause: null,
    pos: getTileCenter(maze.start),
    facing: { x: 0, y: 0 },
    stride: 0,
    hunter:
      maze.hunter && !level.traps?.some((t) => t.effect === 'spawnHunter')
        ? getTileCenter(maze.hunter)
        : null,
    ghosts: createGhosts(maze),
    ghostMode: 'scatter',
    tiles: maze.tiles,
    exit: maze.exit,
    reversed: false,
    fired: [],
    pending: [],
    sawsSince: (level.saws ?? []).map(() => null),
    startedAt: null,
    finishedAt: null,
  };
  for (let ms = 0; ms < (level.ghostHeadStartMs ?? 0); ms += HEAD_START_STEP_MS) {
    run = stepRunGhosts(maze, maze, level, run, HEAD_START_STEP_MS / 1000, ms);
  }
  return run;
}

export const isRunOver = (run: Run) => run.status === 'won' || run.status === 'dead';

const startSaws = (level: LevelDef, run: Run, now: number) =>
  (level.saws ?? []).map((saw, i) => run.sawsSince[i] ?? (saw.trigger ? null : now));

function getDeathCause(grid: Grid, level: LevelDef, run: Run, now: number): DeathCause | null {
  const { pos } = run;
  if (isTouchingSpikes(grid, pos, PLAYER_RADIUS)) return 'pit';
  if (run.hunter && getDistance(run.hunter, pos) < PLAYER_RADIUS + HUNTER_RADIUS) return 'hunter';
  const defs = level.ghosts ?? [];
  const ghostHit = run.ghosts.some(
    (g, i) =>
      isGhostAwake(defs[i], run.fired) &&
      getDistance(getGhostPos(g), pos) < PLAYER_RADIUS + GHOST_RADIUS
  );
  if (ghostHit) {
    return 'ghost';
  }
  const saws = level.saws ?? [];
  const sawHit = getSawPositions(saws, run.sawsSince, now).some(
    (p, i) => p && getDistance(p, pos) < PLAYER_RADIUS + saws[i].radius
  );
  return sawHit ? 'saw' : null;
}

function stepRunGhosts(
  maze: Maze,
  grid: Grid,
  level: LevelDef,
  run: Run,
  dt: number,
  elapsedMs: number
): Run {
  if (!run.ghosts.length) return run;
  const mode = getGhostMode(elapsedMs);
  const ghosts = mode === run.ghostMode ? run.ghosts : run.ghosts.map(reverseGhost);
  return {
    ...run,
    ghostMode: mode,
    ghosts: stepGhosts({
      maze,
      grid,
      defs: level.ghosts ?? [],
      ghosts,
      player: run.pos,
      facing: run.facing,
      mode,
      elapsedMs,
      speed: level.ghostSpeed ?? DEFAULT_GHOST_SPEED,
      dt,
      fired: run.fired,
      exit: run.exit,
    }),
  };
}

/** One frame; dt in seconds. Same object back while waiting for the first move. */
export function stepRun(
  maze: Maze,
  level: LevelDef,
  run: Run,
  input: Vec,
  dt: number,
  now: number
): Run {
  if (isRunOver(run)) return run;
  const moving = input.x !== 0 || input.y !== 0;
  if (run.status === 'ready' && !moving) return run;

  const grid = { ...maze, tiles: run.tiles };
  const accel = Math.min(run.stride / PLAYER_ACCEL_TILES, 1);
  const step = PLAYER_SPEED * (PLAYER_START_SPEED + (1 - PLAYER_START_SPEED) * accel) * dt;
  const dir = { x: run.reversed ? -input.x : input.x, y: input.y };
  const pos = moving
    ? moveCircle(grid, run.pos, PLAYER_RADIUS, { x: dir.x * step, y: dir.y * step })
    : run.pos;

  const moved = applyTriggers(
    maze,
    level,
    stepRunGhosts(
      maze,
      grid,
      level,
      {
        ...run,
        pos,
        facing: moving ? normalize(dir) : run.facing,
        stride: moving ? run.stride + getDistance(run.pos, pos) : 0,
        hunter:
          run.hunter &&
          moveToward(run.hunter, pos, (level.hunterSpeed ?? DEFAULT_HUNTER_SPEED) * dt),
        startedAt: run.startedAt ?? now,
        sawsSince: startSaws(level, run, now),
      },
      dt,
      now - (run.startedAt ?? now) + (level.ghostHeadStartMs ?? 0)
    ),
    now
  );

  const deathCause = getDeathCause({ ...maze, tiles: moved.tiles }, level, moved, now);
  const won = !deathCause && isInTile(pos, moved.exit);
  return {
    ...moved,
    deathCause,
    status: deathCause ? 'dead' : won ? 'won' : 'running',
    finishedAt: deathCause || won ? now : null,
  };
}
