'use client';

import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  GHOST_RADIUS,
  HUNTER_RADIUS,
  PLAYER_RADIUS,
  TILE_PX,
  VIEWPORT_TILES,
} from '@/lib/constants';
import { getGhostArea, getGhostPos, isGhostAwake } from '@/lib/ghosts';
import { getSawPositions } from '@/lib/saws';
import {
  getSpikeShape,
  SPIKE_BAR_WIDTH,
  SPIKE_DEPTH,
  SPIKE_POST_HALF,
  type SpikeShape,
} from '@/lib/spikes';
import type {
  GhostKind,
  GhostRun,
  LevelDef,
  LevelLabel,
  Maze,
  Run,
  Tile,
  Vec,
} from '@/models/game.models';

// ==== Constants ====

const RENDER_SCALE = 2;
const SAW_TEETH = 10;
const SAW_SPIN_RAD_PER_MS = 0.0045;
const SPIKES_PER_TILE = 3;
const SPIKE_POP_MS = 180;
const EXIT_SLIDE_MS = 300;
const EXIT_PULSE_MS = 1400;
const DEATH_BURST_MS = 600;
const DEATH_PIECES = 4;
const GHOST_NOTCHES = 3;
const GHOST_SKIRT_MS = 400;
const LABEL_FONT = '600 15px system-ui, sans-serif';

type TileLook = 'floor' | 'wall' | 'pit' | 'gate';

// What a tile shows, not what it does: the troll tiles borrow another tile's look.
const TILE_LOOK: Record<Tile, TileLook> = {
  floor: 'floor',
  wall: 'wall',
  hidden: 'wall',
  pit: 'pit',
  gate: 'gate',
  fakePit: 'pit',
  ledgePit: 'pit',
  fakeWall: 'wall',
  invisibleWall: 'floor',
};

type Palette = Record<
  | Exclude<TileLook, 'pit'>
  | 'spike'
  | 'exit'
  | 'fakeExit'
  | 'hunter'
  | 'saw'
  | 'sawPath'
  | 'player'
  | 'label',
  string
>;

const PALETTE: Palette = {
  floor: '#ddd',
  wall: '#222',
  gate: '#999',
  spike: '#555',
  exit: '#3a3',
  fakeExit: '#e0a526',
  hunter: '#c00',
  saw: '#888',
  sawPath: '#aaa',
  player: '#e80',
  label: '#9a9a9a',
};

const GHOST_COLOR: Record<GhostKind, string> = {
  chaser: '#8e2de2',
  ambusher: '#0f9b8e',
  flanker: '#2c6fd6',
  grey: '#6b7280',
};

const BOX_STRIPE_PX = 16;
const BOX_ALPHA = 0.3;

// ==== Helpers ====

function createLayer(maze: Maze) {
  const layer = document.createElement('canvas');
  layer.width = maze.width * TILE_PX * RENDER_SCALE;
  layer.height = maze.height * TILE_PX * RENDER_SCALE;
  const ctx = layer.getContext('2d')!;
  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  return { layer, ctx };
}

/** Diagonal stripes of A and B (null = floor shows through); anchored to the maze so they line up across tiles. */
function createStripes(ctx: CanvasRenderingContext2D, a: string, b: string | null) {
  const p = BOX_STRIPE_PX;
  const tile = document.createElement('canvas');
  tile.width = p;
  tile.height = p;
  const t = tile.getContext('2d')!;
  const bands = [a, b];
  for (let y = 0; y < p; y++) {
    for (let x = 0; x < p; x++) {
      const color = bands[Math.floor((((x + y) % p) * bands.length) / p)];
      if (!color) continue;
      t.fillStyle = color;
      t.fillRect(x, y, 1, 1);
    }
  }
  return ctx.createPattern(tile, 'repeat')!;
}

