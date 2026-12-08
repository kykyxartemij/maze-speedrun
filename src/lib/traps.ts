import type { Direction, LevelDef, Maze, Run, Tile, TrapDef, Vec } from '@/models/game.models';
import { getTileCenter, getTileIndex } from './maze';

type Pending = Run['pending'][number];

// ==== Helpers ====

const TILE_BY_EFFECT: Partial<Record<TrapDef['effect'], Tile>> = {
  collapse: 'pit',
  reveal: 'floor',
  block: 'wall',
};

// Lines a wave reaches first get the lowest key.
const WAVE_ORDER: Record<Direction, (t: Vec) => number> = {
  left: (t) => -t.x,
  right: (t) => t.x,
  up: (t) => -t.y,
  down: (t) => t.y,
};

function getTaggedTiles(maze: Maze, chars: string): Vec[] {
  const found: Vec[] = [];
  maze.tags.forEach((tag, i) => {
    if (tag && chars.includes(tag))
      found.push({ x: i % maze.width, y: Math.floor(i / maze.width) });
  });
  return found;
}

function getWaveLines(maze: Maze, trap: TrapDef): Vec[][] {
  const targets = trap.target ? getTaggedTiles(maze, trap.target) : [];
  if (!trap.wave) return [targets];
  const order = WAVE_ORDER[trap.wave.direction];
  const lines = new Map<number, Vec[]>();
  for (const t of targets) lines.set(order(t), [...(lines.get(order(t)) ?? []), t]);
  return [...lines.keys()].sort((a, b) => a - b).map((k) => lines.get(k) ?? []);
}

function getTrapTiles(maze: Maze, trap: TrapDef, step: number): Vec[] {
  if (!trap.target) return [];
  return getWaveLines(maze, trap)[step] ?? [];
}

function applyTrap(
  maze: Maze,
  level: LevelDef,
  run: Run,
  trap: TrapDef,
  now: number,
  step = 0
): Run {
  const tile = TILE_BY_EFFECT[trap.effect];
  if (tile && trap.target) {
    const tiles = [...run.tiles];
    for (const t of getTrapTiles(maze, trap, step)) tiles[getTileIndex(maze, t.x, t.y)] = tile;
    return { ...run, tiles };
  }
  switch (trap.effect) {
    case 'reverseControls':
      return { ...run, reversed: !run.reversed };
    case 'moveExit': {
      const [exit] = trap.target ? getTaggedTiles(maze, trap.target) : [];
      return exit ? { ...run, exit } : run;
    }
    case 'spawnHunter':
      return maze.hunter && !run.hunter ? { ...run, hunter: getTileCenter(maze.hunter) } : run;
    case 'despawnHunter':
      return { ...run, hunter: null };
    case 'startSaws':
      return {
        ...run,
        sawsSince: (level.saws ?? []).map((saw, i) =>
          saw.trigger === trap.trigger && run.sawsSince[i] === null ? now : run.sawsSince[i]
        ),
      };
    default:
      return run;
  }
}

// ==== Triggers ====

function applyDueTraps(maze: Maze, level: LevelDef, run: Run, now: number): Run {
  const due = run.pending.filter((p) => p.at <= now);
  if (!due.length) return run;
  const traps = level.traps ?? [];
  const waiting = { ...run, pending: run.pending.filter((p) => p.at > now) };
  return due.reduce((r, p) => {
    const trap = traps[p.trap];
    const step = p.step ?? 0;
    const applied = applyTrap(maze, level, r, trap, now, step);
    const hasNextLine = trap.wave && step + 1 < getWaveLines(maze, trap).length;
    if (!hasNextLine) return applied;
    const next: Pending = { trap: p.trap, at: p.at + (trap.wave?.stepMs ?? 0), step: step + 1 };
    return { ...applied, pending: [...applied.pending, next] };
  }, waiting);
}

/** Fires (or queues, with delayMs / wave) every trap whose trigger tile the player stands on, once per char. */
export function applyTriggers(maze: Maze, level: LevelDef, run: Run, now: number): Run {
  const ch = maze.tags[getTileIndex(maze, Math.floor(run.pos.x), Math.floor(run.pos.y))];
  const traps = level.traps ?? [];
  if (run.fired.includes(ch) || !traps.some((t) => t.trigger === ch)) {
    return applyDueTraps(maze, level, run, now);
  }

  let next: Run = { ...run, fired: [...run.fired, ch] };
  traps.forEach((trap, i) => {
    if (trap.trigger !== ch) return;
    next =
      trap.delayMs || trap.wave
        ? { ...next, pending: [...next.pending, { trap: i, at: now + (trap.delayMs ?? 0) }] }
        : applyTrap(maze, level, next, trap, now);
  });
  return applyDueTraps(maze, level, next, now);
}
