import type { Vec } from '@/models/game.models';

// Fewer junctions than this = a corridor: a ghost guarding its mouth would plug it.
const MIN_JUNCTIONS = 2;

const SIDES: Vec[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Area with almost no forks inside, shared by the generator (rejects it) and ghosts (don't guard it). */
export function isTunnelArea(
  tiles: Iterable<Vec>,
  has: (x: number, y: number) => boolean
): boolean {
  let junctions = 0;
  for (const t of tiles) {
    if (SIDES.filter((s) => has(t.x + s.x, t.y + s.y)).length >= 3) junctions++;
    if (junctions >= MIN_JUNCTIONS) return false;
  }
  return true;
}
