import type { LevelDef } from '@/models/game.models';
import { playLevelWithBot } from './bot';
import { generateLevel } from './levelGenerator';
import { parseLevel } from './maze';
import { mixSeed } from './random';

const ATTEMPTS_PER_TIER = 30;

/** Endless level for seed + depth, finished by the bot before anyone sees it. Same inputs, same level. */
export function getEndlessLevel(seed: number, depth: number): LevelDef {
  const name = `Level ${depth}`;
  // Out of attempts: retry one tier easier. Tier 0 is a bare maze, always finishable.
  for (let tier = depth; tier > 0; tier--) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_TIER; attempt++) {
      const level = generateLevel(mixSeed(seed, depth, tier, attempt), tier);
      if (playLevelWithBot(parseLevel(level), level).won) return { ...level, name };
    }
  }
  return { ...generateLevel(mixSeed(seed, depth), 0), name };
}

/** Fresh 6-digit seed for a new endless run. */
export const createEndlessSeed = () => Math.floor(100000 + Math.random() * 900000);
