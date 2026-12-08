import type { Vec } from '@/models/game.models';

// Grid helpers shared by every generator step: tile keys, neighbours, distances, routes.

export const KEY_STRIDE = 1024;

export const DIRS: Vec[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export type Grid = string[][];

export const keyOf = (p: Vec) => p.y * KEY_STRIDE + p.x;

export const fromKey = (k: number): Vec => ({ x: k % KEY_STRIDE, y: Math.floor(k / KEY_STRIDE) });

export const add = (p: Vec, d: Vec, k = 1): Vec => ({ x: p.x + d.x * k, y: p.y + d.y * k });

export const isInner = (g: Grid, p: Vec) =>
  p.x >= 1 && p.y >= 1 && p.x <= g[0].length - 2 && p.y <= g.length - 2;

export const CLOSED = ['#', '^', ':'];

export const isOpen = (g: Grid, p: Vec) => isInner(g, p) && !CLOSED.includes(g[p.y][p.x]);

export const openSides = (g: Grid, p: Vec) => DIRS.filter((d) => isOpen(g, add(p, d)));

export function getCells(g: Grid): Vec[] {
  const cells: Vec[] = [];
  for (let y = 1; y < g.length - 1; y += 2)
    for (let x = 1; x < g[0].length - 1; x += 2) cells.push({ x, y });
  return cells;
}

/** Steps from `from` to every reachable open tile. */
export function getDistances(g: Grid, from: Vec): Map<number, number> {
  const dist = new Map([[keyOf(from), 0]]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift()!;
    for (const d of DIRS) {
      const n = add(p, d);
      if (!isOpen(g, n) || dist.has(keyOf(n))) continue;
      dist.set(keyOf(n), dist.get(keyOf(p))! + 1);
      queue.push(n);
    }
  }
  return dist;
}

export const center = (p: Vec): Vec => ({ x: p.x + 0.5, y: p.y + 0.5 });

/** Tiles on any shortest way between two tiles. */
export function getRouteTiles(g: Grid, from: Vec, to: Vec): Set<number> {
  const fromDist = getDistances(g, from);
  const toDist = getDistances(g, to);
  const base = fromDist.get(keyOf(to));
  const route = new Set<number>();
  if (base === undefined) return route;
  for (const [k, a] of fromDist) if (a + (toDist.get(k) ?? Infinity) === base) route.add(k);
  return route;
}

/** Steps of the whole run (spawn, then each exit in turn) over open tiles: how much of the map a run sees. */
export function getRouteShare(g: Grid, stops: Vec[]): number {
  let route = 0;
  for (let i = 1; i < stops.length; i++) {
    route += getDistances(g, stops[i - 1]).get(keyOf(stops[i])) ?? 0;
  }
  const open = g.flatMap((row, y) => row.filter((_, x) => isOpen(g, { x, y }))).length;
  return route / open;
}

export type Area = Set<number>;
