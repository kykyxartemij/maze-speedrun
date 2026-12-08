import type { SawDef, Vec } from '@/models/game.models';

/** Saw position after `elapsedSec` of patrol: back and forth along its path. */
export function getSawPos(saw: SawDef, elapsedSec: number): Vec {
  const { path } = saw;
  const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
  const total = lengths.reduce((a, b) => a + b, 0);
  if (!total) return path[0];

  let d = (elapsedSec * saw.speed) % (2 * total);
  if (d > total) d = 2 * total - d;

  for (let i = 0; i < lengths.length; i++) {
    if (d <= lengths[i]) {
      const k = d / lengths[i];
      return {
        x: path[i].x + (path[i + 1].x - path[i].x) * k,
        y: path[i].y + (path[i + 1].y - path[i].y) * k,
      };
    }
    d -= lengths[i];
  }
  return path[path.length - 1];
}

/** Live saw positions. Not started: waits at its path start, or null (hidden, harmless) for trap saws. */
export function getSawPositions(
  saws: SawDef[],
  sawsSince: (number | null)[],
  now: number
): (Vec | null)[] {
  return saws.map((saw, i) => {
    const since = sawsSince[i];
    if (since !== null) return getSawPos(saw, (now - since) / 1000);
    return saw.trigger ? null : saw.path[0];
  });
}
