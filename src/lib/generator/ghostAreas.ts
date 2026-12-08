import type { GhostDef, GhostKind, Vec } from '@/models/game.models';
import { isTunnelArea } from '../areaShape';
import { randomInt, shuffle, type Rng } from '../random';
import {
  DIRS,
  add,
  fromKey,
  getCells,
  getDistances,
  getRouteTiles,
  isInner,
  isOpen,
  keyOf,
  type Area,
  type Grid,
} from './grid';
import {
  AREA_ATTEMPTS,
  AREA_SHARE,
  FORK_CLEAR_STEPS,
  FORK_GUARD_FILL,
  FORK_MIN_DETOUR,
  FORK_TESTS,
  GHOST_KINDS,
  GHOST_TWIST_CHANCE,
  GROW_SCALE,
  HUNTER_TWIST_DISTANCE,
  LOOP_RING,
  MAX_AREAS_PER_TILE,
  MAX_SHARED_PATH,
  MAX_SHARED_TILES,
  MIN_AREA_FILL,
  OVERLAP_SCORE,
  PLACEMENT_CANDIDATES,
  ROAMER,
  ROAM_DEPTH,
  START_CLEAR,
  TWIST_LETTERS,
  UNLOCK_DEPTH,
  WIDE_GUARD_WIDTH,
  type Feature,
  type Twist,
} from './rules';
import { pickShortcut } from './twists';

// Ghost areas: where each ghost may go, and the rules that keep two ghosts fair.

export function pickGhostKinds(rng: Rng, depth: number, features: Set<Feature>): GhostKind[] {
  const count = Math.min(depth >= 12 ? 3 : depth >= 8 ? 2 : 1, features.has('hunter') ? 2 : 3);
  const kinds = depth >= ROAM_DEPTH ? GHOST_KINDS : GHOST_KINDS.filter((k) => k !== ROAMER);
  return shuffle(rng, kinds).slice(0, count);
}

/**
 * Ghost area: tiles flooded out from the spawn along corridors (any shape, always connected)
 * until it holds `target` tiles. Skips tiles already under two areas and the `banned` ones.
 */
/** Walkable floor rings around small wall islands: loops to circle a ghost around. */
export function getLoopRings(g: Grid): Area[] {
  const seen = new Set<number>();
  const rings: Area[] = [];
  const isWall = (p: Vec) => g[p.y]?.[p.x] === '#';
  const onOutline = (p: Vec) =>
    p.x === 0 || p.y === 0 || p.x === g[0].length - 1 || p.y === g.length - 1;
  for (let y = 1; y < g.length - 1; y++) {
    for (let x = 1; x < g[0].length - 1; x++) {
      if (!isWall({ x, y }) || seen.has(keyOf({ x, y }))) continue;
      const island: Vec[] = [{ x, y }];
      seen.add(keyOf({ x, y }));
      let touchesOutline = false;
      for (let i = 0; i < island.length; i++) {
        for (const n of DIRS.map((d) => add(island[i], d))) {
          if (!isWall(n) || seen.has(keyOf(n))) continue;
          if (onOutline(n)) touchesOutline = true;
          seen.add(keyOf(n));
          island.push(n);
        }
      }
      if (touchesOutline) continue;
      const islandKeys = new Set(island.map(keyOf));
      const ring: Area = new Set();
      for (const p of island)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const n = { x: p.x + dx, y: p.y + dy };
            if (!islandKeys.has(keyOf(n))) ring.add(keyOf(n));
          }
      const walkable = [...ring].every((k) => {
        const p = fromKey(k);
        return isOpen(g, p) && !TWIST_LETTERS.includes(g[p.y][p.x]);
      });
      if (walkable && ring.size <= LOOP_RING.maxTiles) rings.push(ring);
    }
  }
  return rings;
}

