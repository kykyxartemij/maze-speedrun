import type { LevelDef } from '@/models/game.models';

export const GHOST_HOUSE: LevelDef = {
  id: 'ghost-house',
  name: 'Ghost House',
  ghostSpeed: 4,
  ghostHeadStartMs: 3000,
  ghosts: [
    { kind: 'chaser', releaseMs: 3000, speed: 4.6 },
    { kind: 'ambusher', releaseMs: 0 },
    { kind: 'flanker', releaseMs: 500 },
    { kind: 'grey', releaseMs: 1000 },
  ],
  rows: [
    '#######################',
    '#..........#..........#',
    '#.###.####.#.####.###.#',
    '#.....................#',
    '#.###.#.#######.#.###.#',
    '#.....#....#....#.....#',
    '#####.####.#.####.#####',
    '#####.#.........#.#####',
    '#####.#.###=###.#.#####',
    'S.......#GG.GG#.......E',
    '#####.#.#######.#.#####',
    '#####.#.........#.#####',
    '#####.#.#######.#.#####',
    '#.....#....#....#.....#',
    '#.###.#.#######.#.###.#',
    '#.....................#',
    '#.###.####.#.####.###.#',
    '#..........#..........#',
    '#######################',
  ],
  labels: [
    { x: 11.5, y: 0.5, text: 'Ghosts chase you' },
    { x: 11.5, y: 18.5, text: 'Each ghost hunts its own way' },
  ],
};
