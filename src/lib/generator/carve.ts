import { randomInt, shuffle, type Rng } from '../random';
import { DIRS, add, getCells, isInner, keyOf, openSides, type Grid } from './grid';

// Maze carving: a perfect maze, then loops opened at dead ends.

export function carveMaze(rng: Rng, width: number, height: number): Grid {
  const g: Grid = Array.from({ length: height }, () => Array<string>(width).fill('#'));
  const cells = getCells(g);
  const first = cells[randomInt(rng, 0, cells.length - 1)];
  g[first.y][first.x] = '.';
  const stack = [first];
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const dir = shuffle(rng, DIRS).find((d) => {
      const n = add(cell, d, 2);
      return isInner(g, n) && g[n.y][n.x] === '#';
    });
    if (!dir) {
      stack.pop();
      continue;
    }
    const next = add(cell, dir, 2);
    g[cell.y + dir.y][cell.x + dir.x] = '.';
    g[next.y][next.x] = '.';
    stack.push(next);
  }
  return g;
}

/** Opens extra walls at dead ends so the maze gets loops (room to dodge chasers). */
export function braid(rng: Rng, g: Grid, chance: number, keep: Set<number>) {
  for (const cell of shuffle(rng, getCells(g))) {
    if (keep.has(keyOf(cell)) || openSides(g, cell).length !== 1 || rng() >= chance) continue;
    const dir = shuffle(rng, DIRS).find((d) => {
      const n = add(cell, d, 2);
      return isInner(g, n) && g[cell.y + d.y][cell.x + d.x] === '#' && !keep.has(keyOf(n));
    });
    if (dir) g[cell.y + dir.y][cell.x + dir.x] = '.';
  }
}