function drawGhostBoxes(
  ctx: CanvasRenderingContext2D,
  maze: Maze,
  tiles: Tile[],
  boxes: { color: string; covers: (tile: Vec) => boolean }[]
) {
  if (!boxes.length) return;
  const stripes = new Map<string, CanvasPattern>();
  ctx.save();
  ctx.globalAlpha = BOX_ALPHA;
  tiles.forEach((tile, i) => {
    if (TILE_LOOK[tile] === 'wall') return;
    const at = { x: i % maze.width, y: Math.floor(i / maze.width) };
    const colors = boxes.filter((b) => b.covers(at)).map((b) => b.color);
    if (!colors.length) return;
    const pair = colors.slice(0, 2).join();
    if (!stripes.has(pair)) stripes.set(pair, createStripes(ctx, colors[0], colors[1] ?? null));
    ctx.fillStyle = stripes.get(pair)!;
    ctx.fillRect(at.x * TILE_PX, at.y * TILE_PX, TILE_PX, TILE_PX);
  });
  ctx.restore();
}

// Walls get their own layer so saws can run behind them, peeking out of their slots.
function renderTileLayers(
  maze: Maze,
  tiles: Tile[],
  labels: LevelLabel[],
  palette: Palette,
  boxes: Parameters<typeof drawGhostBoxes>[3]
) {
  const ground = createLayer(maze);
  const walls = createLayer(maze);
  tiles.forEach((tile, i) => {
    const x = (i % maze.width) * TILE_PX;
    const y = Math.floor(i / maze.width) * TILE_PX;
    const look = TILE_LOOK[tile];
    const ctx = look === 'wall' ? walls.ctx : ground.ctx;
    ctx.fillStyle = palette[look === 'pit' ? 'floor' : look];
    ctx.fillRect(x, y, TILE_PX, TILE_PX);
    if (look !== 'pit') return;
    const shape = getSpikeShape({ ...maze, tiles }, i % maze.width, Math.floor(i / maze.width));
    drawSpikes(ctx, x, y, shape, palette);
  });
  drawGhostBoxes(ground.ctx, maze, tiles, boxes);
  const { ctx } = walls;
  ctx.fillStyle = palette.label;
  ctx.font = LABEL_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const label of labels) ctx.fillText(label.text, label.x * TILE_PX, label.y * TILE_PX);
  return { ground: ground.layer, walls: walls.layer };
}

// Teeth along base a→b, pointing toward normal n.
function traceTeeth(
  ctx: CanvasRenderingContext2D,
  a: Vec,
  b: Vec,
  n: Vec,
  growth: number,
  count = SPIKES_PER_TILE
) {
  const depth = SPIKE_DEPTH * TILE_PX * growth;
  for (let i = 0; i < count; i++) {
    const p = (k: number) => ({
      x: a.x + ((b.x - a.x) * k) / count,
      y: a.y + ((b.y - a.y) * k) / count,
    });
    const [s, m, e] = [p(i), p(i + 0.5), p(i + 1)];
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(m.x + n.x * depth, m.y + n.y * depth);
    ctx.lineTo(e.x, e.y);
  }
}

function drawSpikePost(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  palette: Palette,
  growth: number
) {
  const p = SPIKE_POST_HALF * TILE_PX;
  ctx.fillStyle = palette.wall;
  ctx.fillRect(cx - p, cy - p, p * 2, p * 2);
  ctx.fillStyle = palette.spike;
  ctx.beginPath();
  const sides = [
    [
      { x: cx - p, y: cy - p },
      { x: cx + p, y: cy - p },
      { x: 0, y: -1 },
    ],
    [
      { x: cx - p, y: cy + p },
      { x: cx + p, y: cy + p },
      { x: 0, y: 1 },
    ],
    [
      { x: cx - p, y: cy - p },
      { x: cx - p, y: cy + p },
      { x: -1, y: 0 },
    ],
    [
      { x: cx + p, y: cy - p },
      { x: cx + p, y: cy + p },
      { x: 1, y: 0 },
    ],
  ] as const;
  for (const [a, b, n] of sides) traceTeeth(ctx, a, b, n, growth, 1);
  ctx.fill();
}

