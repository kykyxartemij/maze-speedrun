'use client';

import { useSyncExternalStore } from 'react';
import {
  EMPTY_BEST_TIMES,
  getBestTimes,
  subscribeBestTimes,
  type BestTimes,
} from '@/lib/bestTimes';

/** Best time per level id, in ms. Empty during prerender, filled on the client. */
export function useGetBestTimes(): BestTimes {
  return useSyncExternalStore(subscribeBestTimes, getBestTimes, () => EMPTY_BEST_TIMES);
}
