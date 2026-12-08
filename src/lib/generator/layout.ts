import type { Vec } from '@/models/game.models';
import { randomInt, shuffle, type Rng } from '../random';
import { braid, carveMaze } from './carve';
import {
  DIRS,
  add,
  fromKey,
  getCells,
  getDistances,
  getRouteShare,
  getRouteTiles,
  isOpen,
  keyOf,
  openSides,
  type Grid,
} from './grid';
import {
  BASE_SIZE,
  DEAD_ZONE_START_SPREAD,
  DEAD_ZONE_STEPS,
  EXIT_LETTERS,
  FAKE_EXIT_SPREAD,
  FAR_SIDE_TILES,
  MAX_SIZE,
  POST_CHANCE,
  SIZE_STEP_DEPTH,
  SPIKE_ROOM,
  THIRD_FAKE_DEPTH,
  UNLOCK_DEPTH,
  type Feature,
} from './rules';
import { placePosts, placeSpikeRoom, placeSpikes } from './spikes';

// Layout: map size, start, exits, loops and static spikes, rerolled until the run covers the map.

/** Dead-end cell deepest inside the map's biggest unvisited part, if that part is far enough off the run. */
export function getDeadZoneExit(g: Grid, stops: Vec[], deadEnds: Vec[]): Vec | null {
  const route = stops.slice(1).flatMap((to, i) => [...getRouteTiles(g, stops[i], to)].map(fromKey));
  const offRoute = new Map(route.map((p) => [keyOf(p), 0]));
  const queue = [...route];
  while (queue.length) {
    const p = queue.shift()!;
    for (const d of DIRS) {
      const n = add(p, d);
      if (!isOpen(g, n) || offRoute.has(keyOf(n))) continue;
      offRoute.set(keyOf(n), offRoute.get(keyOf(p))! + 1);
      queue.push(n);
    }
  }
  const width = g[0].length;
  const isFarEnough = (c: Vec) =>
    Math.hypot(c.x - stops[0].x, c.y - stops[0].y) >= width * DEAD_ZONE_START_SPREAD &&
    stops.slice(1).every((e) => Math.hypot(c.x - e.x, c.y - e.y) >= width * FAKE_EXIT_SPREAD);
  const deepest = deadEnds
    .filter(isFarEnough)
    .sort((a, b) => (offRoute.get(keyOf(b)) ?? 0) - (offRoute.get(keyOf(a)) ?? 0))[0];
  return deepest && (offRoute.get(keyOf(deepest)) ?? 0) >= DEAD_ZONE_STEPS ? deepest : null;
}

export type Size = { width: number; height: number };

/** Any size from the base up to the cap for this depth: a deep level may still be small and crowded. */
export const getMapSize = (rng: Rng, depth: number): Size => {
  const steps = randomInt(rng, 0, Math.floor(Math.max(depth - 1, 0) / SIZE_STEP_DEPTH));
  return {
    width: Math.min(BASE_SIZE.width + steps * 4, MAX_SIZE.width),
    height: Math.min(BASE_SIZE.height + steps * 2, MAX_SIZE.height),
  };
};

export type Layout = {
  g: Grid;
  start: Vec;
  /** Fake exits in order, real exit last. */
  exits: Vec[];
  approaches: Vec[];
  startDist: Map<number, number>;
  maxDist: number;
  share: number;
};

export function buildLayout(
  rng: Rng,
  size: Size,
  depth: number,
  features: Set<Feature>,
  braidChance: number
): Layout {
  const g = carveMaze(rng, size.width, size.height);
  const start = { x: 1, y: 1 + 2 * randomInt(rng, 0, (size.height - 3) / 2) };
  const startDist = getDistances(g, start);
  const deadEnds = getCells(g)
    .filter((c) => keyOf(c) !== keyOf(start) && openSides(g, c).length === 1)
    .sort((a, b) => startDist.get(keyOf(b))! - startDist.get(keyOf(a))!);
  const realExit = deadEnds.find((c) => c.x >= size.width - FAR_SIDE_TILES) ?? deadEnds[0];
  const maxDist = startDist.get(keyOf(realExit))!;
  const fakeCount = features.has('fakeExit')
    ? randomInt(rng, 1, depth >= THIRD_FAKE_DEPTH ? 3 : depth >= 7 ? 2 : 1)
    : 0;
  const candidates = shuffle(
    rng,
    deadEnds.filter((c) => c !== realExit && startDist.get(keyOf(c))! >= maxDist * 0.4)
  );
  // Fakes away from the real exit, so the exit doesn't just hop next door.
  const awayFromReal = candidates.filter(
    (c) => Math.hypot(c.x - realExit.x, c.y - realExit.y) >= size.width * FAKE_EXIT_SPREAD
  );
  const fakes = (awayFromReal.length ? awayFromReal : candidates).slice(0, fakeCount);
  const exits = [...fakes, realExit];
  // A big part of the map no run passes through: the real exit moves in there, the old one turns fake.
  const deadEnd =
    depth >= UNLOCK_DEPTH.fakeExit && fakes.length < EXIT_LETTERS.length
      ? getDeadZoneExit(g, [start, ...exits], deadEnds)
      : null;
  if (deadEnd) exits.push(deadEnd);
  const approaches = exits.map((c) => add(c, openSides(g, c)[0]));

  const keep = new Set([start, ...exits].map(keyOf));
  braid(rng, g, braidChance, keep);
  if (features.has('spikes')) {
    const area = (size.width * size.height) / (BASE_SIZE.width * BASE_SIZE.height);
    if (depth >= SPIKE_ROOM.fromDepth && rng() < SPIKE_ROOM.chance)
      placeSpikeRoom(rng, g, start, keep);
    if (rng() < POST_CHANCE) placePosts(rng, g, start, keep, Math.max(Math.round(area), 1));
    placeSpikes(
      rng,
      g,
      start,
      [...exits, ...approaches],
      Math.round(randomInt(rng, 3, 4 + depth) * area),
      keep
    );
  }
  return {
    g,
    start,
    exits,
    approaches,
    startDist,
    maxDist,
    share: getRouteShare(g, [start, ...exits]),
  };
}