export function growArea(
  rng: Rng,
  g: Grid,
  seed: Area,
  target: number,
  isBanned: (p: Vec) => boolean,
  areas: Area[],
  loops: Area[],
  maxShared = MAX_SHARED_TILES
): Area {
  const area: Area = new Set(seed);
  let shared = 0;
  const isFree = (p: Vec) => {
    if (!isInner(g, p) || g[p.y][p.x] === '#' || isBanned(p)) return false;
    const under = areas.filter((a) => a.has(keyOf(p))).length;
    return under === 0 || (under < MAX_AREAS_PER_TILE && shared < maxShared);
  };
  const take = (k: number) => {
    if (areas.some((a) => a.has(k))) shared++;
    area.add(k);
  };
  const queue = [...seed].map(fromKey);
  while (queue.length && area.size < target) {
    const p = queue.shift()!;
    for (const d of shuffle(rng, DIRS)) {
      const n = add(p, d);
      if (area.size >= target || area.has(keyOf(n)) || !isFree(n)) continue;
      take(keyOf(n));
      queue.push(n);
    }
  }
  // A loop half in the area is a dead end for the ghost: take the whole ring so both can circle it.
  for (const ring of loops) {
    const ringTiles = [...ring];
    const inside = ringTiles.filter((k) => area.has(k)).length;
    if (
      inside >= ringTiles.length * LOOP_RING.minShareIn &&
      ringTiles.every((k) => area.has(k) || isFree(fromKey(k)))
    ) {
      ringTiles.forEach((k) => !area.has(k) && take(k));
    }
  }
  return area;
}

/**
 * Every leg (spawn, then each exit in turn) has a way that avoids tiles under two ghost areas,
 * squeezing past ledge spikes if it must: two ghosts can never pin the player on the only way.
 */
export function canDodgeOverlaps(g: Grid, stops: Vec[], isOverlap: (p: Vec) => boolean): boolean {
  return stops.slice(1).every((to, i) => getDodgePath(g, stops[i], to, isOverlap) !== null);
}

/** Shortest way between two tiles that never steps on a two-area tile; null if there is none. */
export function getDodgePath(
  g: Grid,
  from: Vec,
  to: Vec,
  isOverlap: (p: Vec) => boolean
): Vec[] | null {
  // Twist tiles may close once a fake exit fires: the way around can't count on them.
  const isWalkable = (p: Vec) =>
    isInner(g, p) && !TWIST_LETTERS.includes(g[p.y][p.x]) && (isOpen(g, p) || g[p.y][p.x] === ':');
  const cameFrom = new Map<number, Vec | null>([[keyOf(from), null]]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift()!;
    if (keyOf(p) === keyOf(to)) {
      const path: Vec[] = [];
      for (let at: Vec | null = p; at; at = cameFrom.get(keyOf(at)) ?? null) path.push(at);
      return path.reverse();
    }
    for (const d of DIRS) {
      const n = add(p, d);
      if (cameFrom.has(keyOf(n)) || !isWalkable(n) || isOverlap(n)) continue;
      cameFrom.set(keyOf(n), p);
      queue.push(n);
    }
  }
  return null;
}

/** No natural fork: opens the wall that cuts a leg shortest. The old way becomes the detour. */
export function carveFork(g: Grid, stops: Vec[]): Vec | null {
  let best: Vec | null = null;
  let bestGain = FORK_MIN_DETOUR - 1;
  for (let i = 1; i < stops.length; i++) {
    const [from, to] = [stops[i - 1], stops[i]];
    const wall = pickShortcut(g, from, to, stops.slice(1));
    if (!wall) continue;
    const base = getDistances(g, from).get(keyOf(to))!;
    g[wall.y][wall.x] = '.';
    const gain = base - (getDistances(g, from).get(keyOf(to)) ?? base);
    g[wall.y][wall.x] = '#';
    if (gain > bestGain) [best, bestGain] = [wall, gain];
  }
  if (best) g[best.y][best.x] = '.';
  return best;
}

