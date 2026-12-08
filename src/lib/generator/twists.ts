import type { SawDef, TrapDef, Vec } from '@/models/game.models';
import { randomInt, shuffle, type Rng } from '../random';
import {
  DIRS,
  KEY_STRIDE,
  add,
  getCells,
  getDistances,
  getRouteTiles,
  keyOf,
  type Grid,
} from './grid';
import {
  BEHIND_STEPS,
  BOTH_CHASERS_DEPTH,
  HUNTER_TWIST_DISTANCE,
  IN_VIEW_TILES,
  TWIST_DEPTH,
  TWIST_LETTERS,
  TWIST_PAIR_DEPTH,
  TWIST_SPIKES,
  TWIST_WEIGHTS,
  getHunterSpeed,
  type Feature,
  type Twist,
} from './rules';
import { createSaws, crossesRoute, getSawPaths, isFarFrom } from './saws';

// Map picks for fake exit twists: shortcuts, blocks, tiles behind, spots in view.

/** Wall that opens late: the one that cuts the most steps off the way to the next exit. */
export function pickShortcut(g: Grid, from: Vec, to: Vec, exits: Vec[]): Vec | null {
  // A wall beside an exit would let the player in past its trigger: a fake exit would count as a win.
  const besideExit = new Set(exits.flatMap((e) => DIRS.map((d) => keyOf(add(e, d)))));
  const fromDist = getDistances(g, from);
  const toDist = getDistances(g, to);
  const base = fromDist.get(keyOf(to));
  if (base === undefined) return null;
  let best: Vec | null = null;
  let bestGain = 0;
  for (let y = 1; y < g.length - 1; y++) {
    for (let x = 1; x < g[0].length - 1; x++) {
      if (g[y][x] !== '#' || besideExit.has(keyOf({ x, y }))) continue;
      for (const d of [DIRS[1], DIRS[2]]) {
        const a = keyOf(add({ x, y }, d, -1));
        const b = keyOf(add({ x, y }, d));
        const via = Math.min(
          (fromDist.get(a) ?? Infinity) + (toDist.get(b) ?? Infinity),
          (fromDist.get(b) ?? Infinity) + (toDist.get(a) ?? Infinity)
        );
        if (base - via - 2 > bestGain) {
          bestGain = base - via - 2;
          best = { x, y };
        }
      }
    }
  }
  return best;
}

/** Floor tile on the shortest way to the next exit whose loss forces a detour, never a dead end. */
export function pickBlock(rng: Rng, g: Grid, from: Vec, to: Vec): Vec | null {
  const fromDist = getDistances(g, from);
  const toDist = getDistances(g, to);
  const base = fromDist.get(keyOf(to));
  if (base === undefined) return null;
  const onPath = g
    .flatMap((row, y) => row.map((ch, x) => ({ ch, p: { x, y } })))
    .filter(({ ch, p }) => {
      const a = fromDist.get(keyOf(p));
      const b = toDist.get(keyOf(p));
      return ch === '.' && a !== undefined && b !== undefined && a + b === base && a >= 3 && b >= 2;
    })
    .map(({ p }) => p);
  for (const p of shuffle(rng, onPath)) {
    g[p.y][p.x] = '#';
    const stillReachable = getDistances(g, from).has(keyOf(to));
    g[p.y][p.x] = '.';
    if (stillReachable) return p;
  }
  return null;
}

/** Floor cell on screen around the trigger but at least the hunter distance away. */
export function pickInView(rng: Rng, g: Grid, from: Vec): Vec | null {
  const cells = getCells(g).filter((c) => {
    const dx = Math.abs(c.x - from.x);
    const dy = Math.abs(c.y - from.y);
    return (
      g[c.y][c.x] === '.' &&
      dx <= IN_VIEW_TILES.x &&
      dy <= IN_VIEW_TILES.y &&
      Math.hypot(dx, dy) >= HUNTER_TWIST_DISTANCE
    );
  });
  return cells.length ? cells[randomInt(rng, 0, cells.length - 1)] : null;
}

/** Floor tile a few steps back on the way the player came, safe to spike: the next exit stays reachable. */
export function pickBehind(rng: Rng, g: Grid, cameFrom: Vec, from: Vec, to: Vec): Vec | null {
  const back = getRouteTiles(g, cameFrom, from);
  const ahead = getRouteTiles(g, from, to);
  const fromDist = getDistances(g, from);
  const candidates = [...back]
    .map((k) => ({ x: k % KEY_STRIDE, y: Math.floor(k / KEY_STRIDE) }))
    .filter((p) => {
      const d = fromDist.get(keyOf(p)) ?? 0;
      return (
        g[p.y][p.x] === '.' &&
        !ahead.has(keyOf(p)) &&
        d >= BEHIND_STEPS.min &&
        d <= BEHIND_STEPS.max
      );
    });
  for (const p of shuffle(rng, candidates)) {
    g[p.y][p.x] = '^';
    const stillReachable = getDistances(g, from).has(keyOf(to));
    g[p.y][p.x] = '.';
    if (stillReachable) return p;
  }
  return null;
}

