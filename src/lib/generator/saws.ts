import type { SawDef, Vec } from '@/models/game.models';
import { shuffle, type Rng } from '../random';
import { DIRS, add, center, isOpen, keyOf, type Grid } from './grid';
import { MAX_ROUTE_TILES_UNDER_SAW, SAW_RADIUS } from './rules';

// Saw lanes: straight patrol runs that cross the route for a tile or two.

/** Straight open runs of at least `min` tiles: patrol lanes for saws. */
export function getRuns(g: Grid, min: number): [Vec, Vec][] {
  const runs: [Vec, Vec][] = [];
  for (const d of [DIRS[1], DIRS[2]]) {
    for (let y = 1; y < g.length - 1; y++) {
      for (let x = 1; x < g[0].length - 1; x++) {
        const p = { x, y };
        if (!isOpen(g, p) || isOpen(g, add(p, d, -1))) continue;
        let end = p;
        while (isOpen(g, add(end, d))) end = add(end, d);
        const length = Math.abs(end.x - p.x) + Math.abs(end.y - p.y) + 1;
        if (length >= min) runs.push([p, end]);
      }
    }
  }
  return runs;
}

export const isFarFrom = (tile: Vec, p: Vec) =>
  Math.hypot(p.x - tile.x - 0.5, p.y - tile.y - 0.5) > 3;

/**
 * Saw lanes: long straight runs. No short swings across a single corridor tile: those leave a
 * gap shorter than the time it takes to cross, a wall in practice.
 */
export function getSawPaths(g: Grid): Vec[][] {
  return getRuns(g, 5).map(([a, b]) => [center(a), center(b)]);
}

export function createSaws(rng: Rng, paths: Vec[][], count: number, speed: number): SawDef[] {
  return shuffle(rng, paths)
    .slice(0, count)
    .map((path) => ({ path, speed, radius: SAW_RADIUS }));
}

/**
 * A saw lane that cuts across the route: in the player's way, but only for a tile or two.
 * A lane running along the route would fill a 1-wide corridor the player must walk: no way past.
 */
export const crossesRoute = (path: Vec[], route: Set<number>) => {
  const tiles = new Set<number>();
  path.slice(1).forEach((b, i) => {
    const a = path[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2);
    for (let k = 0; k <= steps; k++) {
      const p = { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps };
      tiles.add(keyOf({ x: Math.floor(p.x), y: Math.floor(p.y) }));
    }
  });
  const shared = [...tiles].filter((t) => route.has(t)).length;
  return shared >= 1 && shared <= MAX_ROUTE_TILES_UNDER_SAW;
};