/** Tiles a ghost walks from one tile to another, avoiding banned ones; null if it can't get there. */
export function getGhostPath(
  g: Grid,
  from: Vec,
  to: Vec,
  isBanned: (p: Vec) => boolean
): Area | null {
  const cameFrom = new Map<number, number | null>([[keyOf(from), null]]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift()!;
    if (keyOf(p) === keyOf(to)) {
      const path: Area = new Set();
      for (let k: number | null = keyOf(p); k !== null; k = cameFrom.get(k) ?? null) path.add(k);
      return path;
    }
    for (const d of DIRS) {
      const n = add(p, d);
      if (cameFrom.has(keyOf(n)) || !isInner(g, n) || g[n.y][n.x] === '#' || isBanned(n)) continue;
      cameFrom.set(keyOf(n), keyOf(p));
      queue.push(n);
    }
  }
  return null;
}

/** Route tiles with a detour at least FORK_MIN_DETOUR steps longer: where a fast risky way pays off. */
export function getForks(rng: Rng, grid: Grid, stops: Vec[], isBanned: (p: Vec) => boolean): Vec[] {
  // Same view as the way-around check: tiles a twist may close don't count as a way.
  const g = grid.map((row) => row.map((ch) => (TWIST_LETTERS.includes(ch) ? '#' : ch)));
  const forks: Vec[] = [];
  stops.slice(1).forEach((to, i) => {
    const from = stops[i];
    const fromDist = getDistances(g, from);
    const toDist = getDistances(g, to);
    const base = fromDist.get(keyOf(to));
    if (base === undefined) return;
    const onRoute = shuffle(rng, [...getRouteTiles(g, from, to)].map(fromKey)).filter((p) => {
      const a = fromDist.get(keyOf(p)) ?? 0;
      const b = toDist.get(keyOf(p)) ?? 0;
      return g[p.y][p.x] === '.' && a >= 3 && b >= 3 && !isBanned(p);
    });
    for (const p of onRoute.slice(0, FORK_TESTS)) {
      // Guards overlap on the fork and its neighbours: the detour must survive losing all of them.
      const blocked = [p, ...DIRS.map((d) => add(p, d))].filter((t) => g[t.y][t.x] === '.');
      blocked.forEach((t) => (g[t.y][t.x] = '#'));
      const detour = getDistances(g, from).get(keyOf(to));
      blocked.forEach((t) => (g[t.y][t.x] = '.'));
      if (detour !== undefined && detour - base >= FORK_MIN_DETOUR) forks.push(p);
    }
  });
  return forks;
}