type ExitTwistInput = {
  rng: Rng;
  g: Grid;
  depth: number;
  features: Set<Feature>;
  start: Vec;
  /** Fake exits in order, real exit last. */
  exits: Vec[];
  approaches: Vec[];
  traps: TrapDef[];
  sawSpeed: number;
};

/**
 * Twists every fake exit sets off (from TWIST_DEPTH): each checks it fits the map, then applies
 * itself to the grid and traps. Returns the saws and hunter they add, and each fake exit's trigger.
 */
export function addExitTwists(input: ExitTwistInput) {
  const { rng, g, depth, features, start, exits, approaches, traps, sawSpeed } = input;
  const fakes = exits.slice(0, -1);
  const twistSaws: SawDef[] = [];
  let hunterSpeed: number | undefined;
  const fakeTriggers: { trigger: string; at: Vec }[] = [];
  if (depth >= TWIST_DEPTH) {
    const letters = [...TWIST_LETTERS];
    let reversed = false;
    let reverseUsed = false;
    let hunterLeaves = false;
    fakes.forEach((_, i) => {
      const trigger = String(i + 1);
      const from = approaches[i];
      const to = exits[i + 1];
      const cameFrom = i === 0 ? start : approaches[i - 1];
      fakeTriggers.push({ trigger, at: from });
      // Flipped controls and a twist hunter last one exit: the next fake exit takes them away.
      if (reversed) traps.push({ trigger, effect: 'reverseControls' });
      if (hunterLeaves) traps.push({ trigger, effect: 'despawnHunter' });
      reversed = false;
      hunterLeaves = false;

      // Each twist checks it fits the map, then applies itself; picked by weight among those that fit.
      const getTwists = (used: Set<Twist>) => {
        const twists: Partial<Record<Twist, () => void>> = {};
        const route = getRouteTiles(g, from, to);
        const lanes = getSawPaths(g).filter(
          (path) =>
            isFarFrom(from, path[0]) &&
            isFarFrom(from, path[path.length - 1]) &&
            crossesRoute(path, route)
        );
        if (lanes.length) {
          twists.saw = () => {
            twistSaws.push({ ...createSaws(rng, lanes, 1, sawSpeed)[0], trigger });
            traps.push({ trigger, effect: 'startSaws' });
          };
        }
        const shortcut = pickShortcut(g, from, to, exits);
        if (shortcut) {
          twists.shortcut = () => {
            const letter = letters.shift()!;
            g[shortcut.y][shortcut.x] = letter;
            traps.push({ trigger, effect: 'reveal', target: letter });
          };
        }
        const block = pickBlock(rng, g, from, to);
        if (block) {
          twists.block = () => {
            const letter = letters.shift()!;
            g[block.y][block.x] = letter;
            traps.push({ trigger, effect: 'block', target: letter });
          };
          twists.spikes = () => {
            const letter = letters.shift()!;
            const tiles = [block];
            g[block.y][block.x] = '^';
            for (let k = 1; k < TWIST_SPIKES; k++) {
              const next = pickBlock(rng, g, from, to);
              if (!next) break;
              g[next.y][next.x] = '^';
              tiles.push(next);
            }
            for (const t of tiles) g[t.y][t.x] = letter;
            traps.push({ trigger, effect: 'collapse', target: letter });
          };
        }
        const behind = pickBehind(rng, g, cameFrom, from, to);
        if (behind) {
          twists.behind = () => {
            const letter = letters.shift()!;
            g[behind.y][behind.x] = letter;
            traps.push({ trigger, effect: 'collapse', target: letter });
          };
        }
        const lair = pickInView(rng, g, from);
        const chasersAllowed = !features.has('ghosts') || depth >= BOTH_CHASERS_DEPTH;
        if (!features.has('hunter') && !hunterSpeed && chasersAllowed && lair) {
          twists.hunter = () => {
            g[lair.y][lair.x] = 'H';
            hunterSpeed = getHunterSpeed(depth);
            traps.push({ trigger, effect: 'spawnHunter' });
            hunterLeaves = true;
          };
        }
        if (!reverseUsed) {
          twists.reverse = () => {
            traps.push({ trigger, effect: 'reverseControls' });
            reversed = true;
            reverseUsed = true;
          };
        }
        for (const t of used) delete twists[t];
        return twists;
      };

      const used = new Set<Twist>();
      const count = depth >= TWIST_PAIR_DEPTH ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const twists = getTwists(used);
        const pool = (Object.keys(twists) as Twist[]).flatMap((t) =>
          Array<Twist>(TWIST_WEIGHTS[t]).fill(t)
        );
        if (!pool.length) break;
        const pick = pool[randomInt(rng, 0, pool.length - 1)];
        twists[pick]!();
        used.add(pick);
        // Block and spikes both close the same way: one per fake exit.
        if (pick === 'block' || pick === 'spikes') used.add(pick === 'block' ? 'spikes' : 'block');
      }
    });
  }
  return { twistSaws, hunterSpeed, fakeTriggers };
}