function drawSpikes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shape: SpikeShape,
  palette: Palette,
  growth = 1
) {
  const t = TILE_PX;
  const c = t / 2;
  const bar = (SPIKE_BAR_WIDTH * t) / 2;
  if (shape.post) {
    drawSpikePost(ctx, x + c, y + c, palette, growth);
    return;
  }
  ctx.fillStyle = palette.wall;
  for (const b of shape.bars) {
    if (b === 'horizontal') ctx.fillRect(x, y + c - bar, t, bar * 2);
    else ctx.fillRect(x + c - bar, y, bar * 2, t);
  }
  ctx.fillStyle = palette.spike;
  ctx.beginPath();
  const edge = {
    up: [
      { x, y },
      { x: x + t, y },
      { x: 0, y: 1 },
    ],
    down: [
      { x, y: y + t },
      { x: x + t, y: y + t },
      { x: 0, y: -1 },
    ],
    left: [
      { x, y },
      { x, y: y + t },
      { x: 1, y: 0 },
    ],
    right: [
      { x: x + t, y },
      { x: x + t, y: y + t },
      { x: -1, y: 0 },
    ],
  } as const;
  const tooth = t / SPIKES_PER_TILE;
  const depth = SPIKE_DEPTH * t * growth;
  for (const side of shape.walls) {
    const [from, to, normal] = edge[side];
    const along = side === 'up' || side === 'down' ? { x: 1, y: 0 } : { x: 0, y: 1 };
    const [startSide, endSide] =
      along.x === 1 ? (['left', 'right'] as const) : (['up', 'down'] as const);
    // Corner where two spiked walls meet: each wall gives up its corner tooth to one diagonal tooth.
    const s0 = shape.walls.includes(startSide) ? tooth : 0;
    const s1 = shape.walls.includes(endSide) ? tooth : 0;
    const count = SPIKES_PER_TILE - (s0 ? 1 : 0) - (s1 ? 1 : 0);
    const a = { x: from.x + along.x * s0, y: from.y + along.y * s0 };
    const b = { x: to.x - along.x * s1, y: to.y - along.y * s1 };
    if (count > 0) traceTeeth(ctx, a, b, normal, growth, count);
  }
  const corners = [
    ['up', 'left', { x, y }, { x: 1, y: 1 }],
    ['up', 'right', { x: x + t, y }, { x: -1, y: 1 }],
    ['down', 'left', { x, y: y + t }, { x: 1, y: -1 }],
    ['down', 'right', { x: x + t, y: y + t }, { x: -1, y: -1 }],
  ] as const;
  for (const [v, h, corner, dir] of corners) {
    if (!shape.walls.includes(v) || !shape.walls.includes(h)) continue;
    const tip = tooth / 2 + depth * Math.SQRT1_2;
    ctx.moveTo(corner.x, corner.y);
    ctx.lineTo(corner.x + dir.x * tooth, corner.y);
    ctx.lineTo(corner.x + dir.x * tip, corner.y + dir.y * tip);
    ctx.lineTo(corner.x, corner.y + dir.y * tooth);
    ctx.closePath();
  }
  for (const b of shape.bars) {
    if (b === 'horizontal') {
      traceTeeth(ctx, { x, y: y + c - bar }, { x: x + t, y: y + c - bar }, { x: 0, y: -1 }, growth);
      traceTeeth(ctx, { x, y: y + c + bar }, { x: x + t, y: y + c + bar }, { x: 0, y: 1 }, growth);
    } else {
      traceTeeth(ctx, { x: x + c - bar, y }, { x: x + c - bar, y: y + t }, { x: -1, y: 0 }, growth);
      traceTeeth(ctx, { x: x + c + bar, y }, { x: x + c + bar, y: y + t }, { x: 1, y: 0 }, growth);
    }
  }
  ctx.fill();
}

function drawCircle(ctx: CanvasRenderingContext2D, center: Vec, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(center.x * TILE_PX, center.y * TILE_PX, radius * TILE_PX, 0, Math.PI * 2);
  ctx.fill();
}

