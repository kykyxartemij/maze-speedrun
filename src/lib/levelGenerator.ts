import type { LevelDef, TrapDef } from '@/models/game.models';
import { createRng, shuffle, type Rng } from './random';
import { pickGhostKinds, placeGhosts } from './generator/ghostAreas';
import { getCells, getRouteTiles, keyOf } from './generator/grid';
import { buildLayout, getMapSize } from './generator/layout';
import {
  BASE_SIZE,
  BOTH_CHASERS_DEPTH,
  BRAID_CHANCE,
  EXIT_LETTERS,
  LAYOUT_ATTEMPTS,
  MAX_FEATURES,
  MIN_ROUTE_SHARE,
  ROAMER,
  ROAM_DEPTH,
  UNLOCK_DEPTH,
  getGhostSpeed,
  getHunterSpeed,
  getSawSpeed,
  type Feature,
} from './generator/rules';
import { createSaws, crossesRoute, getSawPaths, isFarFrom } from './generator/saws';
import { addExitTwists } from './generator/twists';

/** Hazard kinds for one level: unlocked by depth, more of them deeper, capped at MAX_FEATURES. */
function pickFeatures(rng: Rng, depth: number): Set<Feature> {
  const unlocked = (Object.keys(UNLOCK_DEPTH) as Feature[]).filter((f) => depth >= UNLOCK_DEPTH[f]);
  const featureCount = Math.min(unlocked.length, 1 + Math.floor(depth / 3), MAX_FEATURES);
  const features = new Set(shuffle(rng, unlocked).slice(0, featureCount));
  if (depth < BOTH_CHASERS_DEPTH && features.has('hunter') && features.has('ghosts')) {
    features.delete(rng() < 0.5 ? 'hunter' : 'ghosts');
  }
  return features;
}

/** Random maze level for endless mode; harder hazards and a bigger map as depth grows. May be unwinnable: check it. */
export function generateLevel(seed: number, depth: number): LevelDef {
  const rng = createRng(seed);
  const size = getMapSize(rng, depth);
  const area = (size.width * size.height) / (BASE_SIZE.width * BASE_SIZE.height);

  const features = pickFeatures(rng, depth);

  const ghostKinds = features.has('ghosts') ? pickGhostKinds(rng, depth, features) : [];
  const braidChance =
    ghostKinds.includes(ROAMER) && depth >= ROAM_DEPTH
      ? BRAID_CHANCE.roamer
      : features.has('ghosts') || features.has('hunter')
        ? BRAID_CHANCE.chased
        : BRAID_CHANCE.calm;

  let layout = buildLayout(rng, size, depth, features, braidChance);
  for (let attempt = 1; attempt < LAYOUT_ATTEMPTS && layout.share < MIN_ROUTE_SHARE; attempt++) {
    const next = buildLayout(rng, size, depth, features, braidChance);
    if (next.share > layout.share) layout = next;
  }
  const { g, start, exits, approaches, startDist, maxDist } = layout;

  const traps: TrapDef[] = [];
  exits.forEach((cell, i) => {
    g[cell.y][cell.x] = i === 0 ? 'E' : EXIT_LETTERS[i - 1];
    if (i === exits.length - 1) return;
    const trigger = String(i + 1);
    g[approaches[i].y][approaches[i].x] = trigger;
    traps.push({ trigger, effect: 'moveExit', target: EXIT_LETTERS[i] });
  });
  g[start.y][start.x] = 'S';
  const runRoute = new Set(
    [start, ...exits]
      .slice(1)
      .flatMap((stop, i) => [...getRouteTiles(g, [start, ...exits][i], stop)])
  );

  const sawSpeed = getSawSpeed(depth);
  const twistResult = addExitTwists({
    rng,
    g,
    depth,
    features,
    start,
    exits,
    approaches,
    traps,
    sawSpeed,
  });
  const { twistSaws, fakeTriggers } = twistResult;
  let { hunterSpeed } = twistResult;

  const farCells = shuffle(
    rng,
    getCells(g).filter(
      (c) => g[c.y][c.x] === '.' && (startDist.get(keyOf(c)) ?? 0) >= maxDist * 0.5
    )
  );
  if (features.has('hunter') && farCells.length) {
    const h = farCells.pop()!;
    g[h.y][h.x] = 'H';
    hunterSpeed = getHunterSpeed(depth);
  }
  const { ghosts, detour } = placeGhosts(
    rng,
    g,
    ghostKinds.slice(0, hunterSpeed ? 2 : 3),
    farCells,
    depth,
    [start, ...exits],
    fakeTriggers
  );
  const saws = features.has('saws')
    ? createSaws(
        rng,
        getSawPaths(g).filter((path) => isFarFrom(start, path[0]) && crossesRoute(path, runRoute)),
        Math.round(Math.min(1 + Math.floor(depth / 4), 4) * Math.sqrt(area)),
        sawSpeed
      )
    : [];

  // The safe way around two ghosts isn't free: a saw crosses it.
  const detourSaw = detour.size
    ? createSaws(
        rng,
        getSawPaths(g).filter((path) => isFarFrom(start, path[0]) && crossesRoute(path, detour)),
        1,
        sawSpeed
      )
    : [];

  return {
    id: `endless-${seed}`,
    name: `Level ${depth}`,
    rows: g.map((row) => row.join('')),
    traps,
    saws: [...saws, ...twistSaws, ...detourSaw],
    ghosts,
    ghostSpeed: getGhostSpeed(depth),
    hunterSpeed,
  };
}
