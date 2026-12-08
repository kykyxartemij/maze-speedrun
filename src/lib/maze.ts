import type { Grid, LevelDef, Maze, Tile, Vec } from '@/models/game.models';

// ==== Constants ====

const NEIGHBORS: Vec[] = [
  { x: 0, y: -1 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 0 },
];

const BASE_TILE: Record<string, Tile> = {
  '#': 'wall',
  '.': 'floor',
  S: 'floor',
  E: 'floor',
  H: 'floor',
  G: 'floor',
  '=': 'gate',
  '^': 'pit',
  ':': 'ledgePit',
  '~': 'fakePit',
  '%': 'fakeWall',
  '&': 'invisibleWall',
};

const PLAYER_BLOCKERS: Tile[] = ['wall', 'hidden', 'gate', 'invisibleWall'];

const OUTLINE_CHARS = ['#', 'S', 'E'];

const SINGLE_MARKERS = ['S', 'E', 'H'] as const;
type SingleMarker = (typeof SINGLE_MARKERS)[number];

// ==== Tiles ====

export const getTileIndex = (grid: Grid, tx: number, ty: number) => ty * grid.width + tx;

const isOutside = (grid: Grid, tx: number, ty: number) =>
  tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height;

/** Player collision. Out of bounds = blocked, for S / E drawn in the outline. */
export function isBlocked(grid: Grid, tx: number, ty: number): boolean {
  if (isOutside(grid, tx, ty)) return true;
  const tile = grid.tiles[getTileIndex(grid, tx, ty)];
  return PLAYER_BLOCKERS.includes(tile);
}

/** Ghosts pass gates (only while still inside the house). */
export function isBlockedForGhost(grid: Grid, tx: number, ty: number, allowGate: boolean) {
  if (isOutside(grid, tx, ty)) return true;
  const tile = grid.tiles[getTileIndex(grid, tx, ty)];
  return tile === 'gate' ? !allowGate : PLAYER_BLOCKERS.includes(tile);
}

export const getTileAt = (grid: Grid, pos: Vec): Tile =>
  grid.tiles[getTileIndex(grid, Math.floor(pos.x), Math.floor(pos.y))] ?? 'wall';

export const getTileCenter = (tile: Vec): Vec => ({ x: tile.x + 0.5, y: tile.y + 0.5 });

export const isInTile = (pos: Vec, tile: Vec) =>
  Math.floor(pos.x) === tile.x && Math.floor(pos.y) === tile.y;

/** Tile neighbors in classic tie-break order: up, left, down, right. */
export const getNeighborTiles = (tile: Vec): Vec[] =>
  NEIGHBORS.map((d) => ({ x: tile.x + d.x, y: tile.y + d.y }));

// ==== Parse ====

const TRIGGER_CHAR = /^[0-9]$/;
const TARGET_CHARS = /^[a-z0-9]+$/;

function getTrapTileByChar(def: LevelDef): Map<string, Tile> {
  const traps = def.traps ?? [];
  const tileByChar = new Map<string, Tile>();
  for (const trap of traps) {
    if (!TRIGGER_CHAR.test(trap.trigger)) {
      throw new Error(`Level "${def.id}" trap trigger "${trap.trigger}" must be a digit`);
    }
    const { target } = trap;
    if (target !== undefined && !TARGET_CHARS.test(target)) {
      throw new Error(
        `Level "${def.id}" trap target "${target}" must be lowercase letters or trigger digits`
      );
    }
    if (trap.wave && !target) {
      throw new Error(`Level "${def.id}" trap "${trap.trigger}" has a wave but no target`);
    }
    tileByChar.set(trap.trigger, 'floor');
    for (const ch of target ?? '') tileByChar.set(ch, 'floor');
  }
  for (const trap of traps) {
    if (trap.effect !== 'reveal') continue;
    for (const ch of trap.target ?? '') tileByChar.set(ch, 'hidden');
  }
  return tileByChar;
}