function drawSaw(
  ctx: CanvasRenderingContext2D,
  center: Vec,
  radius: number,
  angle: number,
  color: string,
  hubColor: string
) {
  const r = radius * TILE_PX;
  const cx = center.x * TILE_PX;
  const cy = center.y * TILE_PX;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < SAW_TEETH * 2; i++) {
    const a = angle + (i * Math.PI) / SAW_TEETH;
    const len = i % 2 ? r * 0.75 : r;
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = hubColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

function drawDeathBurst(ctx: CanvasRenderingContext2D, center: Vec, age: number, color: string) {
  const k = Math.min(age / DEATH_BURST_MS, 1);
  const spread = easeOut(k);
  ctx.fillStyle = color;
  ctx.globalAlpha = 1 - k;
  for (let i = 0; i < DEATH_PIECES; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / DEATH_PIECES;
    const dist = spread * 0.5 * TILE_PX;
    ctx.beginPath();
    ctx.arc(
      center.x * TILE_PX + Math.cos(a) * dist,
      center.y * TILE_PX + Math.sin(a) * dist,
      PLAYER_RADIUS * TILE_PX * 0.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawExit(ctx: CanvasRenderingContext2D, tile: Vec, now: number, color: string) {
  const x = tile.x * TILE_PX;
  const y = tile.y * TILE_PX;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, TILE_PX, TILE_PX);
  const k = (now % EXIT_PULSE_MS) / EXIT_PULSE_MS;
  const grow = k * TILE_PX * 0.35;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 1 - k;
  ctx.strokeRect(x - grow, y - grow, TILE_PX + grow * 2, TILE_PX + grow * 2);
  ctx.globalAlpha = 1;
}

function drawSawPath(ctx: CanvasRenderingContext2D, path: Vec[], color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  path.forEach((p) => ctx.lineTo(p.x * TILE_PX, p.y * TILE_PX));
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawGhost(ctx: CanvasRenderingContext2D, ghost: GhostRun, color: string, now: number) {
  const c = getGhostPos(ghost);
  const cx = c.x * TILE_PX;
  const cy = c.y * TILE_PX;
  const r = GHOST_RADIUS * TILE_PX;
  const bottom = cy + r;
  const sway = Math.sin((now / GHOST_SKIRT_MS) * Math.PI * 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.lineTo(cx + r, bottom);
  for (let i = 1; i <= GHOST_NOTCHES * 2; i++) {
    const lift = 0.5 + (i % 2 ? sway : -sway) * 0.5;
    ctx.lineTo(cx + r - (i * r) / GHOST_NOTCHES, bottom - r * 0.3 * lift);
  }
  ctx.closePath();
  ctx.fill();
}

const easeOut = (k: number) => 1 - (1 - clamp(k, 0, 1)) ** 3;
const lerpVec = (a: Vec, b: Vec, k: number): Vec => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k,
});

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

// ==== Component ====

type Props = {
  maze: Maze;
  level: LevelDef;
  /** Read every frame; the game loop replaces it. */
  runRef: RefObject<Run>;
};

export default function MazeCanvas({ maze, level, runRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewW = Math.min(maze.width, VIEWPORT_TILES.width);
  const viewH = Math.min(maze.height, VIEWPORT_TILES.height);
  const cssSize = useMemo(
    () => ({ width: viewW * TILE_PX, height: viewH * TILE_PX }),
    [viewW, viewH]
  );

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const palette = PALETTE;
    const mazeW = maze.width * TILE_PX;
    const mazeH = maze.height * TILE_PX;
    const saws = level.saws ?? [];
    const ghostDefs = level.ghosts ?? [];
    const labels = level.labels ?? [];
    const getBoxes = (fired: string[]) =>
      ghostDefs.flatMap((d, i) => {
        const area = isGhostAwake(d, fired) && getGhostArea(maze, d, i, fired);
        return area
          ? [{ color: GHOST_COLOR[d.kind], covers: (t: Vec) => area.has(t.y * maze.width + t.x) }]
          : [];
      });
    // Areas change only when a ghost wakes or grows: redraw the floor then, not every frame.
    const getBoxesKey = (fired: string[]) =>
      ghostDefs
        .map((d, i) => `${isGhostAwake(d, fired)}${getGhostArea(maze, d, i, fired)?.size}`)
        .join();
    const moveExitTraps = (level.traps ?? []).filter((t) => t.effect === 'moveExit');
    let layers: ReturnType<typeof renderTileLayers> | null = null;
    let layerTiles: Tile[] | null = null;
    let layerBoxes = '';
    let popping: { index: number; at: number }[] = [];
    let exitFrom = runRef.current.exit;
    let exitTo = runRef.current.exit;
    let exitMovedAt = -Infinity;
    let id = 0;

    const draw = (now: number) => {
      const run = runRef.current;
      const boxesKey = getBoxesKey(run.fired);
      if (run.tiles !== layerTiles || boxesKey !== layerBoxes) {
        const before = layerTiles;
        if (before) {
          run.tiles.forEach((tile, index) => {
            if (TILE_LOOK[tile] === 'pit' && TILE_LOOK[before[index]] !== 'pit') {
              popping.push({ index, at: now });
            }
          });
        }
        layers = renderTileLayers(maze, run.tiles, labels, palette, getBoxes(run.fired));
        layerTiles = run.tiles;
        layerBoxes = boxesKey;
      }
      if (run.exit !== exitTo) {
        exitFrom = lerpVec(exitFrom, exitTo, easeOut((now - exitMovedAt) / EXIT_SLIDE_MS));
        exitTo = run.exit;
        exitMovedAt = now;
      }
      const camX = clamp(run.pos.x - viewW / 2, 0, maze.width - viewW);
      const camY = clamp(run.pos.y - viewH / 2, 0, maze.height - viewH);

      ctx.save();
      ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
      ctx.clearRect(0, 0, viewW * TILE_PX, viewH * TILE_PX);
      ctx.translate(-camX * TILE_PX, -camY * TILE_PX);
      ctx.drawImage(layers!.ground, 0, 0, mazeW, mazeH);
      popping = popping.filter((p) => now - p.at < SPIKE_POP_MS);
      for (const { index, at } of popping) {
        const tile = { x: index % maze.width, y: Math.floor(index / maze.width) };
        ctx.fillStyle = palette.floor;
        ctx.fillRect(tile.x * TILE_PX, tile.y * TILE_PX, TILE_PX, TILE_PX);
        const shape = getSpikeShape({ ...maze, tiles: run.tiles }, tile.x, tile.y);
        const growth = easeOut((now - at) / SPIKE_POP_MS);
        drawSpikes(ctx, tile.x * TILE_PX, tile.y * TILE_PX, shape, palette, growth);
      }
      const exitK = easeOut((now - exitMovedAt) / EXIT_SLIDE_MS);
      const isFakeExit = moveExitTraps.some((t) => !run.fired.includes(t.trigger));
      const exitColor = isFakeExit ? palette.fakeExit : palette.exit;
      drawExit(ctx, lerpVec(exitFrom, exitTo, exitK), now, exitColor);
      // Frozen once the run ends, so the death spot stays visible under the overlay.
      const sawTime = run.finishedAt ?? now;
      const sawPositions = getSawPositions(saws, run.sawsSince, sawTime);
      sawPositions.forEach((p, i) => {
        if (p) drawSawPath(ctx, saws[i].path, palette.sawPath);
      });
      sawPositions.forEach((p, i) => {
        const angle = sawTime * SAW_SPIN_RAD_PER_MS;
        if (p) drawSaw(ctx, p, saws[i].radius, angle, palette.saw, palette.wall);
      });
      ctx.drawImage(layers!.walls, 0, 0, mazeW, mazeH);
      run.ghosts.forEach((g, i) => {
        if (isGhostAwake(ghostDefs[i], run.fired)) {
          drawGhost(ctx, g, GHOST_COLOR[ghostDefs[i].kind], now);
        }
      });
      if (run.status === 'dead' && run.finishedAt !== null) {
        drawDeathBurst(ctx, run.pos, now - run.finishedAt, palette.player);
      } else {
        drawCircle(ctx, run.pos, PLAYER_RADIUS, palette.player);
      }
      if (run.hunter) {
        const angle = sawTime * SAW_SPIN_RAD_PER_MS;
        drawSaw(ctx, run.hunter, HUNTER_RADIUS, angle, palette.saw, palette.hunter);
      }
      ctx.restore();
      id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [maze, level, runRef, viewW, viewH]);

  return (
    <canvas
      ref={canvasRef}
      width={viewW * TILE_PX * RENDER_SCALE}
      height={viewH * TILE_PX * RENDER_SCALE}
      style={cssSize}
      aria-label="Maze"
    />
  );
}
