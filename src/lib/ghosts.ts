import type {
  GhostDef,
  GhostKind,
  GhostMode,
  GhostRun,
  Grid,
  Maze,
  Vec,
} from '@/models/game.models';
import { isTunnelArea } from './areaShape';
import { getNeighborTiles, getTileCenter, getTileIndex, isBlockedForGhost } from './maze';

// ==== Constants ====

// Classic arcade rhythm, shortened: short scatter breaks between long chases.
const MODE_SCHEDULE: { mode: GhostMode; ms: number }[] = [
  { mode: 'scatter', ms: 4000 },
  { mode: 'chase', ms: 15000 },
  { mode: 'scatter', ms: 4000 },
  { mode: 'chase', ms: Infinity },
];

const AMBUSH_AHEAD = 4;
const FLANK_AHEAD = 2;
// Grey closer than this stops chasing and keeps goal: heads for the exit, real or fake.
const GREY_KEEPER_DISTANCE = 8;

// ==== Area rules ====

// Ghost with an area, by where the player is: on it hunt (own kind's chase), within NEAR_STEPS
// free steps wander its area, farther roam and turn toward the player at each fork.
type AreaRule = 'hunt' | 'wander' | 'roam';
const NEAR_STEPS = 4;
// Wandering ghost picks a new spot of its area this often.
const PATROL_MS = 3000;
// Any area ghost standing on one tile this long is walked to another tile of its area, by force.
const STUCK_MS = 1000;

// ==== Helpers ====

const toTile = (pos: Vec): Vec => ({ x: Math.floor(pos.x), y: Math.floor(pos.y) });
const isSameTile = (a: Vec, b: Vec) => a.x === b.x && a.y === b.y;
const distSq = (a: Vec, b: Vec) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export function getGhostMode(elapsedMs: number): GhostMode {
  let left = elapsedMs;
  for (const step of MODE_SCHEDULE) {
    if (left < step.ms) return step.mode;
    left -= step.ms;
  }
  return 'chase';
}

/** Scatter targets sit just outside a maze corner, one per kind. */
function getScatterTarget(kind: GhostKind, maze: Maze): Vec {
  const right = maze.width;
  const bottom = maze.height;
  const corners: Record<GhostKind, Vec> = {
    chaser: { x: right, y: -1 },
    ambusher: { x: -1, y: -1 },
    flanker: { x: right, y: bottom },
    grey: { x: -1, y: bottom },
  };
  return corners[kind];
}

function getChaseTarget(kind: GhostKind, player: Vec, facing: Vec, chaserTile: Vec): Vec {
  const p = toTile(player);
  switch (kind) {
    case 'chaser':
      return p;
    case 'ambusher':
      return {
        x: p.x + Math.round(facing.x * AMBUSH_AHEAD),
        y: p.y + Math.round(facing.y * AMBUSH_AHEAD),
      };
    case 'flanker': {
      const pivot = {
        x: p.x + Math.round(facing.x * FLANK_AHEAD),
        y: p.y + Math.round(facing.y * FLANK_AHEAD),
      };
      return { x: 2 * pivot.x - chaserTile.x, y: 2 * pivot.y - chaserTile.y };
    }
    case 'grey':
      return p;
  }
}

// Deterministic so patrol replays the same for the same run.
function hash(a: number, b: number): number {
  const h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  return (h ^ (h >>> 15)) >>> 0;
}

function getPatrolTarget(
  maze: Maze,
  area: Set<number>,
  ghostIndex: number,
  elapsedMs: number
): Vec {
  const tiles = [...area];
  const index = tiles[hash(ghostIndex, Math.floor(elapsedMs / PATROL_MS)) % tiles.length];
  return { x: index % maze.width, y: Math.floor(index / maze.width) };
}

const isWalkable = (grid: Grid, t: Vec) => !isBlockedForGhost(grid, t.x, t.y, false);
// Ghosts float over spikes; the player's distances count only tiles they can walk.
const isFreeForPlayer = (grid: Grid, t: Vec) =>
  isWalkable(grid, t) && grid.tiles[getTileIndex(grid, t.x, t.y)] !== 'pit';

