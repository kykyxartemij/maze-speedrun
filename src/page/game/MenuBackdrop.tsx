'use client';

import { useEffect, useRef } from 'react';
import { TILE_PX } from '@/lib/constants';
import { generateLevel } from '@/lib/levelGenerator';
import type { Vec } from '@/models/game.models';

// Units: tiles, tiles/s, tiles/s².
const TOP_SPEED = 6.5;
const TURN_SPEED = 3;
const ACCEL = 9;
const MIN_SPEED = 0.4;
const CORNER_SAMPLES = 8;
// Bigger = more wrong turns before the ball finds the exit.
const WANDER = 5;
const DRIFT_TILES = 0.07;
const BALL_RADIUS = 0.3;
const PAUSE_AT_EXIT_MS = 900;
const COLORS = { floor: '#ddd', wall: '#222', exit: '#3a3', ball: '#e80' };

type Sample = Vec & { limit: number };
type Demo = { rows: string[]; points: Vec[]; times: number[] };

const key = (p: Vec) => `${p.x},${p.y}`;
const DIRS: Vec[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function find(rows: string[], ch: string): Vec {
  const y = rows.findIndex((r) => r.includes(ch));
  return { x: rows[y].indexOf(ch), y };
}

const isOpen = (rows: string[], p: Vec) => {
  const ch = rows[p.y]?.[p.x];
  return !!ch && ch !== '#';
};

/** Human-ish solve: heads roughly toward the exit, sometimes picks a wrong branch and backs out. */
function getWalk(rows: string[]): Vec[] {
  const start = find(rows, 'S');
  const exit = find(rows, 'E');
  const toExit = new Map([[key(exit), 0]]);
  const queue = [exit];
  while (queue.length) {
    const p = queue.shift()!;
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y };
      if (!isOpen(rows, n) || toExit.has(key(n))) continue;
      toExit.set(key(n), toExit.get(key(p))! + 1);
      queue.push(n);
    }
  }
  const walk = [start];
  const stack = [start];
  const seen = new Set([key(start)]);
  while (stack.length) {
    const p = stack[stack.length - 1];
    if (p.x === exit.x && p.y === exit.y) break;
    const next = DIRS.map((d) => ({ x: p.x + d.x, y: p.y + d.y }))
      .filter((n) => isOpen(rows, n) && !seen.has(key(n)))
      .map((n) => ({ n, score: toExit.get(key(n))! + Math.random() * WANDER }))
      .sort((a, b) => a.score - b.score)[0]?.n;
    if (next) {
      seen.add(key(next));
      stack.push(next);
      walk.push(next);
    } else {
      stack.pop();
      if (stack.length) walk.push(stack[stack.length - 1]);
    }
  }
  return walk;
}

/** Tile walk → smooth samples: rounded corners, a full stop at dead ends and both ends. */
function getSamples(walk: Vec[]): Sample[] {
  const c = (p: Vec): Vec => ({ x: p.x + 0.5, y: p.y + 0.5 });
  const samples: Sample[] = [];
  walk.forEach((tile, i) => {
    const p = c(tile);
    const prev = walk[i - 1];
    const next = walk[i + 1];
    if (!prev || !next) return samples.push({ ...p, limit: 0 });
    const din = { x: tile.x - prev.x, y: tile.y - prev.y };
    const dout = { x: next.x - tile.x, y: next.y - tile.y };
    if (din.x === dout.x && din.y === dout.y) return samples.push({ ...p, limit: TOP_SPEED });
    if (din.x === -dout.x && din.y === -dout.y) return samples.push({ ...p, limit: 0 });
    const a = { x: p.x - din.x * 0.5, y: p.y - din.y * 0.5 };
    const b = { x: p.x + dout.x * 0.5, y: p.y + dout.y * 0.5 };
    for (let k = 0; k <= CORNER_SAMPLES; k++) {
      const t = k / CORNER_SAMPLES;
      const u = 1 - t;
      samples.push({
        x: u * u * a.x + 2 * u * t * p.x + t * t * b.x,
        y: u * u * a.y + 2 * u * t * p.y + t * t * b.y,
        limit: TURN_SPEED,
      });
    }
  });
  return samples;
}

/** Speed per sample under the accel cap both ways, then arrival time at each sample. */
function getTimes(samples: Sample[]): number[] {
  const ds = samples.map((s, i) =>
    i ? Math.hypot(s.x - samples[i - 1].x, s.y - samples[i - 1].y) : 0
  );
  const v = samples.map((s) => s.limit);
  for (let i = 1; i < v.length; i++)
    v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * ACCEL * ds[i]));
  for (let i = v.length - 2; i >= 0; i--) {
    v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * ACCEL * ds[i + 1]));
  }
  const times = [0];
  for (let i = 1; i < samples.length; i++) {
    const avg = Math.max((v[i - 1] + v[i]) / 2, MIN_SPEED);
    times.push(times[i - 1] + (ds[i] / avg) * 1000);
  }
  return times;
}

/** Slight sideways sway, fading out where the ball slows down. */
function addDrift(samples: Sample[]): Vec[] {
  const phase = Math.random() * Math.PI * 2;
  let s = 0;
  return samples.map((p, i) => {
    const a = samples[Math.max(i - 1, 0)];
    const b = samples[Math.min(i + 1, samples.length - 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    if (i) s += Math.hypot(p.x - samples[i - 1].x, p.y - samples[i - 1].y);
    const off = DRIFT_TILES * Math.sin(s * 0.9 + phase) * (p.limit / TOP_SPEED);
    return { x: p.x - ((b.y - a.y) / len) * off, y: p.y + ((b.x - a.x) / len) * off };
  });
}

function createDemo(): Demo {
  const rows = generateLevel(Math.floor(Math.random() * 2 ** 31), 0).rows;
  const samples = getSamples(getWalk(rows));
  return { rows, points: addDrift(samples), times: getTimes(samples) };
}

function getBallPos({ points, times }: Demo, elapsedMs: number): Vec {
  if (elapsedMs <= 0) return points[0];
  const i = times.findIndex((t) => t >= elapsedMs);
  if (i <= 0) return points[points.length - 1];
  const k = (elapsedMs - times[i - 1]) / (times[i] - times[i - 1] || 1);
  const a = points[i - 1];
  const b = points[i];
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

function drawDemo(ctx: CanvasRenderingContext2D, demo: Demo, elapsedMs: number) {
  demo.rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      ctx.fillStyle = ch === '#' ? COLORS.wall : ch === 'E' ? COLORS.exit : COLORS.floor;
      ctx.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
    });
  });
  const ball = getBallPos(demo, elapsedMs);
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(ball.x * TILE_PX, ball.y * TILE_PX, BALL_RADIUS * TILE_PX, 0, Math.PI * 2);
  ctx.fill();
}

/** Decorative maze behind the menu: the ball solves a fresh random maze, forever. */
export default function MenuBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let demo = createDemo();
    canvas.width = demo.rows[0].length * TILE_PX;
    canvas.height = demo.rows.length * TILE_PX;
    let startedAt = performance.now();
    let id = 0;

    const frame = (now: number) => {
      if (now - startedAt > demo.times[demo.times.length - 1] + PAUSE_AT_EXIT_MS) {
        demo = createDemo();
        startedAt = now;
      }
      drawDemo(ctx, demo, now - startedAt);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-30"
    />
  );
}
