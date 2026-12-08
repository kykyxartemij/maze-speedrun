import type { LevelSlot } from '@/models/game.models';
import { GHOST_HOUSE } from './ghostHouse';
import { HUNTED } from './hunted';
import { LABYRINTH } from './labyrinth';
import { SAWMILL } from './sawmill';
import { SHORTCUTS } from './shortcuts';
import { TRUST_ISSUES } from './trustIssues';
import { TUTORIAL } from './tutorial';

export const LEVEL_SLOTS: LevelSlot[] = [
  TUTORIAL,
  SHORTCUTS,
  SAWMILL,
  TRUST_ISSUES,
  LABYRINTH,
  GHOST_HOUSE,
  HUNTED,
].map((level, i) => ({ number: i + 1, level }));

export function getNextPlayableSlot(number: number): LevelSlot | null {
  return LEVEL_SLOTS.find((s) => s.number > number && s.level !== null) ?? null;
}