// Area sets are fixed per maze, so their entrances are worked out once. null = tunnel, never guarded.
const entrancesByArea = new WeakMap<Set<number>, Vec[] | null>();

/** Area tiles with a walkable way out; null for a tunnel, where a guard would plug the only way. */
function getEntrances(grid: Grid, area: Set<number>): Vec[] | null {
  if (entrancesByArea.has(area)) return entrancesByArea.get(area)!;
  const inArea = (t: Vec) => isWalkable(grid, t) && area.has(getTileIndex(grid, t.x, t.y));
  const tiles = [...area]
    .map((k) => ({ x: k % grid.width, y: Math.floor(k / grid.width) }))
    .filter(inArea);
  const entrances = isTunnelArea(tiles, (x, y) => inArea({ x, y }))
    ? null
    : tiles.filter((t) => getNeighborTiles(t).some((n) => isWalkable(grid, n) && !inArea(n)));
  entrancesByArea.set(area, entrances);
  return entrances;
}

function getWalkDistances(grid: Grid, from: Vec): Map<number, number> {
  const dist = new Map([[getTileIndex(grid, from.x, from.y), 0]]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift()!;
    const d = dist.get(getTileIndex(grid, p.x, p.y))!;
    for (const n of getNeighborTiles(p)) {
      const k = getTileIndex(grid, n.x, n.y);
      if (dist.has(k) || !isFreeForPlayer(grid, n)) continue;
      dist.set(k, d + 1);
      queue.push(n);
    }
  }
  return dist;
}

function isNearArea(grid: Grid, from: Vec, area: Set<number>): boolean {
  const dist = new Map([[getTileIndex(grid, from.x, from.y), 0]]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift()!;
    const d = dist.get(getTileIndex(grid, p.x, p.y))!;
    if (area.has(getTileIndex(grid, p.x, p.y))) return true;
    if (d === NEAR_STEPS) continue;
    for (const n of getNeighborTiles(p)) {
      const k = getTileIndex(grid, n.x, n.y);
      if (dist.has(k) || !isFreeForPlayer(grid, n)) continue;
      dist.set(k, d + 1);
      queue.push(n);
    }
  }
  return false;
}

function getAreaRule(grid: Grid, playerTile: Vec, area: Set<number>): AreaRule {
  if (area.has(getTileIndex(grid, playerTile.x, playerTile.y))) return 'hunt';
  return isNearArea(grid, playerTile, area) ? 'wander' : 'roam';
}

/** A spot of the area other than where the ghost stands. */
function getUnstickTarget(maze: Maze, area: Set<number>, at: Vec, i: number, elapsedMs: number) {
  const next = getPatrolTarget(maze, area, i, elapsedMs + PATROL_MS);
  return isSameTile(next, at) ? getPatrolTarget(maze, area, i, elapsedMs + 2 * PATROL_MS) : next;
}

/** Area tile closest to a spot outside it (straight line). */
function getNearestAreaTile(grid: Grid, area: Set<number>, spot: Vec): Vec {
  let best: Vec | null = null;
  for (const k of area) {
    const t = { x: k % grid.width, y: Math.floor(k / grid.width) };
    if (isWalkable(grid, t) && (!best || distSq(t, spot) < distSq(best, spot))) best = t;
  }
  return best ?? spot;
}

/** Area entrance the player reaches first; null if none is reachable. */
function getGuardTarget(grid: Grid, entrances: Vec[], playerDist: Map<number, number>): Vec | null {
  let best: Vec | null = null;
  let bestDist = Infinity;
  for (const e of entrances) {
    const d = playerDist.get(getTileIndex(grid, e.x, e.y)) ?? Infinity;
    if (d < bestDist) [best, bestDist] = [e, d];
  }
  return best;
}

// Steps to a target inside an area, per area and target: targets are few (entrances, patrol spots).
const areaDistances = new WeakMap<Set<number>, Map<number, Map<number, number>>>();

