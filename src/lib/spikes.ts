import type { Direction, Grid, Tile, Vec } from '@/models/game.models';
import { getTileIndex } from './maze';

// ==== Constants ====

/** How far spikes reach out of their wall, tiles. */
export const SPIKE_DEPTH = 0.35;
/** Thin wall that carries spikes in open floor, tiles. */
export const SPIKE_BAR_WIDTH = 0.2;
/** Half the side of the lone spike post's square, tiles. */
export const SPIKE_POST_HALF = 0.15;

const SPIKE_TILES: Tile[] = ['pit', 'ledgePit', 'fakePit'];
const DEADLY_TILES: Tile[] = ['pit', 'ledgePit'];
// Between two parallel walls a ledge spike keeps only this wall: the other half stays a tight squeeze.
const LEDGE_KEEPS: Partial<Record<Direction, Direction>> = { down: 'up', right: 'left' };

/** Kills on touch (fake spikes only look the part). */
export const isDeadlySpike = (tile: Tile) => DEADLY_TILES.includes(tile);
const WALL_TILES: Tile[] = ['wall', 'hidden', 'fakeWall'];

const SIDES: Record<Direction, Vec> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// ==== Shape ====

/** walls: sides with spikes growing out of a wall. bars: spiked thin walls through the tile center. post: lone square with one spike per side. */
export type SpikeShape = { walls: Direction[]; bars: ('horizontal' | 'vertical')[]; post?: boolean };

type Rect = { x0: number; y0: number; x1: number; y1: number };

const tileAt = (grid: Grid, tx: number, ty: number): Tile =>
  tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height
    ? 'wall'
    : (grid.tiles[getTileIndex(grid, tx, ty)] ?? 'wall');

/** Spikes sit on adjacent walls; a spike tile away from walls becomes a spiked bar joining its spike neighbors. */
export function getSpikeShape(grid: Grid, tx: number, ty: number): SpikeShape {
  const isSide = (side: Direction, kinds: Tile[]) =>
    kinds.includes(tileAt(grid, tx + SIDES[side].x, ty + SIDES[side].y));
  const isLedge = tileAt(grid, tx, ty) === 'ledgePit';
  const walls = (Object.keys(SIDES) as Direction[])
    .filter((s) => isSide(s, WALL_TILES))
    .filter((s, _, all) => !isLedge || !all.includes(LEDGE_KEEPS[s] as Direction));
  const hasWall = (a: Direction, b: Direction) => walls.includes(a) || walls.includes(b);
  const bars: SpikeShape['bars'] = [];
  const joinsH = isSide('left', SPIKE_TILES) || isSide('right', SPIKE_TILES);
  const joinsV = isSide('up', SPIKE_TILES) || isSide('down', SPIKE_TILES);
  if (joinsH && !hasWall('up', 'down')) bars.push('horizontal');
  if (joinsV && !hasWall('left', 'right')) bars.push('vertical');
  if (!walls.length && !bars.length) return { walls: [], bars: [], post: true };
  const barEnds: Direction[] = [
    ...(bars.includes('horizontal') ? (['left', 'right'] as const) : []),
    ...(bars.includes('vertical') ? (['up', 'down'] as const) : []),
  ];
  return { walls: walls.filter((side) => !barEnds.includes(side)), bars };
}

function getSpikeRects(shape: SpikeShape, tx: number, ty: number): Rect[] {
  const half = SPIKE_BAR_WIDTH / 2 + SPIKE_DEPTH;
  if (shape.post) {
    const p = SPIKE_POST_HALF;
    const tip = SPIKE_BAR_WIDTH / 2;
    return [
      { x0: 0.5 - p, x1: 0.5 + p, y0: 0.5 - p, y1: 0.5 + p },
      { x0: 0.5 - tip, x1: 0.5 + tip, y0: 0.5 - p - SPIKE_DEPTH, y1: 0.5 + p + SPIKE_DEPTH },
      { x0: 0.5 - p - SPIKE_DEPTH, x1: 0.5 + p + SPIKE_DEPTH, y0: 0.5 - tip, y1: 0.5 + tip },
    ].map((r) => ({ x0: tx + r.x0, x1: tx + r.x1, y0: ty + r.y0, y1: ty + r.y1 }));
  }
  const local: Rect[] = shape.walls.map((side) => ({
    x0: side === 'right' ? 1 - SPIKE_DEPTH : 0,
    x1: side === 'left' ? SPIKE_DEPTH : 1,
    y0: side === 'down' ? 1 - SPIKE_DEPTH : 0,
    y1: side === 'up' ? SPIKE_DEPTH : 1,
  }));
  for (const bar of shape.bars) {
    local.push(
      bar === 'horizontal'
        ? { x0: 0, x1: 1, y0: 0.5 - half, y1: 0.5 + half }
        : { x0: 0.5 - half, x1: 0.5 + half, y0: 0, y1: 1 }
    );
  }
  return local.map((r) => ({ x0: tx + r.x0, x1: tx + r.x1, y0: ty + r.y0, y1: ty + r.y1 }));
}

/** True when a circle touches a deadly spike (fake spikes never kill). */
export function isTouchingSpikes(grid: Grid, center: Vec, radius: number): boolean {
  const cx = Math.floor(center.x);
  const cy = Math.floor(center.y);
  for (let ty = cy - 1; ty <= cy + 1; ty++) {
    for (let tx = cx - 1; tx <= cx + 1; tx++) {
      if (!isDeadlySpike(tileAt(grid, tx, ty))) continue;
      const hit = getSpikeRects(getSpikeShape(grid, tx, ty), tx, ty).some((r) => {
        const nx = Math.min(Math.max(center.x, r.x0), r.x1);
        const ny = Math.min(Math.max(center.y, r.y0), r.y1);
        return Math.hypot(center.x - nx, center.y - ny) < radius;
      });
      if (hit) return true;
    }
  }
  return false;
}
