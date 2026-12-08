export const GAME_TITLE = 'OrangeBallMaze';

// Units: tiles, tiles per second. Corridors are 1 tile wide.
export const PLAYER_RADIUS = 0.3;
export const PLAYER_SPEED = 5;
/** From a standstill: starts at this share of PLAYER_SPEED, full speed after PLAYER_ACCEL_TILES. */
export const PLAYER_START_SPEED = 0.7;
export const PLAYER_ACCEL_TILES = 1;
export const HUNTER_RADIUS = 0.9;
export const DEFAULT_HUNTER_SPEED = 2;
export const GHOST_RADIUS = 0.4;
export const DEFAULT_GHOST_SPEED = 3.5;

/** Max visible area; bigger levels scroll with the player. */
export const VIEWPORT_TILES = { width: 25, height: 19 };
export const TILE_PX = 32;
/** Every level sits centered in this box, so screens don't jump between levels. */
export const STAGE_PX = {
  width: VIEWPORT_TILES.width * TILE_PX,
  height: VIEWPORT_TILES.height * TILE_PX,
};

/** Frame time cap, s: a background tab would resume with a huge dt. */
export const MAX_FRAME_DT = 0.05;
