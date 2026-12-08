import type { Vec } from '@/models/game.models';
import { randomInt, shuffle, type Rng } from '../random';
import { DIRS, add, getCells, getDistances, keyOf, type Grid } from './grid';
import { LEDGE_CHANCE, SPIKE_ROOM } from './rules';

// Static spikes: corridor spikes, ledges, lone posts, spike rooms.

export function placeSpikes(
  rng: Rng,
  g: Grid,
  start: Vec,
  mustReach: Vec[],
  count: number,
  avoid: Set<number>
) {
  const reserved = new Set([...mustReach.map(keyOf), ...avoid]);
  const candidates = shuffle(
    rng,
    g.flatMap((row, y) => row.map((_, x) => ({ x, y })).filter((p) => row[p.x] === '.'))
  ).filter(
    (p) => !reserved.has(keyOf(p)) && Math.abs(p.x - start.x) + Math.abs(p.y - start.y) >= 3
  );
  let placed = 0;
  for (const p of candidates) {
    if (placed >= count) break;
    g[p.y][p.x] = '^';
    const dist = getDistances(g, start);
    if (!mustReach.every((t) => dist.has(keyOf(t)))) {
      g[p.y][p.x] = '.';
      continue;
    }
    placed++;
    const wall = (d: Vec) => g[p.y + d.y][p.x + d.x] === '#';
    const betweenWalls = (wall(DIRS[0]) && wall(DIRS[2])) || (wall(DIRS[1]) && wall(DIRS[3]));
    if (betweenWalls && rng() < LEDGE_CHANCE) g[p.y][p.x] = ':';
  }
}

/**
 * Clears a patch of maze (its outline stays) and lays spiked bars across every wall line inside,
 * gaps staggered row to row. Only walls open and every bar line has gaps, so no way ever closes.
 * Adds the room to `keep` so later spikes leave its pattern alone.
 */
export function placeSpikeRoom(rng: Rng, g: Grid, start: Vec, keep: Set<number>) {
  const w = randomInt(rng, SPIKE_ROOM.cells.w[0], SPIKE_ROOM.cells.w[1]);
  const h = randomInt(rng, SPIKE_ROOM.cells.h[0], SPIKE_ROOM.cells.h[1]);
  const vertical = rng() < 0.5;
  for (const corner of shuffle(rng, getCells(g))) {
    const x0 = corner.x - 1;
    const y0 = corner.y - 1;
    const x1 = x0 + 2 * w;
    const y1 = y0 + 2 * h;
    if (x1 > g[0].length - 1 || y1 > g.length - 1) continue;
    const inside: Vec[] = [];
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) inside.push({ x, y });
    const nearStart = Math.abs(corner.x - start.x) + Math.abs(corner.y - start.y) < 2 * (w + h);
    if (nearStart || inside.some((p) => keep.has(keyOf(p)))) continue;
    for (const p of inside) {
      const line = vertical ? p.x - x0 : p.y - y0;
      const along = vertical ? p.y - y0 : p.x - x0;
      const offset = (line / 2) % 2 ? SPIKE_ROOM.gapEvery / 2 : 0;
      const isBar = line % 2 === 0 && (along + offset) % SPIKE_ROOM.gapEvery !== 0;
      g[p.y][p.x] = isBar ? '^' : '.';
      keep.add(keyOf(p));
    }
    return;
  }
}

/** Clears the 3×3 around a wall pillar and spikes the pillar: walls only open, so no way ever closes. */
export function placePosts(rng: Rng, g: Grid, start: Vec, keep: Set<number>, count: number) {
  const pillars = shuffle(
    rng,
    getCells(g)
      .map((c) => add(c, { x: 1, y: 1 }))
      .filter((p) => p.x <= g[0].length - 3 && p.y <= g.length - 3)
  );
  let placed = 0;
  for (const p of pillars) {
    if (placed >= count) break;
    const area = DIRS.flatMap((d) => [add(p, d), add(add(p, d), DIRS[(DIRS.indexOf(d) + 1) % 4])]);
    const touchesKept = area.some((t) => keep.has(keyOf(t)));
    if (touchesKept || Math.abs(p.x - start.x) + Math.abs(p.y - start.y) < 3) continue;
    if (area.some((t) => g[t.y][t.x] !== '#' && g[t.y][t.x] !== '.')) continue;
    for (const t of area) g[t.y][t.x] = '.';
    g[p.y][p.x] = '^';
    placed++;
  }
}