/** The final exit (last moveExit trap, else E) must be a dead end: no path past it. */
function assertExitIsDeadEnd(def: LevelDef, grid: Grid, tags: string[], exit: Vec) {
  const moveTarget = def.traps?.findLast((t) => t.effect === 'moveExit')?.target;
  const finalIndex = moveTarget ? tags.indexOf(moveTarget) : -1;
  const finalExit =
    finalIndex >= 0 ? { x: finalIndex % grid.width, y: Math.floor(finalIndex / grid.width) } : exit;
  const openSides = getNeighborTiles(finalExit).filter((n) => !isBlocked(grid, n.x, n.y)).length;
  if (openSides !== 1) {
    throw new Error(`Level "${def.id}" exit at ${finalExit.x},${finalExit.y} must be a dead end`);
  }
}

function assertSawTriggersFire(def: LevelDef) {
  for (const saw of def.saws ?? []) {
    const fires = def.traps?.some((t) => t.trigger === saw.trigger && t.effect === 'startSaws');
    if (saw.trigger !== undefined && !fires) {
      throw new Error(`Level "${def.id}" saw trigger "${saw.trigger}" has no startSaws trap`);
    }
  }
}

/** Parses a hand-drawn level. Throws so a broken level fails on load, not mid-run. */
const toTileSet = (grid: Grid, tiles?: Vec[]) =>
  tiles ? new Set(tiles.map((t) => getTileIndex(grid, t.x, t.y))) : null;

export function parseLevel(def: LevelDef): Maze {
  const height = def.rows.length;
  const width = def.rows[0]?.length ?? 0;
  if (!height || !width) throw new Error(`Level "${def.id}" is empty`);
  assertSawTriggersFire(def);

  const trapTileByChar = getTrapTileByChar(def);
  const exitChars = (def.traps ?? []).filter((t) => t.effect === 'moveExit').map((t) => t.target);
  const outlineChars = [...OUTLINE_CHARS, ...exitChars];
  const tiles: Tile[] = [];
  const tags: string[] = [];
  const found: Record<SingleMarker, Vec | null> = { S: null, E: null, H: null };
  const ghostSpawns: Vec[] = [];
  let gate: Vec | null = null;

  def.rows.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`Level "${def.id}" row ${y} has length ${row.length}, expected ${width}`);
    }
    [...row].forEach((ch, x) => {
      const tile = BASE_TILE[ch] ?? trapTileByChar.get(ch);
      if (!tile) throw new Error(`Level "${def.id}" has unknown tile "${ch}" at ${x},${y}`);
      const onOutline = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      if (onOutline && !outlineChars.includes(ch)) {
        throw new Error(`Level "${def.id}" outline at ${x},${y} must be a wall, start or exit`);
      }
      if ((SINGLE_MARKERS as readonly string[]).includes(ch)) {
        const marker = ch as SingleMarker;
        if (found[marker]) throw new Error(`Level "${def.id}" has more than one ${ch}`);
        found[marker] = { x, y };
      }
      if (ch === 'G') ghostSpawns.push({ x, y });
      if (ch === '=') gate ??= { x, y };
      tiles.push(tile);
      tags.push(ch);
    });
  });

  if (!found.S || !found.E) throw new Error(`Level "${def.id}" needs exactly one S and one E`);
  if (ghostSpawns.length !== (def.ghosts?.length ?? 0)) {
    throw new Error(
      `Level "${def.id}" has ${ghostSpawns.length} G tiles but ghosts lists ${def.ghosts?.length ?? 0}`
    );
  }
  const grid = { width, height, tiles };
  assertExitIsDeadEnd(def, grid, tags, found.E);

  const houseExit = gate && { x: (gate as Vec).x, y: (gate as Vec).y - 1 };
  const exits = [
    found.E,
    ...exitChars.flatMap((ch) => {
      const i = tags.indexOf(ch ?? '');
      return i < 0 ? [] : [{ x: i % width, y: Math.floor(i / width) }];
    }),
  ];
  return {
    ...grid,
    tags,
    start: found.S,
    exit: found.E,
    hunter: found.H,
    ghostSpawns,
    houseExit,
    exits,
    ghostAreas: (def.ghosts ?? []).map((ghost) => toTileSet(grid, ghost.territory)),
    ghostGrownAreas: (def.ghosts ?? []).map((ghost) => toTileSet(grid, ghost.grows?.territory)),
  };
}
