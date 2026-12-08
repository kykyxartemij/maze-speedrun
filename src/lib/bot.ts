import { PLAYER_RADIUS, PLAYER_SPEED } from './constants';
import { getGhostPos, isGhostAwake } from './ghosts';
import { getTileCenter, isBlocked } from './maze';
import { createRun, stepRun } from './run';
import { getSawPositions } from './saws';
import { isDeadlySpike } from './spikes';
import type { LevelDef, Maze, Run, Vec } from '@/models/game.models';

// ==== Constants ====

const BOT_DT = 1 / 30;
const MAX_SECONDS = 120;
// No step closer to the exit for this long = the bot is stuck; give up early.
const STUCK_SECONDS = 12;
// Tiles a ghost or the hunter "owns": the bot routes around them.
const THREAT_TILES = 1.6;
// How far ahead (s) the bot checks its path against saws before stepping on.
const SAW_LOOKAHEAD_S = 0.6;
const SAW_LOOKAHEAD_STEP_S = 0.05;
const SAFETY_MARGIN = 0.2;
// No threat-free route and a chaser this close: lure it away first, like a player kiting it round a loop.
const FLEE_TILES = 4;
const FLEE_STEPS = 6;

const DIRS: Vec[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

// ==== Helpers ====

const toTile = (p: Vec): Vec => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
const keyOf = (p: Vec) => `${p.x},${p.y}`;

function getThreats(level: LevelDef, run: Run): Vec[] {
  const defs = level.ghosts ?? [];
  const ghosts = run.ghosts.filter((_, i) => isGhostAwake(defs[i], run.fired)).map(getGhostPos);
  return run.hunter ? [...ghosts, run.hunter] : ghosts;
}

function findPath(maze: Maze, run: Run, threats: Vec[], avoidThreats: boolean): Vec[] | null {
  const from = toTile(run.pos);
  const grid = { ...maze, tiles: run.tiles };
  const isFree = (p: Vec) =>
    !isBlocked(grid, p.x, p.y) &&
    !isDeadlySpike(run.tiles[p.y * maze.width + p.x]) &&
    (!avoidThreats ||
      threats.every((t) => Math.hypot(t.x - p.x - 0.5, t.y - p.y - 0.5) > THREAT_TILES));
  const prev = new Map<string, Vec | null>([[keyOf(from), null]]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift()!;
    if (p.x === run.exit.x && p.y === run.exit.y) {
      const path: Vec[] = [];
      for (let c: Vec | null = p; c; c = prev.get(keyOf(c)) ?? null) path.unshift(c);
      return path;
    }
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y };
      if (prev.has(keyOf(n)) || !isFree(n)) continue;
      prev.set(keyOf(n), p);
      queue.push(n);
    }
  }
  return null;
}

/** Where the player would be after `seconds` walking the path (or standing still). */
function predict(pos: Vec, points: Vec[], seconds: number): Vec {
  let left = seconds * PLAYER_SPEED;
  let at = pos;
  for (const p of points) {
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d >= left)
      return { x: at.x + ((p.x - at.x) * left) / d, y: at.y + ((p.y - at.y) * left) / d };
    left -= d;
    at = p;
  }
  return at;
}

function isSawDanger(level: LevelDef, run: Run, points: Vec[], now: number): boolean {
  const saws = level.saws ?? [];
  for (let s = 0; s <= SAW_LOOKAHEAD_S; s += SAW_LOOKAHEAD_STEP_S) {
    const at = predict(run.pos, points, s);
    const hit = getSawPositions(saws, run.sawsSince, now + s * 1000).some(
      (p, i) =>
        p && Math.hypot(p.x - at.x, p.y - at.y) < PLAYER_RADIUS + saws[i].radius + SAFETY_MARGIN
    );
    if (hit) return true;
  }
  return false;
}