function getAreaDistances(grid: Grid, area: Set<number>, target: Vec): Map<number, number> {
  const byTarget = areaDistances.get(area) ?? new Map<number, Map<number, number>>();
  areaDistances.set(area, byTarget);
  const key = getTileIndex(grid, target.x, target.y);
  let dist = byTarget.get(key);
  if (dist) return dist;
  dist = new Map([[key, 0]]);
  const queue = [target];
  while (queue.length) {
    const p = queue.shift()!;
    const d = dist.get(getTileIndex(grid, p.x, p.y))!;
    for (const n of getNeighborTiles(p)) {
      const k = getTileIndex(grid, n.x, n.y);
      if (dist.has(k) || !area.has(k) || !isWalkable(grid, n)) continue;
      dist.set(k, d + 1);
      queue.push(n);
    }
  }
  byTarget.set(key, dist);
  return dist;
}

/** Keeps moving, never turning back unless at a dead end; each fork takes the branch nearest the target. */
function roamWithinArea(grid: Grid, at: Vec, cameFrom: Vec, target: Vec, area: Set<number>): Vec {
  const dist = getAreaDistances(grid, area, target);
  const stepsLeft = (t: Vec) => dist.get(getTileIndex(grid, t.x, t.y)) ?? Infinity;
  const options = getNeighborTiles(at).filter(
    (n) => !isSameTile(n, cameFrom) && isWalkable(grid, n) && area.has(getTileIndex(grid, n.x, n.y))
  );
  if (!options.length) return cameFrom;
  return options.reduce((best, n) => (stepsLeft(n) < stepsLeft(best) ? n : best));
}

/**
 * Next tile inside an area: first step of the shortest way to the area tile nearest the target.
 * Arcade greed would rock back and forth at the area's edge, which works like a dead end.
 */
function stepWithinArea(grid: Grid, at: Vec, target: Vec, area: Set<number>): Vec {
  const firstStep = new Map<number, Vec | null>([[getTileIndex(grid, at.x, at.y), null]]);
  const queue = [at];
  let best = at;
  while (queue.length) {
    const p = queue.shift()!;
    if (distSq(p, target) < distSq(best, target)) best = p;
    for (const n of getNeighborTiles(p)) {
      const k = getTileIndex(grid, n.x, n.y);
      if (firstStep.has(k) || !area.has(k) || isBlockedForGhost(grid, n.x, n.y, false)) continue;
      firstStep.set(k, firstStep.get(getTileIndex(grid, p.x, p.y)) ?? n);
      queue.push(n);
    }
  }
  return firstStep.get(getTileIndex(grid, best.x, best.y)) ?? at;
}

/** Next tile: never back where it came from (unless dead end); closest to target wins. */
function chooseNextTile(
  grid: Grid,
  at: Vec,
  cameFrom: Vec,
  target: Vec,
  inHouse: boolean,
  isAllowed: (t: Vec) => boolean
): Vec {
  const options = getNeighborTiles(at).filter(
    (n) => !isBlockedForGhost(grid, n.x, n.y, inHouse) && !isSameTile(n, cameFrom) && isAllowed(n)
  );
  if (!options.length) return cameFrom;
  return options.reduce((best, n) => (distSq(n, target) < distSq(best, target) ? n : best));
}

/** A ghost with `wakeOn` sleeps, unseen and harmless, until that trigger fires. */
export const isGhostAwake = (def: GhostDef, fired: string[]) =>
  !def.wakeOn || fired.includes(def.wakeOn);

/** Tile indexes the ghost keeps to right now; null = whole map. */
export const getGhostArea = (maze: Maze, def: GhostDef, i: number, fired: string[]) =>
  def.grows && fired.includes(def.grows.trigger) ? maze.ghostGrownAreas[i] : maze.ghostAreas[i];

// ==== Run ====

export const createGhosts = (maze: Maze): GhostRun[] =>
  maze.ghostSpawns.map((spawn) => ({
    from: spawn,
    to: spawn,
    progress: 0,
    outside: false,
    stillMs: 0,
  }));

