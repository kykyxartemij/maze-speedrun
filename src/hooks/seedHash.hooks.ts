'use client';

import { useSyncExternalStore } from 'react';
import { getDepthHash, getSeedHash, subscribeSeedHash } from '@/lib/seedHash';

/** Endless seed from the URL hash; null during prerender and when there is none. */
export function useGetSeedHash(): number | null {
  return useSyncExternalStore(subscribeSeedHash, getSeedHash, () => null);
}

/** Endless level from the URL hash; 1 during prerender and when the hash has none. */
export function useGetDepthHash(): number {
  return useSyncExternalStore(subscribeSeedHash, getDepthHash, () => 1);
}