function chooseInput(maze: Maze, level: LevelDef, run: Run, now: number): Vec {
  const threats = getThreats(level, run);
  const safePath = findPath(maze, run, threats, true);
  const near = threats.some((t) => Math.hypot(t.x - run.pos.x, t.y - run.pos.y) < FLEE_TILES);
  if (!safePath && near) {
    const flee = getFleeStep(maze, run, threats);
    if (flee && !isSawDanger(level, run, [flee], now)) return getInputToward(run, flee);
  }
  const path = safePath ?? findPath(maze, run, threats, false);
  if (!path) return { x: 0, y: 0 };
  const points = path.slice(1).map(getTileCenter);
  const target = points[0] ?? getTileCenter(path[0]);
  if (isSawDanger(level, run, points, now)) {
    if (!isSawDanger(level, run, [], now)) return { x: 0, y: 0 };
    const retreat = getSafeNeighbor(maze, level, run, now);
    if (retreat) return getInputToward(run, retreat);
  }
  return getInputToward(run, target);
}

/** First step toward the reachable tile (within FLEE_STEPS) farthest from every chaser. */
function getFleeStep(maze: Maze, run: Run, threats: Vec[]): Vec | null {
  const grid = { ...maze, tiles: run.tiles };
  const from = toTile(run.pos);
  const prev = new Map<string, Vec | null>([[keyOf(from), null]]);
  const steps = new Map([[keyOf(from), 0]]);
  const queue = [from];
  const clearance = (p: Vec) =>
    Math.min(...threats.map((t) => Math.hypot(t.x - p.x - 0.5, t.y - p.y - 0.5)));
  let best = from;
  while (queue.length) {
    const p = queue.shift()!;
    if (clearance(p) > clearance(best)) best = p;
    if (steps.get(keyOf(p))! >= FLEE_STEPS) continue;
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y };
      if (prev.has(keyOf(n)) || isBlocked(grid, n.x, n.y)) continue;
      if (isDeadlySpike(run.tiles[n.y * maze.width + n.x])) continue;
      prev.set(keyOf(n), p);
      steps.set(keyOf(n), steps.get(keyOf(p))! + 1);
      queue.push(n);
    }
  }
  let step = best;
  while (prev.get(keyOf(step)) && keyOf(prev.get(keyOf(step))!) !== keyOf(from))
    step = prev.get(keyOf(step))!;
  return step === from ? null : getTileCenter(step);
}

/** Backing off a saw: an adjacent tile the player can reach and stay on safely. */
function getSafeNeighbor(maze: Maze, level: LevelDef, run: Run, now: number): Vec | null {
  const grid = { ...maze, tiles: run.tiles };
  const at = toTile(run.pos);
  for (const d of DIRS) {
    const n = { x: at.x + d.x, y: at.y + d.y };
    if (isBlocked(grid, n.x, n.y) || isDeadlySpike(run.tiles[n.y * maze.width + n.x])) continue;
    const center = getTileCenter(n);
    if (!isSawDanger(level, run, [center, center], now)) return center;
  }
  return null;
}

function getInputToward(run: Run, target: Vec): Vec {
  const d = { x: target.x - run.pos.x, y: target.y - run.pos.y };
  const flipX = run.reversed ? -1 : 1;
  return Math.abs(d.x) > Math.abs(d.y)
    ? { x: Math.sign(d.x) * flipX, y: 0 }
    : { x: 0, y: Math.sign(d.y) };
}

// ==== Play ====

/** Plays a level with the real run physics; a win proves the level can be finished. */
export function playLevelWithBot(maze: Maze, level: LevelDef): { won: boolean; timeMs: number } {
  let run = createRun(maze, level);
  let exit = run.exit;
  let tiles = run.tiles;
  let closest = Infinity;
  let improvedAt = 0;
  for (let t = 0; t < MAX_SECONDS; t += BOT_DT) {
    const now = t * 1000;
    const input = chooseInput(maze, level, run, now);
    run = stepRun(maze, level, run, input, BOT_DT, now);
    if (run.status === 'won') return { won: true, timeMs: now };
    if (run.status === 'dead') return { won: false, timeMs: now };
    // New exit or changed walls: the old best distance no longer applies.
    if (run.exit !== exit || run.tiles !== tiles) {
      exit = run.exit;
      tiles = run.tiles;
      closest = Infinity;
    }
    const distance = findPath(maze, run, [], false)?.length ?? Infinity;
    if (distance < closest) {
      closest = distance;
      improvedAt = t;
    }
    if (t - improvedAt > STUCK_SECONDS) return { won: false, timeMs: now };
  }
  return { won: false, timeMs: MAX_SECONDS * 1000 };
}
