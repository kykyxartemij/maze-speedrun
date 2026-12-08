import type { GhostKind } from '@/models/game.models';

// Every tuning number of the endless generator, grouped by the rule it drives.

// Odd sizes: maze cells sit on odd coordinates, walls between them on even ones.
export const BASE_SIZE = { width: 25, height: 17 };

export const MAX_SIZE = { width: 41, height: 25 };

// Map grows one step (4 wide, 2 tall) every this many levels, up to MAX_SIZE.
export const SIZE_STEP_DEPTH = 3;

// Share of open tiles the route (spawn, every exit in turn) must cover; below it most of the map is skipped.
export const MIN_ROUTE_SHARE = 0.4;

export const LAYOUT_ATTEMPTS = 30;

// Fake exits sit at least this share of the map width away from the real exit.
export const FAKE_EXIT_SPREAD = 1 / 3;

// Share of corridor spikes turned into ledge spikes: one side only, a tight squeeze-past shortcut.
export const LEDGE_CHANCE = 0.2;

// Chance a spiky level also gets free-standing spike posts (one per base-map area): a small room to walk around.
export const POST_CHANCE = 0.5;

// Spike room: a patch of maze cleared and crossed by staggered spiked bars, a gap every `gapEvery` tiles.
export const SPIKE_ROOM = {
  chance: 0.3,
  fromDepth: 5,
  cells: { w: [3, 5], h: [3, 4] },
  gapEvery: 4,
};

// Tiles/s. Slow through the early levels, then creeps up.
export const HUNTER_SPEED = { slow: 1.5, slowUntilDepth: 20, perLevel: 0.05, max: 2.5 };

export const SAW_RADIUS = 0.9;

export const GHOST_KINDS: GhostKind[] = ['chaser', 'ambusher', 'flanker', 'grey'];

// From here the chaser roams the whole map; every other ghost keeps to its area.
export const ROAM_DEPTH = 12;

export const ROAMER: GhostKind = 'chaser';

// Ghost area size as a share of the map's open tiles; grows with depth. A lone area ghost gets more: nobody to share with.
export const AREA_SHARE = { base: 0.15, perLevel: 0.01, max: 0.3, soloScale: 1.5 };

export const MAX_AREAS_PER_TILE = 2;

export const AREA_ATTEMPTS = 20;

// Spawns hemmed in by walls, exits or other areas grow too small an area: skip them.
export const MIN_AREA_FILL = 0.8;

// Chance a fake exit also trolls with a ghost (wakes one or grows its area), and how much an area grows.
export const GHOST_TWIST_CHANCE = 0.5;

export const GROW_SCALE = 1.6;

// Floor ring around a wall island an area may swallow whole: up to this many tiles, once this share is already in.
export const LOOP_RING = { maxTiles: 48, minShareIn: 1 / 3 };

// Valid ghost placements compared per level: the one with the most two-area tiles on the shortest route wins.
export const PLACEMENT_CANDIDATES = 6;

// Tiles an area may share with others: keeps two-area zones small instead of whole double regions.
export const MAX_SHARED_TILES = 10;

// Fork: a route tile whose detour is at least this many steps longer. Two ghosts guard the fast way, a saw the detour.
export const FORK_MIN_DETOUR = 6;

export const FORK_TESTS = 40;

export const MAX_SHARED_PATH = 3;

export const FORK_CLEAR_STEPS = 3;

// Fork guards hem each other in: a smaller area is fine for them.
export const FORK_GUARD_FILL = 0.5;

// Placement score: two-area tiles on the shortest route count, ones in dead ends count against.
export const OVERLAP_SCORE = { onRoute: 10, offRoute: -1 };

// Ghost-free square (tiles each way) around the player's spawn.
export const START_CLEAR = 2;

// Ghost-free ring (tiles) around every exit; 2 from this map width up.
export const WIDE_GUARD_WIDTH = 33;

// Dead ends opened to loops: more with chasers around, most with a ghost that roams everywhere.
export const BRAID_CHANCE = { calm: 0.15, chased: 0.5, roamer: 0.7 };

export const EXIT_LETTERS = ['a', 'b', 'c'];

// Map chars for twist tiles, handed out in turn: a fake exit with two twists needs two.
export const TWIST_LETTERS = [...'defgijklmnopqrstuvwxyz'];

export const TWIST_DEPTH = 4;

// Twist kinds a fake exit can set off on top of moving the exit.
// Pick weights among the twists that fit. Shortcut and flipped controls are rare: the bot check favors them.
export const TWIST_WEIGHTS = {
  saw: 8,
  spikes: 6,
  hunter: 6,
  behind: 4,
  block: 4,
  shortcut: 2,
  reverse: 1,
} as const;

// Two twists per fake exit from here on.
export const TWIST_PAIR_DEPTH = 10;

// Third fake exit from here on.
export const THIRD_FAKE_DEPTH = 16;

// A twist hunter wakes within this many tiles each way of the trigger: on screen, not a surprise.
export const IN_VIEW_TILES = { x: 10, y: 7 };

// "Behind" spikes land this many steps back along the way the player came.
export const BEHIND_STEPS = { min: 2, max: 6 };

export const TWIST_SPIKES = 3;

export const MAX_ROUTE_TILES_UNDER_SAW = 2;

// A hunter twist wakes at least this far (tiles) from the fake exit that sets it off.
export const HUNTER_TWIST_DISTANCE = 8;

// Real exit sits within this many columns of the far wall, so a run crosses the map.
export const FAR_SIDE_TILES = 7;

// Steps off the whole run that make a part of the map a dead zone worth moving the real exit into.
export const DEAD_ZONE_STEPS = 8;

// A moved exit sits at least this share of the map width from the start: never a freebie.
export const DEAD_ZONE_START_SPREAD = 0.5;

export type Twist = keyof typeof TWIST_WEIGHTS;

export type Feature = 'spikes' | 'fakeExit' | 'saws' | 'hunter' | 'ghosts';

// Depth at which each hazard joins the pool; deeper levels mix more of them.
export const UNLOCK_DEPTH: Record<Feature, number> = {
  spikes: 1,
  fakeExit: 2,
  saws: 3,
  hunter: 5,
  ghosts: 6,
};

// Hunter and ghosts together only from here on: before that, one kind of chaser per level.
export const BOTH_CHASERS_DEPTH = 15;

// Hazard kinds one level may mix; all five at once on a big map is noise, not difficulty.
export const MAX_FEATURES = 4;

// ==== Speeds ====

/** Hunter, tiles/s: slow through the early levels, then creeps up. Cuts through walls, so stays well below player speed. */
export const getHunterSpeed = (depth: number) =>
  Math.min(
    HUNTER_SPEED.slow + Math.max(depth - HUNTER_SPEED.slowUntilDepth, 0) * HUNTER_SPEED.perLevel,
    HUNTER_SPEED.max
  );

/** Saws, tiles/s. */
export const getSawSpeed = (depth: number) => Math.min(1.5 + depth * 0.1, 3.5);

/** Ghosts, tiles/s. */
export const getGhostSpeed = (depth: number) => Math.min(3 + depth * 0.05, 4);
