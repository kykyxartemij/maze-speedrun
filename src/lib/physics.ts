import type { Grid, Vec } from '@/models/game.models';
import { isBlocked } from './maze';

// ==== Constants ====

// Smaller than the player radius, so a fast frame can't skip through a wall.
const MAX_SUBSTEP = 0.1;
const RESOLVE_PASSES = 3;

// ==== Vectors ====

export const getDistance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** Unit vector, or zero when there is no direction. */
export function normalize(v: Vec): Vec {
  const len = Math.hypot(v.x, v.y);
  return len ? { x: v.x / len, y: v.y / len } : { x: 0, y: 0 };
}

// ==== Collision ====

// Push-out along closest-point normal; diagonal on corners = slide around them.
function pushOutOfWalls(grid: Grid, center: Vec, radius: number): Vec {
  let { x, y } = center;

  for (let pass = 0; pass < RESOLVE_PASSES; pass++) {
    let pushed = false;
    for (let ty = Math.floor(y - radius); ty <= Math.floor(y + radius); ty++) {
      for (let tx = Math.floor(x - radius); tx <= Math.floor(x + radius); tx++) {
        if (!isBlocked(grid, tx, ty)) continue;
        const dx = x - Math.min(Math.max(x, tx), tx + 1);
        const dy = y - Math.min(Math.max(y, ty), ty + 1);
        const dist = Math.hypot(dx, dy);
        if (dist >= radius || dist === 0) continue;
        x += (dx / dist) * (radius - dist);
        y += (dy / dist) * (radius - dist);
        pushed = true;
      }
    }
    if (!pushed) break;
  }
  return { x, y };
}

/** Moves a circle by delta through the maze, sliding along walls instead of stopping. */
export function moveCircle(grid: Grid, center: Vec, radius: number, delta: Vec): Vec {
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.y) / MAX_SUBSTEP));
  let pos = center;
  for (let i = 0; i < steps; i++) {
    pos = pushOutOfWalls(grid, { x: pos.x + delta.x / steps, y: pos.y + delta.y / steps }, radius);
  }
  return pos;
}

/** Straight-line move toward target, capped at maxDist. Ignores walls (hunter). */
export function moveToward(from: Vec, target: Vec, maxDist: number): Vec {
  const dist = getDistance(from, target);
  if (dist <= maxDist) return target;
  const k = maxDist / dist;
  return { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k };
}
