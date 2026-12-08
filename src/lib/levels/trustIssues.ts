import type { LevelDef, SawDef } from '@/models/game.models';

const pillar = (x: number, from: number, to: number, speed: number): SawDef => ({
  path: [
    { x, y: from },
    { x, y: to },
  ],
  speed,
  radius: 0.9,
});

export const TRUST_ISSUES: LevelDef = {
  id: 'trust-issues',
  name: 'Trust Issues',
  rows: [
    '#########################',
    '#a2.....................#',
    '############.##########.#',
    '###..........##########.#',
    '###.###################.#',
    '###.................###.#',
    '###################h###.#',
    'eS..................1E#.#',
    '#v#####################.#',
    '#v#.....................#',
    '#v#.#####################',
    '#v#...................###',
    '#v###################.###',
    '#b3...................###',
    '#########################',
  ],
  labels: [
    { x: 12.5, y: 0.5, text: 'Not every exit is real' },
    { x: 12.5, y: 14.5, text: 'Trust nothing' },
  ],
  traps: [
    { trigger: '1', effect: 'moveExit', target: 'a' },
    { trigger: '1', effect: 'reverseControls' },
    { trigger: '1', effect: 'reveal', target: 'h' },
    { trigger: '2', effect: 'moveExit', target: 'b' },
    { trigger: '2', effect: 'reverseControls' },
    { trigger: '2', effect: 'startSaws' },
    { trigger: '3', effect: 'moveExit', target: 'e' },
    { trigger: '3', effect: 'reverseControls' },
    { trigger: '3', effect: 'reveal', target: 've' },
  ],
  saws: [
    {
      path: [
        { x: -0.5, y: 1.5 },
        { x: 23.5, y: 1.5 },
      ],
      speed: 3,
      radius: 0.9,
      trigger: '2',
    },
    pillar(9.5, 9.5, 13.5, 3),
    pillar(16.5, 13.5, 9.5, 3.5),
  ],
};