export const getGhostPos = (g: GhostRun): Vec =>
  getTileCenter({
    x: g.from.x + (g.to.x - g.from.x) * g.progress,
    y: g.from.y + (g.to.y - g.from.y) * g.progress,
  });

/** Mode switch forces every moving ghost to turn around. */
export const reverseGhost = (g: GhostRun): GhostRun =>
  isSameTile(g.from, g.to) ? g : { ...g, from: g.to, to: g.from, progress: 1 - g.progress };

type GhostStepInput = {
  maze: Maze;
  grid: Grid;
  defs: GhostDef[];
  ghosts: GhostRun[];
  player: Vec;
  facing: Vec;
  mode: GhostMode;
  elapsedMs: number;
  speed: number;
  dt: number;
  fired: string[];
  exit: Vec;
};

/** Advances every released ghost by its speed (tiles/s) over dt seconds. */
export function stepGhosts(input: GhostStepInput): GhostRun[] {
  const { maze, grid, defs, ghosts, player, facing, mode, elapsedMs, speed, dt, fired, exit } =
    input;
  const playerTile = toTile(player);
  const chaserIndex = defs.findIndex((d) => d.kind === 'chaser');
  const chaserTile = toTile(getGhostPos(ghosts[Math.max(chaserIndex, 0)]));
  let playerDist: Map<number, number> | null = null;
  const getPlayerDist = () => (playerDist ??= getWalkDistances(grid, playerTile));

  return ghosts.map((ghost, i) => {
    if (elapsedMs < defs[i].releaseMs) return ghost;
    let { from, to, progress, outside } = ghost;
    const def = defs[i];
    let left = (def.speed ?? speed) * dt;
    if (!isGhostAwake(def, fired)) return ghost;
    const area = getGhostArea(maze, def, i, fired);
    const isAllowed = (t: Vec) => !area || area.has(getTileIndex(maze, t.x, t.y));
    const rule = area && getAreaRule(grid, playerTile, area);
    const getRuleTarget = (): Vec | null => {
      if (!area || rule === 'hunt') return null;
      const entrances = rule === 'roam' && getEntrances(grid, area);
      const towardPlayer = entrances && getGuardTarget(grid, entrances, getPlayerDist());
      return towardPlayer || getPatrolTarget(maze, area, i, elapsedMs);
    };

    const unstick =
      area && ghost.stillMs >= STUCK_MS
        ? getUnstickTarget(maze, area, ghost.to, i, elapsedMs)
        : null;

    if (isSameTile(from, to)) progress = 1;
    while (left > 0) {
      const step = Math.min(left, 1 - progress);
      progress += step;
      left -= step;
      if (progress < 1) break;

      if (maze.houseExit && isSameTile(to, maze.houseExit)) outside = true;
      const keepsGoal =
        def.kind === 'grey' &&
        mode === 'chase' &&
        (!rule || rule === 'hunt') &&
        distSq(to, playerTile) <= GREY_KEEPER_DISTANCE ** 2;
      const goal = keepsGoal && (area ? getNearestAreaTile(grid, area, exit) : exit);
      const target =
        !outside && maze.houseExit
          ? maze.houseExit
          : goal ||
            (getRuleTarget() ??
              (mode === 'scatter'
                ? getScatterTarget(defs[i].kind, maze)
                : getChaseTarget(defs[i].kind, player, facing, chaserTile)));
      const next = !area
        ? chooseNextTile(grid, to, from, target, !outside, isAllowed)
        : rule === 'roam' || keepsGoal
          ? roamWithinArea(grid, to, from, target, area)
          : stepWithinArea(grid, to, target, area);
      const forced = area && unstick && stepWithinArea(grid, to, unstick, area);
      from = to;
      to = forced || next;
      progress = 0;
    }
    const stillMs = isSameTile(from, to) ? ghost.stillMs + dt * 1000 : 0;
    return { from, to, progress, outside, stillMs };
  });
}