/** Ghosts with areas: at most two areas over any tile, always a way to each exit around the overlaps. Drops ghosts that don't fit. */
export function placeGhosts(
  rng: Rng,
  g: Grid,
  kinds: GhostKind[],
  cells: Vec[],
  depth: number,
  stops: Vec[],
  triggers: { trigger: string; at: Vec }[]
): { ghosts: GhostDef[]; detour: Set<number> } {
  const [start, ...exits] = stops;
  const guard = g[0].length >= WIDE_GUARD_WIDTH ? 2 : 1;
  const near = (a: Vec, b: Vec, r: number) =>
    Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= r;
  const isBanned = (p: Vec) => near(p, start, START_CLEAR) || exits.some((e) => near(p, e, guard));
  const open = g.flat().filter((ch) => ch !== '#').length;
  const loops = getLoopRings(g);
  const share = Math.min(
    AREA_SHARE.base + Math.max(depth - UNLOCK_DEPTH.ghosts, 0) * AREA_SHARE.perLevel,
    AREA_SHARE.max
  );
  const route = new Set(stops.slice(1).flatMap((to, i) => [...getRouteTiles(g, stops[i], to)]));
  const forks = getForks(rng, g, stops, isBanned);
  const carved = !forks.length && kinds.length >= 2 ? carveFork(g, stops) : null;
  if (carved) forks.push(carved);
  // Fork guards may spawn anywhere a fair distance from the start, not just the far half.
  const forkCells = getCells(g).filter(
    (c) => g[c.y][c.x] === '.' && Math.hypot(c.x - start.x, c.y - start.y) >= HUNTER_TWIST_DISTANCE
  );
  type Placement = { placing: GhostKind[]; spawns: Vec[]; areas: (Area | null)[]; score: number };
  for (let count = kinds.length; count > 0; count--) {
    let best: Placement | null = null;
    let found = 0;
    for (let attempt = 0; attempt < AREA_ATTEMPTS && found < PLACEMENT_CANDIDATES; attempt++) {
      const placing = kinds.slice(0, count);
      const solo = placing.filter((k) => k !== ROAMER || depth < ROAM_DEPTH).length === 1;
      const target = Math.round(open * share * (solo ? AREA_SHARE.soloScale : 1));
      // Every other try aims at a fork; the rest stay random so a bad fork never costs a ghost.
      const fork =
        forks.length && count >= 2 && attempt % 2 === 0
          ? forks[(attempt / 2) % forks.length]
          : null;
      const forkDist = fork ? getDistances(g, fork) : null;
      const isNearFork = (p: Vec) =>
        isBanned(p) || (forkDist?.get(keyOf(p)) ?? Infinity) <= FORK_CLEAR_STEPS;
      const byFork = (c: Vec) => (fork ? Math.abs(c.x - fork.x) + Math.abs(c.y - fork.y) : 0);
      // Near a fork first: two areas around it overlap right on the fast way.
      const pool = shuffle(rng, fork ? forkCells : cells)
        .filter((c) => !isBanned(c))
        .sort((a, b) => byFork(a) - byFork(b));
      const spawns: Vec[] = [];
      const areas: (Area | null)[] = [];
      for (const kind of placing) {
        const roams = kind === ROAMER && depth >= ROAM_DEPTH;
        const aimsAtFork = fork && areas.filter(Boolean).length < 2;
        const placed = areas.filter((a): a is Area => !!a);
        let area: Area | null = null;
        const spawn = pool.find((c) => {
          if (spawns.some((sp) => keyOf(sp) === keyOf(c))) return false;
          if (roams) return true;
          if (placed.filter((a) => a.has(keyOf(c))).length >= MAX_AREAS_PER_TILE) return false;
          // The first two areas grow from the way to the fork, so both surely cover it.
          const toFork = aimsAtFork ? getGhostPath(g, c, fork, isBanned) : null;
          if (aimsAtFork && (!toFork || toFork.size > target / 2)) return false;
          // Second guard comes at the fork from another side: a long shared stretch would block the detour too.
          const shared = toFork
            ? [...toFork].filter((k) => placed.some((a) => a.has(k))).length
            : 0;
          if (shared > MAX_SHARED_PATH) return false;
          // Fork guards overlap only where their ways meet, nowhere else.
          // Growth stays clear of the fork too, so the other guard can still come in from its side.
          const grown = toFork
            ? growArea(rng, g, toFork, target, isNearFork, placed, loops, 0)
            : growArea(
                rng,
                g,
                new Set([keyOf(c)]),
                target,
                isBanned,
                placed,
                loops,
                fork ? 0 : undefined
              );
          area = grown;
          return (
            grown.size >= target * (toFork ? FORK_GUARD_FILL : MIN_AREA_FILL) &&
            !isTunnelArea([...grown].map(fromKey), (x, y) => grown.has(keyOf({ x, y })))
          );
        });
        if (!spawn) break;
        spawns.push(spawn);
        areas.push(area);
      }
      if (spawns.length < count) continue;
      const isOverlap = (p: Vec) => areas.filter((a) => a?.has(keyOf(p))).length >= 2;
      if (!canDodgeOverlaps(g, stops, isOverlap)) continue;
      found++;
      // Two-area tiles on the shortest route make a real choice: fast through two ghosts, or around.
      const overlaps = new Set(
        areas.flatMap((a) => [...(a ?? [])]).filter((k) => isOverlap(fromKey(k)))
      );
      const onRoute = [...overlaps].filter((k) => route.has(k)).length;
      const score =
        onRoute * OVERLAP_SCORE.onRoute + (overlaps.size - onRoute) * OVERLAP_SCORE.offRoute;
      if (!best || score > best.score) best = { placing, spawns, areas, score };
      if (count < 2) break;
    }
    if (best) {
      const { placing, spawns, areas } = best;
      const isOverlap = (p: Vec) => areas.filter((a) => a?.has(keyOf(p))).length >= 2;
      const detour = new Set(
        stops
          .slice(1)
          .flatMap((to, i) =>
            [...getRouteTiles(g, stops[i], to)].some((k) => isOverlap(fromKey(k)))
              ? (getDodgePath(g, stops[i], to, isOverlap) ?? []).map(keyOf)
              : []
          )
      );
      spawns.forEach((sp) => (g[sp.y][sp.x] = 'G'));
      const twists = addGhostTwists(rng, g, spawns, areas, stops, triggers, isBanned, loops);
      const toTiles = (a: Area) => [...a].map(fromKey);
      // The maze reads G tiles row by row: defs must follow that order to keep their areas.
      const ghosts = placing
        .map((kind, n) => ({ kind, n, k: keyOf(spawns[n]) }))
        .sort((x, y) => x.k - y.k)
        .map(({ kind, n }, order): GhostDef => {
          const area = areas[n];
          const { wakeOn, grows } = twists[n];
          return {
            kind,
            releaseMs: 1500 * (order + 1),
            ...(area ? { territory: toTiles(area) } : {}),
            ...(wakeOn ? { wakeOn } : {}),
            ...(grows ? { grows: { trigger: grows.trigger, territory: toTiles(grows.area) } } : {}),
          };
        });
      return { ghosts, detour };
    }
  }
  return { ghosts: [], detour: new Set() };
}

