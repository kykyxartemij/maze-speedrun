// ==== Geometry ====

/** Tile units: 1 = one tile; x.5 = tile center. */
export type Vec = { x: number; y: number };

export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * hidden: wall until revealed. gate: blocks the player, not ghosts.
 * fakePit / fakeWall / invisibleWall: look like pit / wall / floor, act like floor / floor / wall.
 */
export type Tile =
  | 'floor'
  | 'wall'
  | 'hidden'
  | 'pit'
  | 'ledgePit'
  | 'gate'
  | 'fakePit'
  | 'fakeWall'
  | 'invisibleWall';

export type Grid = { width: number; height: number; tiles: Tile[] };

// ==== Level definition ====

export type TrapEffect =
  | 'collapse'
  | 'reveal'
  | 'block'
  | 'reverseControls'
  | 'moveExit'
  | 'startSaws'
  | 'spawnHunter'
  | 'despawnHunter';

/** Fires once when the player center enters a tile drawn with `trigger`. */
export type TrapDef = {
  trigger: string;
  effect: TrapEffect;
  /** Map chars of the affected tiles; several chars hit all of them. */
  target?: string;
  /** Fires this long after the trigger instead of at once. */
  delayMs?: number;
  /** Target tiles change one line at a time, from the far side toward `direction`, `stepMs` apart. */
  wave?: { direction: Direction; stepMs: number };
};

export type SawDef = {
  path: Vec[];
  speed: number;
  radius: number;
  /** Without one, starts on the first move. */
  trigger?: string;
};

export type GhostKind = 'chaser' | 'ambusher' | 'flanker' | 'grey';

/** Matched to the map's G tiles in reading order. */
export type GhostDef = {
  kind: GhostKind;
  releaseMs: number;
  /** Overrides the level ghostSpeed. */
  speed?: number;
  /** Connected tiles the ghost never leaves; it chases only while the player is on one. None = whole map. */
  territory?: Vec[];
  /** Asleep (unseen, harmless) until this trigger fires. */
  wakeOn?: string;
  /** Territory swaps to this bigger one once the trigger fires. */
  grows?: { trigger: string; territory: Vec[] };
};

/** Text drawn on the map; x/y = text center in tile units. */
export type LevelLabel = { x: number; y: number; text: string };

export type LevelDef = {
  id: string;
  name: string;
  rows: string[];
  tutorial?: boolean;
  hunterSpeed?: number;
  traps?: TrapDef[];
  saws?: SawDef[];
  ghosts?: GhostDef[];
  ghostSpeed?: number;
  ghostHeadStartMs?: number;
  labels?: LevelLabel[];
};

/** null level = slot not made yet. */
export type LevelSlot = { number: number; level: LevelDef | null };

/** tags = map char per tile, so traps find their tiles. */
export type Maze = Grid & {
  tags: string[];
  start: Vec;
  exit: Vec;
  hunter: Vec | null;
  ghostSpawns: Vec[];
  /** Tile ghosts aim for to leave the house: just above the gate. */
  houseExit: Vec | null;
  /** E plus every moveExit target: every place the exit can be. */
  exits: Vec[];
  /** Per ghost: tile indexes of its territory; null = roams the whole map. */
  ghostAreas: (Set<number> | null)[];
  /** Per ghost: its grown territory, if it has one. */
  ghostGrownAreas: (Set<number> | null)[];
};

// ==== Run state ====

export type RunStatus = 'ready' | 'running' | 'won' | 'dead';

export type DeathCause = 'hunter' | 'saw' | 'pit' | 'ghost';

export type GhostMode = 'scatter' | 'chase';

/** Moves tile to tile: position = lerp(from, to, progress). */
export type GhostRun = {
  from: Vec;
  to: Vec;
  progress: number;
  outside: boolean;
  stillMs: number;
};

export type Run = {
  status: RunStatus;
  deathCause: DeathCause | null;
  pos: Vec;
  facing: Vec;
  stride: number;
  hunter: Vec | null;
  ghosts: GhostRun[];
  ghostMode: GhostMode;
  tiles: Tile[];
  exit: Vec;
  reversed: boolean;
  fired: string[];
  pending: { trap: number; at: number; step?: number }[];
  sawsSince: (number | null)[];
  startedAt: number | null;
  finishedAt: number | null;
};
