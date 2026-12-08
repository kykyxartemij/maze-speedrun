import { getEndlessLevel } from '@/lib/endless';
import type { LevelDef } from '@/models/game.models';

export type EndlessRequest = { seed: number; depth: number };
export type EndlessResponse = { seed: number; depth: number; level: LevelDef };

// Bot checks take seconds on deep levels.
addEventListener('message', (e: MessageEvent<EndlessRequest>) => {
  const { seed, depth } = e.data;
  const response: EndlessResponse = { seed, depth, level: getEndlessLevel(seed, depth) };
  postMessage(response);
});
