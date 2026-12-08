import type { LevelDef } from '@/models/game.models';

export const TUTORIAL: LevelDef = {
  id: 'tutorial',
  name: 'Tutorial',
  tutorial: true,
  rows: [
    '#################',
    '#S..............#',
    '###############.#',
    '#...............#',
    '#.###############',
    '#..............E#',
    '#################',
  ],
  labels: [
    { x: 8.5, y: 0.5, text: 'WASD or arrows to move' },
    { x: 7.5, y: 2.5, text: 'Timer starts on your first move' },
    { x: 9, y: 4.5, text: 'R restart  ·  Esc menu' },
    { x: 8.5, y: 6.5, text: 'Reach the green exit' },
  ],
};