export type GhostTwist = { wakeOn?: string; grows?: { trigger: string; area: Area } };

/**
 * Fake exits that troll with ghosts: wake a hidden one far from the trigger, or grow one's area.
 * A grown area keeps every rule a placed one has (exit rings, two areas per tile, a way around).
 */
export function addGhostTwists(
  rng: Rng,
  g: Grid,
  spawns: Vec[],
  areas: (Area | null)[],
  stops: Vec[],
  triggers: { trigger: string; at: Vec }[],
  isBanned: (p: Vec) => boolean,
  loops: Area[]
): GhostTwist[] {
  const twists: GhostTwist[] = areas.map(() => ({}));
  const current = (m: number) => twists[m].grows?.area ?? areas[m];
  for (const { trigger, at } of triggers) {
    if (rng() >= GHOST_TWIST_CHANCE) continue;
    const free = areas.flatMap((a, n) => (a && !twists[n].wakeOn && !twists[n].grows ? [n] : []));
    if (!free.length) break;
    const n = free[randomInt(rng, 0, free.length - 1)];
    const far = Math.hypot(spawns[n].x - at.x, spawns[n].y - at.y) >= HUNTER_TWIST_DISTANCE;
    if (far && rng() < 0.5) {
      twists[n].wakeOn = trigger;
      continue;
    }
    const base = areas[n]!;
    const others = areas.flatMap((_, m) =>
      m === n ? [] : [current(m)].filter((a): a is Area => !!a)
    );
    const bigger = growArea(rng, g, base, base.size * GROW_SCALE, isBanned, others, loops);
    const isOverlap = (p: Vec) =>
      areas.filter((_, m) => (m === n ? bigger : current(m))?.has(keyOf(p))).length >= 2;
    if (bigger.size > base.size && canDodgeOverlaps(g, stops, isOverlap)) {
      twists[n].grows = { trigger, area: bigger };
    }
  }
  return twists;
}
